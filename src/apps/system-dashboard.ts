import { ScrollBoxRenderable, TextRenderable, type BoxRenderable, type CliRenderer } from "@opentui/core";
import type { Status } from "../system/status.ts";
import type { SystemTelemetry } from "../system/system-telemetry.ts";
import { tr } from "../i18n/index.ts";
import { colors } from "../ui/theme.ts";
import { createWindow } from "../ui/window.ts";

const tabCount = 5;
const unknown = "--";

type Actions = { back: () => void; refresh: () => void };
type Tone = "plain" | "caption" | "meter" | "warning";
type Row = { text: string; tone: Tone };
type RowNode = { renderable: TextRenderable; row: Row };

function size(value: string): number {
  return Bun.stringWidth(value);
}

function clean(value: string | number | null | undefined): string {
  if (value == null || value === "") return unknown;
  return String(value).replace(/[\u0000-\u001f\u007f]/g, " ");
}

function clip(value: string, width: number): string {
  if (size(value) <= width) return value;
  let result = "";
  for (const character of value) {
    if (size(result + character + "…") > width) break;
    result += character;
  }
  return width > 0 ? result + "…" : "";
}

function wrap(value: string, width: number): string[] {
  if (width < 3) return [clip(value, width)];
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

function uptime(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value) || value < 0) return unknown;
  const minutes = Math.floor(value / 60);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor(minutes / 60) % 24;
  return [days > 0 ? `${days}${tr("天", "d")}` : "", hours > 0 || days > 0 ? `${hours}${tr("小时", "h")}` : "", `${minutes % 60}${tr("分钟", "m")}`].filter(Boolean).join(" ");
}

function flag(value: boolean | null | undefined, yes: string, no: string): string {
  return value == null ? unknown : value ? yes : no;
}

