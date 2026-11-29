import type { ScrollBoxRenderable } from "@opentui/core";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useDesktop } from "../../desktop/store.ts";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import type { Status } from "../../system/status.ts";
import type { SystemTelemetry } from "../../system/system-telemetry.ts";
import { isBackKey, useAppKeys, useTheme } from "../../ui/hooks.ts";
import { clipText, position, ScrollList } from "../../ui/primitives.tsx";
import { Window } from "../../ui/window.tsx";
import type { ScreenProps } from "../types.ts";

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

function uptime(t: TFunction<"system">, value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value) || value < 0) return unknown;
  const minutes = Math.floor(value / 60);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor(minutes / 60) % 24;
  return [days > 0 ? `${days}${t("units.days")}` : "", hours > 0 || days > 0 ? `${hours}${t("units.hours")}` : "", `${minutes % 60}${t("units.minutes")}`].filter(Boolean).join(" ");
}

function flag(value: boolean | null | undefined, yes: string, no: string): string {
  return value == null ? unknown : value ? yes : no;
}

function rowsFor(t: TFunction<"system">, tab: number, width: number, status: Status | null, extra: SystemTelemetry | null): Row[] {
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
    if (separate) title(t("thermalHealth"));
    item(t("coreTemperature"), number(data?.celsius, "°C", 1));
    item(t("power"), flag(data?.undervoltage, t("undervoltage"), t("normal")), data?.undervoltage ? "warning" : "plain");
    item(t("throttling"), flag(data?.throttled, t("throttled"), t("inactive")), data?.throttled ? "warning" : "plain");
    item(t("softLimit"), flag(data?.softLimit, t("active"), t("inactive")), data?.softLimit ? "warning" : "plain");
  };
  const net = () => {
    item(t("activeInterface"), status?.network.interface);
    item(t("localIp"), status?.network.ipv4);
    item(t("upload"), bytes(status?.network.txBytesPerSecond, true));
    item(t("download"), bytes(status?.network.rxBytesPerSecond, true));
  };

  if (tab === 0) {
    title(t("device"));
    item(t("model"), extra?.identity.model);
    item(t("uptime"), uptime(t, extra?.identity.uptimeSeconds));
    item(t("os"), extra?.identity.os);
    gap();
    title(t("load"));
    meter("CPU", status?.cpu.percent);
    meter(t("memory"), status?.memory.percent);
    meter(t("storage"), status?.disk.percent);
    gap();
    thermal(true);
    gap();
    title(t("network"));
    net();
  } else if (tab === 1) {
    title(t("processor"));
    meter(t("totalUsage"), status?.cpu.percent);
    item(t("frequency"), number(status?.cpu.frequencyMHz, " MHz"));
    item(t("minFrequency"), number(extra?.cpu.minMHz, " MHz"));
    item(t("maxFrequency"), number(extra?.cpu.maxMHz, " MHz"));
    item(t("governor"), extra?.cpu.governor);
    item(t("architecture"), extra?.identity.architecture);
    item(t("kernel"), extra?.identity.kernel);
    gap();
    title(t("loadAverage"));
    item(t("loadOneMinute"), number(extra?.cpu.loadAverage[0], "", 2));
    item(t("loadFiveMinutes"), number(extra?.cpu.loadAverage[1], "", 2));
    item(t("loadFifteenMinutes"), number(extra?.cpu.loadAverage[2], "", 2));
    gap();
    title(t("usagePerCore"));
    if (extra?.cpu.perCore.length) {
      for (const core of extra.cpu.perCore) meter(core.id.toUpperCase(), core.percent);
    } else item(t("core"), unknown);
    gap();
    thermal(true);
    gap();
    item(t("uptime"), uptime(t, extra?.identity.uptimeSeconds));
  } else if (tab === 2) {
    title(t("physicalMemory"));
    meter(t("usage"), status?.memory.percent);
    item(t("used"), bytes(status?.memory.usedBytes));
    item(t("available"), bytes(extra?.memory.availableBytes));
    item(t("total"), bytes(status?.memory.totalBytes));
    item(t("cached"), bytes(extra?.memory.cachedBytes));
    gap();
    title(t("swap"));
    const swap = extra?.memory;
    const canMeasure = swap?.swapUsedBytes != null && swap.swapTotalBytes != null && swap.swapTotalBytes > 0;
    meter(t("usage"), canMeasure ? swap.swapUsedBytes! / swap.swapTotalBytes! * 100 : null);
    item(t("used"), bytes(swap?.swapUsedBytes));
    item(t("total"), bytes(swap?.swapTotalBytes));
  } else if (tab === 3) {
    title(t("rootFilesystem"));
    meter(t("usage"), status?.disk.percent);
    item(t("device"), extra?.storage.source);
    item(t("filesystem"), extra?.storage.filesystem);
    item(t("mountPoint"), "/");
    item(t("available"), bytes(status?.disk.availableBytes));
    item(t("total"), bytes(status?.disk.totalBytes));
    gap();
    title(t("diskThroughput"));
    item(t("read"), bytes(extra?.storage.readBytesPerSecond, true));
    item(t("write"), bytes(extra?.storage.writeBytesPerSecond, true));
  } else {
    title(t("currentConnection"));
    net();
    item(t("gateway"), extra?.network.gateway);
    item(t("hostname"), extra?.identity.hostname);
    gap();
    title(t("interfaces"));
    if (!extra?.network.interfaces.length) item(t("interface"), unknown);
    for (const link of extra?.network.interfaces ?? []) {
      title(clean(link.name));
      item("IPv4", link.ipv4.join("  ") || unknown);
      item("IPv6", link.ipv6.join("  ") || unknown);
      item(t("totalRx"), bytes(link.rxBytes));
      item(t("totalTx"), bytes(link.txBytes));
      gap();
    }
  }
  return rows;
}

const rowColor = { plain: "ink", caption: "accent", meter: "active", warning: "alert" } as const;

export function SystemDashboard({ width, height }: ScreenProps): ReactNode {
  const { t } = useTranslation("system");
  const { t: desktopText } = useTranslation();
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
    compact ? t("tabs.overviewCompact") : t("tabs.overview"),
    "2 CPU",
    compact ? t("tabs.memoryCompact") : t("tabs.memory"),
    compact ? t("tabs.storageCompact") : t("tabs.storage"),
    compact ? t("tabs.networkCompact") : t("tabs.network"),
  ];
  const tabs = labels.map((label, index) => ({
    label: width < 30 ? label.replace(" ", "") : label,
    action: () => changeTab(index),
  }));
  const rows = hasRoom ? rowsFor(t, tab, width - 2 - barWidth, status, telemetry) : [];

  return (
    <Window width={width} height={height} title={t("launcher.title")}
      tabs={tabs} activeTab={tab} back={back}
      menu={[{ label: desktopText("common.refresh"), action: refreshNow }]}>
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
