import type { ScrollBoxRenderable } from "@opentui/core";
import { useLayoutEffect, useRef, useState } from "react";
import { useDesktop } from "../desktop/store.ts";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import type { Status } from "../system/status.ts";
import type { SystemTelemetry } from "../system/system-telemetry.ts";
import { isBackKey, useAppKeys, useTheme } from "../ui/hooks.ts";
import { clipText, position, ScrollList } from "../ui/primitives.tsx";
import { Window } from "../ui/window.tsx";

const tabCount = 5;
const unknown = "--";

type Tone = "plain" | "caption" | "meter" | "warning";
type Row = { text: string; tone: Tone };

function size(value: string): number {
  return Bun.stringWidth(value);
}

function clean(value: string | number | null | undefined): string {
  if (value == null || value === "") return unknown;
  return String(value).replace(/[\u0000-\u001f\u007f]/g, " ");
}

function wrap(value: string, width: number): string[] {
  if (width < 3) return [clipText(value, width)];
  const lines: string[] = [];
  let remaining = value.trim();
  while (size(remaining) > width) {
    let offset = 0;
    let breakAt = 0;
    let total = 0;
    for (const character of remaining) {
      total += size(character);
      if (total > width) break;
      offset += character.length;
      if (character === " ") breakAt = offset;
    }
    const end = breakAt > 0 ? breakAt : offset;
    lines.push(remaining.slice(0, end).trimEnd());
    remaining = remaining.slice(end).trimStart();
  }
  lines.push(remaining);
  return lines;
}

function number(value: number | null | undefined, suffix = "", decimals = 0): string {
  return value == null || !Number.isFinite(value) ? unknown : value.toFixed(decimals) + suffix;
}

function percent(value: number | null | undefined): string {
  return number(value, "%", value != null && value % 1 ? 1 : 0);
}

function bytes(value: number | null | undefined, rate = false): string {
  if (value == null || !Number.isFinite(value) || value < 0) return unknown;
  const units = rate ? ["B/s", "KB/s", "MB/s", "GB/s"] : ["B", "KiB", "MiB", "GiB", "TiB"];
  const base = rate ? 1000 : 1024;
  let next = value;
  let exponent = 0;
  while (next >= base && exponent < units.length - 1) {
    next /= base;
    exponent++;
  }
  return next.toFixed(exponent === 0 ? 0 : 1) + " " + units[exponent];
}

function uptime(t: TFunction, value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value) || value < 0) return unknown;
  const minutes = Math.floor(value / 60);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor(minutes / 60) % 24;
  return [days > 0 ? `${days}${t("system.units.days")}` : "", hours > 0 || days > 0 ? `${hours}${t("system.units.hours")}` : "", `${minutes % 60}${t("system.units.minutes")}`].filter(Boolean).join(" ");
}

function flag(value: boolean | null | undefined, yes: string, no: string): string {
  return value == null ? unknown : value ? yes : no;
}