function rowsFor(tab: number, width: number, status: Status | null, extra: SystemTelemetry | null): Row[] {
  const rows: Row[] = [];
  const labelWidth = width >= 45 ? 15 : 12;
  const valueWidth = width - labelWidth;
  const title = (text: string) => { rows.push({ text: clip(text, width), tone: "caption" }); };
  const gap = () => { rows.push({ text: "", tone: "plain" }); };
  const item = (label: string, value: string | number | null | undefined, tone: Tone = "plain") => {
    const key = clip(label, labelWidth - 1);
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
    if (separate) title(tr("温度与健康", "Temperature and health"));
    item(tr("核心温度", "Core temp"), number(data?.celsius, "°C", 1));
    item(tr("供电", "Power"), flag(data?.undervoltage, tr("检测到欠压", "Undervoltage"), tr("正常", "Normal")), data?.undervoltage ? "warning" : "plain");
    item(tr("降频", "Throttling"), flag(data?.throttled, tr("已降频", "Throttled"), tr("未触发", "Inactive")), data?.throttled ? "warning" : "plain");
    item(tr("软温控", "Soft limit"), flag(data?.softLimit, tr("生效", "Active"), tr("未触发", "Inactive")), data?.softLimit ? "warning" : "plain");
  };
  const net = () => {
    item(tr("当前接口", "Active iface"), status?.network.interface);
    item(tr("局域网 IP", "Local IP"), status?.network.ipv4);
    item(tr("上行", "Upload"), bytes(status?.network.txBytesPerSecond, true));
    item(tr("下行", "Download"), bytes(status?.network.rxBytesPerSecond, true));
  };

  if (tab === 0) {
    title(tr("设备", "Device"));
    item(tr("型号", "Model"), extra?.identity.model);
    item(tr("运行时间", "Uptime"), uptime(extra?.identity.uptimeSeconds));
    item(tr("系统", "OS"), extra?.identity.os);
    gap();
    title(tr("系统负载", "System load"));
    meter("CPU", status?.cpu.percent);
    meter(tr("内存", "Memory"), status?.memory.percent);
    meter(tr("存储", "Storage"), status?.disk.percent);
    gap();
    thermal(true);
    gap();
    title(tr("网络", "Network"));
    net();
  } else if (tab === 1) {
    title(tr("处理器", "Processor"));
    meter(tr("总利用率", "Total usage"), status?.cpu.percent);
    item(tr("当前频率", "Frequency"), number(status?.cpu.frequencyMHz, " MHz"));
    item(tr("最低频率", "Min frequency"), number(extra?.cpu.minMHz, " MHz"));
    item(tr("最高频率", "Max frequency"), number(extra?.cpu.maxMHz, " MHz"));
    item(tr("调速策略", "Governor"), extra?.cpu.governor);
    item(tr("架构", "Architecture"), extra?.identity.architecture);
    item(tr("内核", "Kernel"), extra?.identity.kernel);
    gap();
    title(tr("负载均值", "Load average"));
    item(tr("1 分钟", "1 min"), number(extra?.cpu.loadAverage[0], "", 2));
    item(tr("5 分钟", "5 min"), number(extra?.cpu.loadAverage[1], "", 2));
    item(tr("15 分钟", "15 min"), number(extra?.cpu.loadAverage[2], "", 2));
    gap();
    title(tr("每核心利用率", "Usage per core"));
    if (extra?.cpu.perCore.length) {
      for (const core of extra.cpu.perCore) meter(core.id.toUpperCase(), core.percent);
    } else item(tr("核心", "Core"), unknown);
    gap();
    thermal(true);
    gap();
    item(tr("运行时间", "Uptime"), uptime(extra?.identity.uptimeSeconds));
  } else if (tab === 2) {
    title(tr("物理内存", "Physical memory"));
    meter(tr("使用率", "Usage"), status?.memory.percent);
    item(tr("已用", "Used"), bytes(status?.memory.usedBytes));
    item(tr("可用", "Available"), bytes(extra?.memory.availableBytes));
    item(tr("总量", "Total"), bytes(status?.memory.totalBytes));
    item(tr("缓存", "Cached"), bytes(extra?.memory.cachedBytes));
    gap();
    title(tr("交换分区", "Swap"));
    const swap = extra?.memory;
    const canMeasure = swap?.swapUsedBytes != null && swap.swapTotalBytes != null && swap.swapTotalBytes > 0;
    meter(tr("使用率", "Usage"), canMeasure ? swap.swapUsedBytes! / swap.swapTotalBytes! * 100 : null);
    item(tr("已用", "Used"), bytes(swap?.swapUsedBytes));
    item(tr("总量", "Total"), bytes(swap?.swapTotalBytes));
  } else if (tab === 3) {
    title(tr("根文件系统", "Root filesystem"));
    meter(tr("使用率", "Usage"), status?.disk.percent);
    item(tr("设备", "Device"), extra?.storage.source);
    item(tr("格式", "Filesystem"), extra?.storage.filesystem);
    item(tr("挂载点", "Mount point"), "/");
    item(tr("可用", "Available"), bytes(status?.disk.availableBytes));
    item(tr("总量", "Total"), bytes(status?.disk.totalBytes));
    gap();
    title(tr("磁盘吞吐", "Disk throughput"));
    item(tr("读取", "Read"), bytes(extra?.storage.readBytesPerSecond, true));
    item(tr("写入", "Write"), bytes(extra?.storage.writeBytesPerSecond, true));
  } else {
    title(tr("当前连接", "Current connection"));
    net();
    item(tr("默认网关", "Gateway"), extra?.network.gateway);
    item(tr("主机名", "Hostname"), extra?.identity.hostname);
    gap();
    title(tr("网络接口", "Network interfaces"));
    if (!extra?.network.interfaces.length) item(tr("接口", "Interface"), unknown);
    for (const link of extra?.network.interfaces ?? []) {
      title(clean(link.name));
      item("IPv4", link.ipv4.join("  ") || unknown);
      item("IPv6", link.ipv6.join("  ") || unknown);
      item(tr("接收累计", "Total RX"), bytes(link.rxBytes));
      item(tr("发送累计", "Total TX"), bytes(link.txBytes));
      gap();
    }
  }
  return rows;
}

function position(left: number, top: number, width: number, height: number) {
  return { position: "absolute" as const, left, top, width, height };
}

const rowColor = { plain: "ink", caption: "accent", meter: "active", warning: "alert" } as const;

export function systemDashboardTitle() {
  return tr("系统监控", "System Dashboard");
}

