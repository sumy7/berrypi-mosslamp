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
  return [days > 0 ? `${days}${tr("天", "d", "天", "日")}` : "", hours > 0 || days > 0 ? `${hours}${tr("小时", "h", "小時", "時間")}` : "", `${minutes % 60}${tr("分钟", "m", "分鐘", "分")}`].filter(Boolean).join(" ");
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
    if (separate) title(tr("温度与健康", "Temperature and health", "溫度與健康狀態", "温度と動作状態"));
    item(tr("核心温度", "Core temp", "核心溫度", "コア温度"), number(data?.celsius, "°C", 1));
    item(tr("供电", "Power", "供電", "電源"), flag(data?.undervoltage, tr("检测到欠压", "Undervoltage", "偵測到欠壓", "低電圧を検出"), tr("正常", "Normal", "正常", "正常")), data?.undervoltage ? "warning" : "plain");
    item(tr("降频", "Throttling", "降頻", "周波数制限"), flag(data?.throttled, tr("已降频", "Throttled", "已降頻", "制限中"), tr("未触发", "Inactive", "未觸發", "未作動")), data?.throttled ? "warning" : "plain");
    item(tr("软温控", "Soft limit", "軟體溫度限制", "ソフト温度制限"), flag(data?.softLimit, tr("生效", "Active", "生效中", "作動中"), tr("未触发", "Inactive", "未觸發", "未作動")), data?.softLimit ? "warning" : "plain");
  };
  const net = () => {
    item(tr("当前接口", "Active iface", "目前介面", "使用中のIF"), status?.network.interface);
    item(tr("局域网 IP", "Local IP", "區域網路 IP", "ローカルIP"), status?.network.ipv4);
    item(tr("上行", "Upload", "上行", "送信"), bytes(status?.network.txBytesPerSecond, true));
    item(tr("下行", "Download", "下行", "受信"), bytes(status?.network.rxBytesPerSecond, true));
  };

  if (tab === 0) {
    title(tr("设备", "Device", "裝置", "デバイス"));
    item(tr("型号", "Model", "型號", "モデル"), extra?.identity.model);
    item(tr("运行时间", "Uptime", "執行時間", "稼働時間"), uptime(extra?.identity.uptimeSeconds));
    item(tr("系统", "OS", "系統", "OS"), extra?.identity.os);
    gap();
    title(tr("系统负载", "System load", "系統負載", "システム負荷"));
    meter("CPU", status?.cpu.percent);
    meter(tr("内存", "Memory", "記憶體", "メモリ"), status?.memory.percent);
    meter(tr("存储", "Storage", "儲存空間", "ストレージ"), status?.disk.percent);
    gap();
    thermal(true);
    gap();
    title(tr("网络", "Network", "網路", "ネットワーク"));
    net();
  } else if (tab === 1) {
    title(tr("处理器", "Processor", "處理器", "プロセッサー"));
    meter(tr("总利用率", "Total usage", "總使用率", "全体使用率"), status?.cpu.percent);
    item(tr("当前频率", "Frequency", "目前頻率", "現在の周波数"), number(status?.cpu.frequencyMHz, " MHz"));
    item(tr("最低频率", "Min frequency", "最低頻率", "最低周波数"), number(extra?.cpu.minMHz, " MHz"));
    item(tr("最高频率", "Max frequency", "最高頻率", "最高周波数"), number(extra?.cpu.maxMHz, " MHz"));
    item(tr("调速策略", "Governor", "頻率調整策略", "ガバナー"), extra?.cpu.governor);
    item(tr("架构", "Architecture", "架構", "アーキテクチャ"), extra?.identity.architecture);
    item(tr("内核", "Kernel", "核心", "カーネル"), extra?.identity.kernel);
    gap();
    title(tr("负载均值", "Load average", "平均負載", "平均負荷"));
    item(tr("1 分钟", "1 min", "1 分鐘", "1分"), number(extra?.cpu.loadAverage[0], "", 2));
    item(tr("5 分钟", "5 min", "5 分鐘", "5分"), number(extra?.cpu.loadAverage[1], "", 2));
    item(tr("15 分钟", "15 min", "15 分鐘", "15分"), number(extra?.cpu.loadAverage[2], "", 2));
    gap();
    title(tr("每核心利用率", "Usage per core", "各核心使用率", "コア別使用率"));
    if (extra?.cpu.perCore.length) {
      for (const core of extra.cpu.perCore) meter(core.id.toUpperCase(), core.percent);
    } else item(tr("核心", "Core", "核心", "コア"), unknown);
    gap();
    thermal(true);
    gap();
    item(tr("运行时间", "Uptime", "執行時間", "稼働時間"), uptime(extra?.identity.uptimeSeconds));
  } else if (tab === 2) {
    title(tr("物理内存", "Physical memory", "實體記憶體", "物理メモリ"));
    meter(tr("使用率", "Usage", "使用率", "使用率"), status?.memory.percent);
    item(tr("已用", "Used", "已用", "使用済み"), bytes(status?.memory.usedBytes));
    item(tr("可用", "Available", "可用", "利用可能"), bytes(extra?.memory.availableBytes));
    item(tr("总量", "Total", "總量", "合計"), bytes(status?.memory.totalBytes));
    item(tr("缓存", "Cached", "快取", "キャッシュ"), bytes(extra?.memory.cachedBytes));
    gap();
    title(tr("交换分区", "Swap", "交換空間", "スワップ"));
    const swap = extra?.memory;
    const canMeasure = swap?.swapUsedBytes != null && swap.swapTotalBytes != null && swap.swapTotalBytes > 0;
    meter(tr("使用率", "Usage", "使用率", "使用率"), canMeasure ? swap.swapUsedBytes! / swap.swapTotalBytes! * 100 : null);
    item(tr("已用", "Used", "已用", "使用済み"), bytes(swap?.swapUsedBytes));
    item(tr("总量", "Total", "總量", "合計"), bytes(swap?.swapTotalBytes));
  } else if (tab === 3) {
    title(tr("根文件系统", "Root filesystem", "根檔案系統", "ルートファイルシステム"));
    meter(tr("使用率", "Usage", "使用率", "使用率"), status?.disk.percent);
    item(tr("设备", "Device", "裝置", "デバイス"), extra?.storage.source);
    item(tr("格式", "Filesystem", "格式", "ファイル形式"), extra?.storage.filesystem);
    item(tr("挂载点", "Mount point", "掛載點", "マウント先"), "/");
    item(tr("可用", "Available", "可用", "利用可能"), bytes(status?.disk.availableBytes));
    item(tr("总量", "Total", "總量", "合計"), bytes(status?.disk.totalBytes));
    gap();
    title(tr("磁盘吞吐", "Disk throughput", "磁碟傳輸速率", "ディスク転送速度"));
    item(tr("读取", "Read", "讀取", "読み込み"), bytes(extra?.storage.readBytesPerSecond, true));
    item(tr("写入", "Write", "寫入", "書き込み"), bytes(extra?.storage.writeBytesPerSecond, true));
  } else {
    title(tr("当前连接", "Current connection", "目前連線", "現在の接続"));
    net();
    item(tr("默认网关", "Gateway", "預設閘道", "ゲートウェイ"), extra?.network.gateway);
    item(tr("主机名", "Hostname", "主機名稱", "ホスト名"), extra?.identity.hostname);
    gap();
    title(tr("网络接口", "Network interfaces", "網路介面", "ネットワークIF"));
    if (!extra?.network.interfaces.length) item(tr("接口", "Interface", "介面", "インターフェース"), unknown);
    for (const link of extra?.network.interfaces ?? []) {
      title(clean(link.name));
      item("IPv4", link.ipv4.join("  ") || unknown);
      item("IPv6", link.ipv6.join("  ") || unknown);
      item(tr("接收累计", "Total RX", "累計接收", "受信合計"), bytes(link.rxBytes));
      item(tr("发送累计", "Total TX", "累計傳送", "送信合計"), bytes(link.txBytes));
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
  return tr("系统监控", "System Dashboard", "系統監控", "システム監視");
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
      tr("1 总览", compact ? "1 Info" : "1 Overview", "1 總覽", "1 概要"),
      "2 CPU",
      tr("3 内存", compact ? "3 RAM" : "3 Memory", "3 記憶體", "3 メモリ"),
      tr("4 存储", compact ? "4 Disk" : "4 Storage", "4 儲存", "4 ディスク"),
      tr("5 网络", compact ? "5 Net" : "5 Network", "5 網路", "5 ネット"),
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
        { label: tr("[R 刷新]", "[R Refresh]", "[R 重新整理]", "[R 更新]"), action: actions.refresh },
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