function rowsFor(t: TFunction, tab: number, width: number, status: Status | null, extra: SystemTelemetry | null): Row[] {
  const rows: Row[] = [];
  const labelWidth = width >= 45 ? 15 : 12;
  const valueWidth = width - labelWidth;
  const title = (text: string) => { rows.push({ text: clipText(text, width), tone: "caption" }); };
  const gap = () => { rows.push({ text: "", tone: "plain" }); };
  const item = (label: string, value: string | number | null | undefined, tone: Tone = "plain") => {
    const key = clipText(label, labelWidth - 1);
    const prefix = key + " ".repeat(Math.max(1, labelWidth - size(key)));
    const lines = wrap(clean(value), valueWidth);
    for (const [index, line] of lines.entries()) {
      rows.push({ text: (index ? " ".repeat(labelWidth) : prefix) + line, tone });
    }
  };
  const meter = (label: string, value: number | null | undefined) => {
    if (value == null || !Number.isFinite(value)) {
      item(label, unknown);
      return;
    }
    const width = Math.max(3, Math.min(28, valueWidth - 8));
    const filled = Math.round(Math.min(100, Math.max(0, value)) * width / 100);
    item(label, "█".repeat(filled) + "░".repeat(width - filled) + " " + percent(value), "meter");
  };
  const thermal = (separate = false) => {
    const data = status?.temperature;
    if (separate) title(t("system.thermalHealth"));
    item(t("system.coreTemperature"), number(data?.celsius, "°C", 1));
    item(t("system.power"), flag(data?.undervoltage, t("system.undervoltage"), t("system.normal")), data?.undervoltage ? "warning" : "plain");
    item(t("system.throttling"), flag(data?.throttled, t("system.throttled"), t("system.inactive")), data?.throttled ? "warning" : "plain");
    item(t("system.softLimit"), flag(data?.softLimit, t("system.active"), t("system.inactive")), data?.softLimit ? "warning" : "plain");
  };
  const net = () => {
    item(t("system.activeInterface"), status?.network.interface);
    item(t("system.localIp"), status?.network.ipv4);
    item(t("system.upload"), bytes(status?.network.txBytesPerSecond, true));
    item(t("system.download"), bytes(status?.network.rxBytesPerSecond, true));
  };

  if (tab === 0) {
    title(t("system.device"));
    item(t("system.model"), extra?.identity.model);
    item(t("system.uptime"), uptime(t, extra?.identity.uptimeSeconds));
    item(t("system.os"), extra?.identity.os);
    gap();
    title(t("system.load"));
    meter("CPU", status?.cpu.percent);
    meter(t("system.memory"), status?.memory.percent);
    meter(t("system.storage"), status?.disk.percent);
    gap();
    thermal(true);
    gap();
    title(t("system.network"));
    net();
  } else if (tab === 1) {
    title(t("system.processor"));
    meter(t("system.totalUsage"), status?.cpu.percent);
    item(t("system.frequency"), number(status?.cpu.frequencyMHz, " MHz"));
    item(t("system.minFrequency"), number(extra?.cpu.minMHz, " MHz"));
    item(t("system.maxFrequency"), number(extra?.cpu.maxMHz, " MHz"));
    item(t("system.governor"), extra?.cpu.governor);
    item(t("system.architecture"), extra?.identity.architecture);
    item(t("system.kernel"), extra?.identity.kernel);
    gap();
    title(t("system.loadAverage"));
    item(t("system.loadOneMinute"), number(extra?.cpu.loadAverage[0], "", 2));
    item(t("system.loadFiveMinutes"), number(extra?.cpu.loadAverage[1], "", 2));
    item(t("system.loadFifteenMinutes"), number(extra?.cpu.loadAverage[2], "", 2));
    gap();
    title(t("system.usagePerCore"));
    if (extra?.cpu.perCore.length) {
      for (const core of extra.cpu.perCore) meter(core.id.toUpperCase(), core.percent);
    } else item(t("system.core"), unknown);
    gap();
    thermal(true);
    gap();
    item(t("system.uptime"), uptime(t, extra?.identity.uptimeSeconds));
  } else if (tab === 2) {
    title(t("system.physicalMemory"));
    meter(t("system.usage"), status?.memory.percent);
    item(t("system.used"), bytes(status?.memory.usedBytes));
    item(t("system.available"), bytes(extra?.memory.availableBytes));
    item(t("system.total"), bytes(status?.memory.totalBytes));
    item(t("system.cached"), bytes(extra?.memory.cachedBytes));
    gap();
    title(t("system.swap"));
    const swap = extra?.memory;
    const canMeasure = swap?.swapUsedBytes != null && swap.swapTotalBytes != null && swap.swapTotalBytes > 0;
    meter(t("system.usage"), canMeasure ? swap.swapUsedBytes! / swap.swapTotalBytes! * 100 : null);
    item(t("system.used"), bytes(swap?.swapUsedBytes));
    item(t("system.total"), bytes(swap?.swapTotalBytes));
  } else if (tab === 3) {
    title(t("system.rootFilesystem"));
    meter(t("system.usage"), status?.disk.percent);
    item(t("system.device"), extra?.storage.source);
    item(t("system.filesystem"), extra?.storage.filesystem);
    item(t("system.mountPoint"), "/");
    item(t("system.available"), bytes(status?.disk.availableBytes));
    item(t("system.total"), bytes(status?.disk.totalBytes));
    gap();
    title(t("system.diskThroughput"));
    item(t("system.read"), bytes(extra?.storage.readBytesPerSecond, true));
    item(t("system.write"), bytes(extra?.storage.writeBytesPerSecond, true));
  } else {
    title(t("system.currentConnection"));
    net();
    item(t("system.gateway"), extra?.network.gateway);
    item(t("system.hostname"), extra?.identity.hostname);
    gap();
    title(t("system.interfaces"));
    if (!extra?.network.interfaces.length) item(t("system.interface"), unknown);
    for (const link of extra?.network.interfaces ?? []) {
      title(clean(link.name));
      item("IPv4", link.ipv4.join("  ") || unknown);
      item("IPv6", link.ipv6.join("  ") || unknown);
      item(t("system.totalRx"), bytes(link.rxBytes));
      item(t("system.totalTx"), bytes(link.txBytes));
      gap();
    }
  }
  return rows;
}

