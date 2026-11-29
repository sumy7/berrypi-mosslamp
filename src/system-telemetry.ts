import { readFile } from "node:fs/promises";
import { arch, hostname, loadavg, networkInterfaces, release } from "node:os";

type Reading = number | null;

export type SystemTelemetry = {
  identity: {
    model: string | null;
    os: string | null;
    hostname: string;
    architecture: string;
    kernel: string;
    uptimeSeconds: Reading;
  };
  cpu: {
    loadAverage: number[];
    perCore: { id: string; percent: Reading }[];
    governor: string | null;
    minMHz: Reading;
    maxMHz: Reading;
  };
  memory: { availableBytes: Reading; cachedBytes: Reading; swapUsedBytes: Reading; swapTotalBytes: Reading };
  storage: { source: string | null; filesystem: string | null; readBytesPerSecond: Reading; writeBytesPerSecond: Reading };
  network: {
    gateway: string | null;
    interfaces: { name: string; ipv4: string[]; ipv6: string[]; rxBytes: Reading; txBytes: Reading }[];
  };
};

type CpuTimes = { total: number; idle: number };
type Mount = { device: string; source: string; filesystem: string };
type DiskSample = { device: string; time: number; read: bigint; written: bigint };

const cpuFreqPath = "/sys/devices/system/cpu/cpu0/cpufreq";

function read(path: string): Promise<string | null> {
  return readFile(path, "utf8").catch(() => null);
}

function readLabel(text: string | null | undefined): string | null {
  return text?.replace(/\0/g, "").trim() || null;
}

