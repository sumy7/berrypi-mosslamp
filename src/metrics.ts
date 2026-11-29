import { execFile } from "node:child_process";
import { access, readFile, statfs } from "node:fs/promises";
import { networkInterfaces } from "node:os";
import { promisify } from "node:util";

type Reading = number | null;
type LinkKind = "wifi" | "ethernet" | "other" | null;
type Network = { interface: string | null; ipv4: string | null; kind: LinkKind; connected: boolean };
type Rates = { txBytesPerSecond: Reading; rxBytesPerSecond: Reading };
type Flags = { undervoltage: boolean | null; throttled: boolean | null; softLimit: boolean | null };
type CpuTimes = { total: number; idle: number };
type NetSample = { name: string; time: number; rx: bigint; tx: bigint };

export type Metrics = {
  sampledAt: string;
  network: Network & Rates;
  cpu: { percent: Reading; frequencyMHz: Reading };
  memory: { usedBytes: Reading; totalBytes: Reading; percent: Reading };
  disk: { availableBytes: Reading; totalBytes: Reading; percent: Reading };
  temperature: { celsius: Reading } & Flags;
};

const run = promisify(execFile);

function read(path: string): Promise<string | null> {
  return readFile(path, "utf8").catch(() => null);
}

function integer(text: string | null | undefined): Reading {
  const value = text?.trim();
  return value && /^-?\d+$/.test(value) ? Number(value) : null;
}

function cpuTimes(text: string | null): CpuTimes | null {
  const line = text?.match(/^cpu\s+([^\n]+)/m);
  if (!line) return null;

  // Linux includes guest ticks in the user and nice counters.
  const ticks = line[1].trim().split(/\s+/).slice(0, 8).map(Number);
  if (ticks.length !== 8 || ticks.some((tick) => !Number.isSafeInteger(tick) || tick < 0)) return null;

  return { total: ticks.reduce((sum, tick) => sum + tick, 0), idle: ticks[3] + ticks[4] };
}

function cpuPercent(previous: CpuTimes | null, current: CpuTimes | null): Reading {
  if (!previous || !current) return null;

  const total = current.total - previous.total;
  const idle = current.idle - previous.idle;
  if (total <= 0 || idle < 0 || idle > total) return null;
  return Math.round((1 - idle / total) * 1000) / 10;
}

function memoryUsage(text: string | null): Metrics["memory"] {
  const total = integer(text?.match(/^MemTotal:\s+(\d+)\s+kB/m)?.[1]);
  const available = integer(text?.match(/^MemAvailable:\s+(\d+)\s+kB/m)?.[1]);
  if (!total || available === null || available > total) {
    return { usedBytes: null, totalBytes: null, percent: null };
  }

  const used = total - available;
  return { usedBytes: used * 1024, totalBytes: total * 1024, percent: Math.round(used * 100 / total) };
}

async function diskUsage(): Promise<Metrics["disk"]> {
  const stats = await statfs("/").catch(() => null);
  if (!stats || stats.blocks <= 0) {
    return { availableBytes: null, totalBytes: null, percent: null };
  }

  const used = stats.blocks - stats.bfree;
  const available = Math.max(0, stats.bavail);
  return {
    availableBytes: available * stats.bsize,
    totalBytes: stats.blocks * stats.bsize,
    percent: used + available > 0 ? Math.ceil(used * 100 / (used + available)) : null,
  };
}

function defaultInterfaces(routes: string | null): string[] {
  return (routes ?? "").split("\n").slice(1).map((route) => route.trim().split(/\s+/))
    .filter(([, destination, , flags, , , , mask]) => {
      const bits = Number.parseInt(flags, 16);
      return destination === "00000000" && mask === "00000000" && (bits & 1) && !(bits & 512);
    })
    .sort((a, b) => Number(a[6]) - Number(b[6]))
    .map(([name]) => name);
}

async function networkKind(path: string): Promise<LinkKind> {
  if (await access(`${path}/wireless`).then(() => true, () => false)) return "wifi";
  if (await access(`${path}/phy80211`).then(() => true, () => false)) return "wifi";
  return (await read(`${path}/type`))?.trim() === "1" ? "ethernet" : "other";
}

