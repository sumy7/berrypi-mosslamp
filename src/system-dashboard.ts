import { BoxRenderable, ScrollBoxRenderable, TextRenderable, type CliRenderer } from "@opentui/core";
import type { Status } from "./status.ts";
import type { SystemTelemetry } from "./system-telemetry.ts";

const tabs = ["1 Overview", "2 CPU", "3 内存", "4 存储", "5 网络"];
const palette = {
  paper: "#F1F0E2",
  panel: "#FCFBF0",
  forest: "#153A2A",
  active: "#176341",
  ink: "#162D23",
  muted: "#4E6254",
  track: "#C7D8C5",
  marker: "#E0EDDC",
  alert: "#903518",
};
const unknown = "--";

type Actions = { back: () => void; refresh: () => void; quit: () => void };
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
  return [days > 0 ? `${days}天` : "", hours > 0 || days > 0 ? `${hours}小时` : "", `${minutes % 60}分钟`].filter(Boolean).join(" ");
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
    if (separate) title("温度与健康");
    item("核心温度", number(data?.celsius, "°C", 1));
    item("供电", flag(data?.undervoltage, "检测到欠压", "正常"), data?.undervoltage ? "warning" : "plain");
    item("降频", flag(data?.throttled, "已降频", "未触发"), data?.throttled ? "warning" : "plain");
    item("软温控", flag(data?.softLimit, "生效", "未触发"), data?.softLimit ? "warning" : "plain");
  };
  const net = () => {
    item("当前接口", status?.network.interface);
    item("局域网 IP", status?.network.ipv4);
    item("上行", bytes(status?.network.txBytesPerSecond, true));
    item("下行", bytes(status?.network.rxBytesPerSecond, true));
  };

  if (tab === 0) {
    title("设备");
    item("型号", extra?.identity.model);
    item("运行时间", uptime(extra?.identity.uptimeSeconds));
    item("系统", extra?.identity.os);
    gap();
    title("系统负载");
    meter("CPU", status?.cpu.percent);
    meter("内存", status?.memory.percent);
    meter("存储", status?.disk.percent);
    gap();
    thermal(true);
    gap();
    title("网络");
    net();
  } else if (tab === 1) {
    title("处理器");
    meter("总利用率", status?.cpu.percent);
    item("当前频率", number(status?.cpu.frequencyMHz, " MHz"));
    item("最低频率", number(extra?.cpu.minMHz, " MHz"));
    item("最高频率", number(extra?.cpu.maxMHz, " MHz"));
    item("调速策略", extra?.cpu.governor);
    item("架构", extra?.identity.architecture);
    item("内核", extra?.identity.kernel);
    gap();
    title("负载均值");
    item("1 分钟", number(extra?.cpu.loadAverage[0], "", 2));
    item("5 分钟", number(extra?.cpu.loadAverage[1], "", 2));
    item("15 分钟", number(extra?.cpu.loadAverage[2], "", 2));
    gap();
    title("每核心利用率");
    if (extra?.cpu.perCore.length) {
      for (const core of extra.cpu.perCore) meter(core.id.toUpperCase(), core.percent);
    } else item("核心", unknown);
    gap();
    thermal(true);
    gap();
    item("运行时间", uptime(extra?.identity.uptimeSeconds));
  } else if (tab === 2) {
    title("物理内存");
    meter("使用率", status?.memory.percent);
    item("已用", bytes(status?.memory.usedBytes));
    item("可用", bytes(extra?.memory.availableBytes));
    item("总量", bytes(status?.memory.totalBytes));
    item("缓存", bytes(extra?.memory.cachedBytes));
    gap();
    title("交换分区");
    const swap = extra?.memory;
    const canMeasure = swap?.swapUsedBytes != null && swap.swapTotalBytes != null && swap.swapTotalBytes > 0;
    meter("使用率", canMeasure ? swap.swapUsedBytes! / swap.swapTotalBytes! * 100 : null);
    item("已用", bytes(swap?.swapUsedBytes));
    item("总量", bytes(swap?.swapTotalBytes));
  } else if (tab === 3) {
    title("根文件系统");
    meter("使用率", status?.disk.percent);
    item("设备", extra?.storage.source);
    item("格式", extra?.storage.filesystem);
    item("挂载点", "/");
    item("可用", bytes(status?.disk.availableBytes));
    item("总量", bytes(status?.disk.totalBytes));
    gap();
    title("磁盘吞吐");
    item("读取", bytes(extra?.storage.readBytesPerSecond, true));
    item("写入", bytes(extra?.storage.writeBytesPerSecond, true));
  } else {
    title("当前连接");
    net();
    item("默认网关", extra?.network.gateway);
    item("主机名", extra?.identity.hostname);
    gap();
    title("网络接口");
    if (!extra?.network.interfaces.length) item("接口", unknown);
    for (const link of extra?.network.interfaces ?? []) {
      title(clean(link.name));
      item("IPv4", link.ipv4.join("  ") || unknown);
      item("IPv6", link.ipv6.join("  ") || unknown);
      item("接收累计", bytes(link.rxBytes));
      item("发送累计", bytes(link.txBytes));
      gap();
    }
  }
  return rows;
}

function position(left: number, top: number, width: number, height: number) {
  return { position: "absolute" as const, left, top, width, height };
}