function numeric(text: string | null | undefined): Reading {
  const value = text?.trim();
  if (!value) return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

async function readIdentity() {
  const [model, distribution] = await Promise.all([
    read("/proc/device-tree/model").then((value) => value ?? read("/sys/firmware/devicetree/base/model")),
    read("/etc/os-release").then((value) => value ?? read("/usr/lib/os-release")),
  ]);
  const os = distribution?.match(/^PRETTY_NAME=(.*)$/m)?.[1] ?? distribution?.match(/^NAME=(.*)$/m)?.[1];
  return {
    model: readLabel(model),
    os: readLabel(os?.trim().replace(/^(['"])(.*)\1$/, "$2").replace(/\\([\\"$`])/g, "$1")),
  };
}

function coreTimes(stat: string | null): Map<string, CpuTimes> {
  const cores = new Map<string, CpuTimes>();
  for (const line of (stat ?? "").split("\n")) {
    const core = line.match(/^(cpu\d+)\s+(.+)/);
    if (!core) continue;

    // Linux already accounts for guest ticks in the user and nice columns.
    const ticks = core[2].trim().split(/\s+/, 8).map(Number);
    if (ticks.length !== 8 || ticks.some((tick) => !Number.isSafeInteger(tick) || tick < 0)) continue;
    cores.set(core[1], { total: ticks.reduce((sum, tick) => sum + tick, 0), idle: ticks[3] + ticks[4] });
  }
  return cores;
}

function corePercent(previous: CpuTimes | undefined, current: CpuTimes): Reading {
  if (!previous) return null;

  const elapsed = current.total - previous.total;
  const idle = current.idle - previous.idle;
  return elapsed > 0 && idle >= 0 && idle <= elapsed ? Math.round((1 - idle / elapsed) * 1000) / 10 : null;
}

async function frequencyLimit(bound: "min" | "max"): Promise<Reading> {
  const configured = numeric(await read(`${cpuFreqPath}/scaling_${bound}_freq`));
  const frequency = configured || numeric(await read(`${cpuFreqPath}/cpuinfo_${bound}_freq`));
  return frequency ? frequency / 1000 : null;
}

function memoryDetails(text: string | null): SystemTelemetry["memory"] {
  const fields = new Map<string, number>();
  for (const [, name, amount] of (text ?? "").matchAll(/^(MemAvailable|Cached|SwapTotal|SwapFree):\s+(\d+)\s+kB\b/gm)) {
    fields.set(name, Number(amount) * 1024);
  }
  const total = fields.get("SwapTotal") ?? null;
  const free = fields.get("SwapFree") ?? null;
  return {
    availableBytes: fields.get("MemAvailable") ?? null,
    cachedBytes: fields.get("Cached") ?? null,
    swapUsedBytes: total !== null && free !== null && total >= free ? total - free : null,
    swapTotalBytes: total,
  };
}

function mountField(value: string): string {
  return value.replace(/\\([0-7]{3})/g, (_, octal) => String.fromCharCode(Number.parseInt(octal, 8)));
}

function rootMount(text: string | null): Mount | null {
  let root: Mount | null = null;
  for (const line of (text ?? "").split("\n")) {
    const [record, filesystemInfo] = line.split(" - ", 2);
    const [, , device, , path] = record.split(" ");
    if (path !== "/" || !device || !filesystemInfo) continue;

    const [filesystem, source] = filesystemInfo.split(" ");
    if (filesystem && source) root = { device, filesystem, source: mountField(source) };
  }
  return root;
}

function diskCounters(text: string | null, time: number, mount: Mount | null): DiskSample | null {
  if (!mount) return null;
  for (const line of (text ?? "").split("\n")) {
    const fields = line.trim().split(/\s+/);
    if (`${fields[0]}:${fields[1]}` !== mount.device) continue;
    if (!/^\d+$/.test(fields[5] ?? "") || !/^\d+$/.test(fields[9] ?? "")) return null;

    // Linux diskstats reports sectors in 512-byte units.
    return { device: mount.device, time, read: BigInt(fields[5]) * 512n, written: BigInt(fields[9]) * 512n };
  }
  return null;
}

function storageRates(previous: DiskSample | null, current: DiskSample | null) {
  const seconds = previous && current ? (current.time - previous.time) / 1000 : 0;
  if (!previous || !current || previous.device !== current.device || seconds <= 0 ||
      current.read < previous.read || current.written < previous.written) {
    return { readBytesPerSecond: null, writeBytesPerSecond: null };
  }
  return {
    readBytesPerSecond: Math.round(Number(current.read - previous.read) / seconds),
    writeBytesPerSecond: Math.round(Number(current.written - previous.written) / seconds),
  };
}

function defaultRoute(text: string | null): { name: string; gateway: string | null } | null {
  let preferred: { name: string; gateway: string | null; metric: number } | null = null;
  for (const line of (text ?? "").split("\n").slice(1)) {
    const [name, destination, gateway, rawFlags, , , rawMetric, mask] = line.trim().split(/\s+/);
    const flags = Number.parseInt(rawFlags, 16);
    const metric = Number(rawMetric);
    if (destination !== "00000000" || mask !== "00000000" || !(flags & 1) || (flags & 512) ||
        !Number.isFinite(metric) || (preferred && preferred.metric <= metric)) continue;

    const octets = /^[\da-f]{8}$/i.test(gateway) && gateway !== "00000000" ? gateway.match(/../g) : null;
    const address = octets?.reverse().map((octet) => Number.parseInt(octet, 16)).join(".") ?? null;
    preferred = { name, gateway: address, metric };
  }
  return preferred;
}

function safeCounter(value: string | undefined): Reading {
  if (!/^\d+$/.test(value ?? "")) return null;
  const count = Number(value);
  return Number.isSafeInteger(count) ? count : null;
}

function networkDetails(routes: string | null, devices: string | null): SystemTelemetry["network"] {
  const counters = new Map<string, { rxBytes: Reading; txBytes: Reading }>();
  for (const line of (devices ?? "").split("\n").slice(2)) {
    const boundary = line.lastIndexOf(":");
    if (boundary < 0) continue;
    const name = line.slice(0, boundary).trim();
    const values = line.slice(boundary + 1).trim().split(/\s+/);
    counters.set(name, { rxBytes: safeCounter(values[0]), txBytes: safeCounter(values[8]) });
  }

  const route = defaultRoute(routes);
  const addresses = networkInterfaces();
  const names = [...new Set([...Object.keys(addresses), ...counters.keys()])]
    .filter((name) => name && name !== "lo")
    .sort((a, b) => Number(b === route?.name) - Number(a === route?.name) || a.localeCompare(b));
  const interfaces = names.map((name) => {
    const values = addresses[name]?.filter((entry) => !entry.internal) ?? [];
    return {
      name,
      ipv4: values.filter((entry) => entry.family === "IPv4").map((entry) => entry.address),
      ipv6: values.filter((entry) => entry.family === "IPv6").map((entry) => entry.address),
      ...(counters.get(name) ?? { rxBytes: null, txBytes: null }),
    };
  });
  return { gateway: route?.gateway ?? null, interfaces };
}

export function createSystemTelemetrySampler(): () => Promise<SystemTelemetry> {
  let identity: ReturnType<typeof readIdentity> | undefined;
  let pending: Promise<SystemTelemetry> | undefined;
  let previousCpu = new Map<string, CpuTimes>();
  let previousDisk: DiskSample | null = null;

  async function sample(): Promise<SystemTelemetry> {
    const [hardware, uptime, stat, governor, minMHz, maxMHz, memory, mountInfo, disk, routes, network] = await Promise.all([
      identity ??= readIdentity(), read("/proc/uptime"), read("/proc/stat"),
      read(`${cpuFreqPath}/scaling_governor`), frequencyLimit("min"), frequencyLimit("max"), read("/proc/meminfo"),
      read("/proc/self/mountinfo"), read("/proc/diskstats").then((text) => ({ text, time: performance.now() })),
      read("/proc/net/route"), read("/proc/net/dev"),
    ]);
    const uptimeSeconds = numeric(uptime?.trim().split(/\s+/, 1)[0]);
    const cores = coreTimes(stat);
    const perCore = [...cores].map(([id, ticks]) => ({ id, percent: corePercent(previousCpu.get(id), ticks) }));
    const mount = rootMount(mountInfo);
    const counters = diskCounters(disk.text, disk.time, mount);
    const rates = storageRates(previousDisk, counters);
    previousCpu = cores;
    previousDisk = counters;

    return {
      identity: { ...hardware, hostname: hostname(), architecture: arch(), kernel: release(), uptimeSeconds },
      cpu: { loadAverage: loadavg(), perCore, governor: readLabel(governor), minMHz, maxMHz },
      memory: memoryDetails(memory),
      storage: { source: mount?.source ?? null, filesystem: mount?.filesystem ?? null, ...rates },
      network: networkDetails(routes, network),
    };
  }

  return () => pending ??= sample().finally(() => { pending = undefined; });
}