async function currentNetwork(routes: string | null): Promise<Network> {
  const addresses = new Map<string, string>();
  for (const [name, entries] of Object.entries(networkInterfaces())) {
    const local = entries?.find((entry) => entry.family === "IPv4" && !entry.internal);
    if (local) addresses.set(name, local.address);
  }

  const defaults = defaultInterfaces(routes);
  const name = defaults.find((candidate) => addresses.has(candidate)) ?? defaults[0] ?? addresses.keys().next().value;
  if (!name || name.includes("/")) return { interface: null, ipv4: null, kind: null, connected: false };

  const path = `/sys/class/net/${name}`;
  const [state, kind] = await Promise.all([read(`${path}/operstate`), networkKind(path)]);
  const ipv4 = addresses.get(name) ?? null;
  const link = state?.trim();
  const connected = Boolean(ipv4) && (!link || link === "up" || link === "unknown");
  return { interface: name, ipv4, kind, connected };
}

function networkCounters(text: string | null, time: number, name: string | null): NetSample | null {
  if (!text || !name) return null;

  for (const line of text.split("\n").slice(2)) {
    const boundary = line.lastIndexOf(":");
    if (boundary === -1 || line.slice(0, boundary).trim() !== name) continue;

    const values = line.slice(boundary + 1).trim().split(/\s+/);
    if (!/^\d+$/.test(values[0] ?? "") || !/^\d+$/.test(values[8] ?? "")) return null;
    return { name, time, rx: BigInt(values[0]), tx: BigInt(values[8]) };
  }

  return null;
}

function transferRates(previous: NetSample | null, current: NetSample | null): Rates {
  const seconds = previous && current ? (current.time - previous.time) / 1000 : 0;
  if (!previous || !current || previous.name !== current.name || seconds <= 0 || current.rx < previous.rx || current.tx < previous.tx) {
    return { txBytesPerSecond: null, rxBytesPerSecond: null };
  }

  return {
    txBytesPerSecond: Math.round(Number(current.tx - previous.tx) / seconds),
    rxBytesPerSecond: Math.round(Number(current.rx - previous.rx) / seconds),
  };
}

async function firmwareFlags(): Promise<Flags> {
  const result = await run("vcgencmd", ["get_throttled"], { timeout: 1000, maxBuffer: 1024 }).catch(() => null);
  const match = result?.stdout.match(/^throttled=0x([\da-f]+)\s*$/i);
  const flags = match ? Number.parseInt(match[1], 16) : null;
  return {
    undervoltage: flags === null ? null : Boolean(flags & 1),
    throttled: flags === null ? null : Boolean(flags & 4),
    softLimit: flags === null ? null : Boolean(flags & 8),
  };
}

export function createMetricsSampler() {
  let previousCpu: CpuTimes | null = null;
  let previousNetwork: NetSample | null = null;
  let flags: Flags = { undervoltage: null, throttled: null, softLimit: null };
  let lastFlagPoll = -Infinity;

  return async function sample(): Promise<Metrics> {
    const now = performance.now();
    const pollFlags = now - lastFlagPoll >= 10_000;
    if (pollFlags) lastFlagPoll = now;

    const [stat, memory, disk, frequency, temperature, network, counters, currentFlags] = await Promise.all([
      read("/proc/stat"),
      read("/proc/meminfo"),
      diskUsage(),
      read("/sys/devices/system/cpu/cpu0/cpufreq/scaling_cur_freq"),
      read("/sys/class/thermal/thermal_zone0/temp"),
      read("/proc/net/route").then(currentNetwork),
      read("/proc/net/dev").then((text) => ({ text, time: performance.now() })),
      pollFlags ? firmwareFlags() : flags,
    ]);

    const currentCpu = cpuTimes(stat);
    const currentCounters = network.connected ? networkCounters(counters.text, counters.time, network.interface) : null;
    const frequencyKHz = integer(frequency);
    const milliCelsius = integer(temperature);
    const result: Metrics = {
      sampledAt: new Date().toISOString(),
      network: { ...network, ...transferRates(previousNetwork, currentCounters) },
      cpu: {
        percent: cpuPercent(previousCpu, currentCpu),
        frequencyMHz: frequencyKHz !== null && frequencyKHz > 0 ? frequencyKHz / 1000 : null,
      },
      memory: memoryUsage(memory),
      disk,
      temperature: { celsius: milliCelsius === null ? null : milliCelsius / 1000, ...currentFlags },
    };

    previousCpu = currentCpu;
    previousNetwork = currentCounters;
    flags = currentFlags;
    return result;
  };
}