const rowColor = { plain: palette.ink, caption: palette.forest, meter: palette.active, warning: palette.alert };

export function createSystemDashboard(renderer: CliRenderer, actions: Actions) {
  const offsets = tabs.map(() => 0);
  let tab = 0;
  let status: Status | null = null;
  let telemetry: SystemTelemetry | null = null;
  let page: BoxRenderable | null = null;
  let scroll: ScrollBoxRenderable | null = null;
  let tabButtons: { background: BoxRenderable; label: TextRenderable }[] = [];
  let rowNodes: RowNode[] = [];
  let width = 0;
  let height = 0;

  function addButton(label: string, x: number, y: number, width: number, height: number, click: () => void) {
    const background = new BoxRenderable(renderer, {
      ...position(x, y, width, height),
      backgroundColor: palette.forest,
      onMouseDown: (event) => {
        if (event.button !== 0) return;
        event.stopPropagation();
        event.preventDefault();
        click();
      },
    });
    const caption = new TextRenderable(renderer, {
      ...position(0, Math.floor((height - 1) / 2), width, 1),
      content: clip(label, width),
      fg: palette.paper,
      textAlign: "center",
      wrapMode: "none",
      selectable: false,
    });
    background.add(caption);
    page!.add(background);
    return { background, label: caption };
  }

  function paintTabs() {
    for (const [index, { background, label }] of tabButtons.entries()) {
      background.backgroundColor = index === tab ? palette.active : palette.marker;
      label.fg = index === tab ? palette.paper : palette.ink;
    }
  }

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
        if (entry.row.tone !== row.tone) entry.renderable.fg = rowColor[row.tone];
        entry.row = row;
        continue;
      }
      const renderable = new TextRenderable(renderer, {
        content: row.text,
        width: "100%",
        height: 1,
        flexShrink: 0,
        fg: rowColor[row.tone],
        selectable: false,
        wrapMode: "none",
      });
      scroll.add(renderable);
      rowNodes.push({ renderable, row });
    }
  }

  const barWidth = () => width >= 52 ? 3 : 2;
  const bodyWidth = () => width - 2 - barWidth();

  function mountScroll() {
    if (!page || width < 24 || height < 7) return;
    if (scroll) {
      page.remove(scroll);
      scroll.destroyRecursively();
    }
    rowNodes = [];
    scroll = new ScrollBoxRenderable(renderer, {
      ...position(0, 3, width, height - 5),
      scrollY: true,
      scrollX: false,
      contentOptions: { flexDirection: "column" },
      viewportOptions: { paddingLeft: 1, paddingRight: 1 },
      backgroundColor: palette.panel,
      verticalScrollbarOptions: {
        width: barWidth(),
        showArrows: false,
        trackOptions: { backgroundColor: palette.track, foregroundColor: palette.active },
      },
    });
    page.add(scroll);
    fillRows(bodyWidth());
    scroll.scrollTo(offsets[tab]);
  }

  function rememberScroll() {
    if (scroll) offsets[tab] = scroll.scrollTop;
  }

  function changeTab(next: number) {
    next = (next + tabs.length) % tabs.length;
    if (next === tab) return;
    rememberScroll();
    tab = next;
    paintTabs();
    mountScroll();
  }

  function unmount() {
    if (!page) return;
    rememberScroll();
    page.parent?.remove(page);
    page.destroyRecursively();
    page = null;
    scroll = null;
    tabButtons = [];
    rowNodes = [];
  }

  function mount(parent: BoxRenderable, columns: number, rows: number) {
    unmount();
    width = columns;
    height = rows;
    page = new BoxRenderable(renderer, {
      ...position(0, 0, width, height),
      backgroundColor: palette.paper,
    });
    parent.add(page);
    page.add(new TextRenderable(renderer, {
      ...position(0, 0, width, 1),
      content: " System Dashboard",
      fg: palette.paper,
      bg: palette.forest,
      selectable: false,
      wrapMode: "none",
    }));
    if (width < 24 || height < 7) return;
    const tabWidth = Math.floor(width / tabs.length);
    for (const [index, name] of tabs.entries()) {
      const x = index * tabWidth;
      const localized = index === 0 && width < 52 ? "1 总览" : name;
      const label = width < 42 ? localized.replace(" ", "") : localized;
      tabButtons.push(addButton(label, x, 1, index === tabs.length - 1 ? width - x : tabWidth, 2, () => changeTab(index)));
    }
    paintTabs();
    mountScroll();
    const footerWidth = Math.floor(width / 3);
    addButton("[B 返回]", 0, height - 2, footerWidth, 2, actions.back);
    addButton("[R 刷新]", footerWidth, height - 2, footerWidth, 2, actions.refresh);
    addButton("回到桌面", footerWidth * 2, height - 2, width - footerWidth * 2, 2, actions.quit);
  }

  function update(nextStatus: Status | null, nextTelemetry: SystemTelemetry | null) {
    status = nextStatus;
    telemetry = nextTelemetry;
    fillRows(bodyWidth());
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
    else if (name === "q") actions.quit();
    else return false;
    return true;
  }

  function reset() {
    offsets.fill(0);
    tab = 0;
    paintTabs();
    mountScroll();
  }

  return { mount, unmount, update, handleKey, reset };
}