export function createSystemDashboard(renderer: CliRenderer, actions: Actions) {
  const offsets = Array<number>(tabCount).fill(0);
  let tab = 0;
  let status: Status | null = null;
  let telemetry: SystemTelemetry | null = null;
  let window: ReturnType<typeof createWindow> | null = null;
  let scroll: ScrollBoxRenderable | null = null;
  let rowNodes: RowNode[] = [];

  function fillRows(bodyWidth: number) {
    if (!scroll) return;
    const rows = rowsFor(tab, bodyWidth, status, telemetry);
    while (rowNodes.length > rows.length) {
      const entry = rowNodes.pop()!;
      scroll.remove(entry.renderable);
      entry.renderable.destroyRecursively();
    }
    for (const [index, row] of rows.entries()) {
      const entry = rowNodes[index];
      if (entry) {
        if (entry.row.text !== row.text) entry.renderable.content = row.text;
        if (entry.row.tone !== row.tone) entry.renderable.fg = colors[rowColor[row.tone]];
        entry.row = row;
        continue;
      }
      const renderable = new TextRenderable(renderer, {
        content: row.text,
        width: "100%",
        height: 1,
        flexShrink: 0,
        fg: colors[rowColor[row.tone]],
        selectable: false,
        wrapMode: "none",
      });
      scroll.add(renderable);
      rowNodes.push({ renderable, row });
    }
  }

  const barWidth = () => window!.bodyWidth >= 52 ? 3 : 2;
  const rowWidth = () => window!.bodyWidth - 2 - barWidth();

  function mountScroll() {
    if (!window || window.bodyWidth < 24 || window.bodyHeight < 1) return;
    if (scroll) {
      window.body.remove(scroll);
      scroll.destroyRecursively();
    }
    rowNodes = [];
    scroll = new ScrollBoxRenderable(renderer, {
      ...position(0, 0, window.bodyWidth, window.bodyHeight),
      scrollY: true,
      scrollX: false,
      contentOptions: { flexDirection: "column" },
      viewportOptions: { paddingLeft: 1, paddingRight: 1 },
      backgroundColor: colors.panel,
      verticalScrollbarOptions: {
        width: barWidth(),
        showArrows: false,
        trackOptions: { backgroundColor: colors.track, foregroundColor: colors.active },
      },
    });
    window.body.add(scroll);
    fillRows(rowWidth());
    scroll.scrollTo(offsets[tab]);
  }

  function rememberScroll() {
    if (scroll) offsets[tab] = scroll.scrollTop;
  }

  function changeTab(next: number) {
    next = (next + tabCount) % tabCount;
    if (next === tab) return;
    rememberScroll();
    tab = next;
    window?.setActiveTab(tab);
    mountScroll();
  }

  function unmount() {
    if (!window) return;
    rememberScroll();
    window.root.parent?.remove(window.root);
    window.root.destroyRecursively();
    window = null;
    scroll = null;
    rowNodes = [];
  }

  function mount(parent: BoxRenderable, columns: number, rows: number) {
    unmount();
    const compact = columns < 52;
    const labels = [
      tr("1 总览", compact ? "1 Info" : "1 Overview"),
      "2 CPU",
      tr("3 内存", compact ? "3 RAM" : "3 Memory"),
      tr("4 存储", compact ? "4 Disk" : "4 Storage"),
      tr("5 网络", compact ? "5 Net" : "5 Network"),
    ];
    window = createWindow(renderer, parent, columns, rows, {
      title: systemDashboardTitle(),
      tabs: labels.map((label, index) => ({
        label: columns < 30 ? label.replace(" ", "") : label,
        action: () => changeTab(index),
      })),
      activeTab: tab,
      back: actions.back,
      menu: [
        { label: tr("[R 刷新]", "[R Refresh]"), action: actions.refresh },
      ],
    });
    mountScroll();
  }

  function update(nextStatus: Status | null, nextTelemetry: SystemTelemetry | null) {
    status = nextStatus;
    telemetry = nextTelemetry;
    if (window) fillRows(rowWidth());
  }

  function handleKey(name: string, shift = false): boolean {
    if (/^[1-5]$/.test(name)) changeTab(Number(name) - 1);
    else if (name === "left" || (name === "tab" && shift)) changeTab(tab - 1);
    else if (name === "right" || name === "tab") changeTab(tab + 1);
    else if (name === "up") scroll?.scrollBy(-1);
    else if (name === "down") scroll?.scrollBy(1);
    else if (name === "pageup") scroll?.scrollBy(-1, "viewport");
    else if (name === "pagedown") scroll?.scrollBy(1, "viewport");
    else if (name === "home") scroll?.scrollTo(0);
    else if (name === "end") scroll?.scrollTo(Infinity);
    else if (name === "escape" || name === "b") actions.back();
    else if (name === "r") actions.refresh();
    else return false;
    return true;
  }

  function reset() {
    offsets.fill(0);
    tab = 0;
    window?.setActiveTab(tab);
    mountScroll();
  }

  return { mount, unmount, update, handleKey, reset };
}