const rowColor = { plain: "ink", caption: "accent", meter: "active", warning: "alert" } as const;

export function SystemDashboard({ width, height }: { width: number; height: number }) {
  const { t } = useTranslation();
  const colors = useTheme();
  const status = useDesktop((state) => state.status);
  const telemetry = useDesktop((state) => state.telemetry);
  const show = useDesktop((state) => state.show);
  const refresh = useDesktop((state) => state.refresh);
  const [tab, setTab] = useState(0);
  const scroll = useRef<ScrollBoxRenderable>(null);
  const offsets = useRef(Array<number>(tabCount).fill(0));
  const compact = width < 52;
  const barWidth = compact ? 2 : 3;
  const hasRoom = width >= 24 && height >= 4;
  const back = () => show("home");
  const refreshNow = () => { void refresh(); };

  useLayoutEffect(() => {
    scroll.current?.scrollTo(offsets.current[tab]);
  }, [tab, hasRoom]);

  function changeTab(index: number) {
    const next = (index + tabCount) % tabCount;
    if (next === tab) return;
    if (scroll.current) offsets.current[tab] = scroll.current.scrollTop;
    setTab(next);
  }

  useAppKeys(({ name, shift }) => {
    if (/^[1-5]$/.test(name)) changeTab(Number(name) - 1);
    else if (name === "left" || (name === "tab" && shift)) changeTab(tab - 1);
    else if (name === "right" || name === "tab") changeTab(tab + 1);
    else if (name === "up") scroll.current?.scrollBy(-1);
    else if (name === "down") scroll.current?.scrollBy(1);
    else if (name === "pageup") scroll.current?.scrollBy(-1, "viewport");
    else if (name === "pagedown") scroll.current?.scrollBy(1, "viewport");
    else if (name === "home") scroll.current?.scrollTo(0);
    else if (name === "end") scroll.current?.scrollTo(Infinity);
    else if (isBackKey(name)) back();
    else if (name === "r") refreshNow();
    else return false;
    return true;
  });

  const labels = [
    compact ? t("system.tabs.overviewCompact") : t("system.tabs.overview"),
    "2 CPU",
    compact ? t("system.tabs.memoryCompact") : t("system.tabs.memory"),
    compact ? t("system.tabs.storageCompact") : t("system.tabs.storage"),
    compact ? t("system.tabs.networkCompact") : t("system.tabs.network"),
  ];
  const tabs = labels.map((label, index) => ({
    label: width < 30 ? label.replace(" ", "") : label,
    action: () => changeTab(index),
  }));
  const rows = hasRoom ? rowsFor(t, tab, width - 2 - barWidth, status, telemetry) : [];

  return (
    <Window width={width} height={height} title={t("common.systemDashboard")}
      tabs={tabs} activeTab={tab} back={back}
      menu={[{ label: t("common.refresh"), action: refreshNow }]}>
      {({ height: bodyHeight }) => hasRoom && (
        <ScrollList key={tab} ref={scroll} {...position(0, 0, width, bodyHeight)} backgroundColor={colors.panel}
          barWidth={barWidth} track={colors.track} thumb={colors.active} gutter={1}>
          {rows.map((row, index) => (
            <text key={index} width="100%" height={1} flexShrink={0} fg={colors[rowColor[row.tone]]} wrapMode="none" selectable={false}>
              {row.text}
            </text>
          ))}
        </ScrollList>
      )}
    </Window>
  );
}
