import { BoxRenderable, TextRenderable, createCliRenderer, link, t, type MouseEvent } from "@opentui/core";
import { createCalendarApp } from "../apps/calendar-app.ts";
import { createColorTest } from "../apps/color-test.ts";
import { createSettingsApp } from "../apps/settings-app.ts";
import { createSystemDashboard, systemDashboardTitle } from "../apps/system-dashboard.ts";
import { createTouchTest } from "../apps/touch-test.ts";
import { holidayCountdown, monthDays, type CalendarDate } from "../calendar.ts";
import { holidayLabel, lunarLabels } from "../i18n/calendar.ts";
import { getLocale, locales, setLocale, tr } from "../i18n/index.ts";
import { weatherLocationLabel } from "../i18n/weather.ts";
import { loadPreferences, savePreferences, type Preferences } from "../preferences.ts";
import { createStatusSampler, type Status } from "../system/status.ts";
import { createSystemTelemetrySampler, type SystemTelemetry } from "../system/system-telemetry.ts";
import { colors, setTheme } from "../ui/theme.ts";
import { clipText } from "../ui/window.ts";
import { createLauncher } from "./launcher.ts";

type View = "home" | "launcher" | "system" | "touch" | "colors" | "settings" | "calendar";
const title = () => tr("苔灯 · Mosslamp", "Mosslamp", "苔燈 · Mosslamp", "Mosslamp");
const timeZone = process.env.MOSSLAMP_TIMEZONE?.trim() || "Asia/Shanghai";
let preferences = await loadPreferences();
setTheme(preferences.theme);
setLocale(preferences.locale);
const sampleStatus = createStatusSampler(() => preferences);
const sampleSystemTelemetry = createSystemTelemetrySampler();
const clockOptions = { timeZone, hour: "2-digit", minute: "2-digit", second: "2-digit" } as const;
const clockFormat = new Intl.DateTimeFormat("zh-CN", { ...clockOptions, hourCycle: "h23" });
const clockFormat12h = Object.fromEntries(locales.map((locale) =>
  [locale, new Intl.DateTimeFormat(locale, { ...clockOptions, hourCycle: "h12" })],
));
const dateFormat = new Intl.DateTimeFormat("zh-CN", {
  timeZone,
  year: "numeric",
  month: "numeric",
  day: "numeric",
  weekday: "short",
});
const englishDate = new Intl.DateTimeFormat("en", { timeZone, month: "short", day: "numeric", weekday: "short" });
const traditionalWeekday = new Intl.DateTimeFormat("zh-TW", { timeZone, weekday: "short" });
const japaneseDate = new Intl.DateTimeFormat("ja", { timeZone, month: "long", day: "numeric", weekday: "short" });
const englishMonth = new Intl.DateTimeFormat("en", { timeZone: "UTC", month: "short", year: "numeric" });
const clockDigits = [
  ["███", "█ █", "█ █", "█ █", "███"], [" ██", "  █", "  █", "  █", "  █"],
  ["███", "  █", "███", "█  ", "███"], ["███", "  █", "███", "  █", "███"],
  ["█ █", "█ █", "███", "  █", "  █"], ["███", "█  ", "███", "  █", "███"],
  ["███", "█  ", "███", "█ █", "███"], ["███", "  █", "  █", " █ ", " █ "],
  ["███", "█ █", "███", "█ █", "███"], ["███", "█ █", "███", "  █", "███"],
];
const secondDigits = clockDigits.map((digit) => {
  const rows = ["   ", ...digit];
  const halfBlocks = [" ", "▄", "▀", "█"];
  return [0, 2, 4].map((row) => [...rows[row]].map((top, column) => {
    const bottom = rows[row + 1][column];
    return halfBlocks[Number(top === "█") * 2 + Number(bottom === "█")];
  }).join(""));
});

const renderer = await createCliRenderer({
  backgroundColor: colors.paper,
  consoleMode: "disabled",
  useMouse: true,
  enableMouseMovement: false,
  useKittyKeyboard: null,
  screenMode: "alternate-screen",
  exitOnCtrlC: false,
  exitSignals: [],
  targetFps: 12,
});

const systemDashboard = createSystemDashboard(renderer, {
  back: () => show("home"),
  refresh: () => { void refresh(); },
});
const colorTest = createColorTest(renderer, {
  back: () => show("home"),
});
const settingsApp = createSettingsApp(renderer, {
  back: () => show("home"),
  preferences: () => preferences,
  update: updatePreferences,
  status: () => ({
    idle: "",
    saving: tr("正在保存", "Saving", "正在保存", "保存中"),
    saved: tr("已保存", "Saved", "已保存", "保存しました"),
    error: tr("设置保存失败", "Could not save settings", "儲存設定失敗", "設定を保存できませんでした"),
  })[preferencesStatus],
});
const touchTest = createTouchTest(renderer, () => show("home"));
const launcher = createLauncher(renderer, [
  {
    id: "system", title: systemDashboardTitle, shortcut: "d", open: () => show("system"),
    description: () => tr("CPU、内存、存储和网络", "CPU, memory, disk and network", "CPU、記憶體、儲存與網路", "CPU・メモリ・ストレージ・ネットワーク"),
  },
  {
    id: "touch", title: () => tr("触控测试", "Touch Test", "觸控測試", "タッチテスト"), shortcut: "t", open: () => show("touch"),
    description: () => tr("五点落点检测", "Five-point touch test", "五點觸控檢測", "5か所のタッチ位置を測定"),
  },
  {
    id: "colors", title: () => tr("颜色测试", "Color Test", "色彩測試", "色表示テスト"), shortcut: "c", open: () => show("colors"),
    description: () => tr("调色盘和全屏纯色", "Palette and full-screen swatches", "調色盤和全螢幕純色", "カラーパレットと全画面の単色表示"),
  },
  {
    id: "settings", title: () => tr("设置", "Settings", "設定", "設定"), shortcut: "s", open: () => show("settings"),
    description: () => tr("主题、时钟和天气", "Language, themes and preferences", "主題、時鐘和天氣", "テーマ・時計・天気"),
  },
  {
    id: "calendar", title: () => tr("日历", "Calendar", "日曆", "カレンダー"), shortcut: "m", open: () => openCalendar(),
    description: () => tr("农历、节假日和年度进度", "Lunar dates and holidays", "農曆、節假日和年度進度", "旧暦・休日・年の経過"),
  },
  {
    id: "desktop", title: () => tr("回到桌面", "Exit to Desktop", "回到桌面", "デスクトップに戻る"), shortcut: "q",
    description: () => tr("关闭苔灯全屏", "Close Mosslamp", "關閉苔燈全螢幕", "Mosslampを終了"),
    confirm: () => tr("关闭苔灯并回到桌面？", "Close Mosslamp and exit?", "關閉苔燈並回到桌面？", "デスクトップに戻りますか？"),
    open: () => { void quit(); },
  },
], () => show("home"));

let view: View = "home";
let scene: BoxRenderable | undefined;
let redraw: (() => void)[] = [];
let status: Status | null = null;
let telemetry: SystemTelemetry | null = null;
let telemetryPending = false;
let samplingAvailable = false;
let polling = false;
let closed = false;
let now = new Date();
let dateKey = "";
let monthOffset = 0;
let preferencesWrite = Promise.resolve();
let preferencesStatus: "idle" | "saving" | "saved" | "error" = "idle";
let preferencesRevision = 0;

const calendarApp = createCalendarApp(renderer, {
  back: () => show("home"),
  today: currentCalendarDate,
  weekStart: () => preferences.weekStart,
});

function parts(format: Intl.DateTimeFormat, date: Date) {
  return Object.fromEntries(format.formatToParts(date).map(({ type, value }) => [type, value]));
}

function positioned(x: number, y: number, width: number, height: number) {
  return { position: "absolute" as const, left: x, top: y, width, height };
}

function box(
  x: number, y: number, width: number, height: number,
  backgroundColor: string, options: { border?: boolean; onMouseDown?: (event: MouseEvent) => void } = {},
  parent = scene!,
) {
  const node = new BoxRenderable(renderer, {
    ...positioned(x, y, width, height),
    backgroundColor,
    border: false,
    ...(options.border ? { borderColor: colors.line } : {}),
    ...options,
  });
  parent.add(node);
  return node;
}

function text(
  x: number, y: number, width: number, value: string | (() => string),
  fg = colors.ink, height = 1, textAlign: "left" | "center" | "right" = "left", bg?: string,
  parent = scene!, url?: string,
) {
  if (width <= 0 || height <= 0) return;
  const measure = () => (typeof value === "string" ? value : value()).split("\n").map((line) => clipText(line, width)).join("\n");
  const format = (label: string) => url && status?.weather ? t`${link(url)(label)}` : label;
  let content = measure();
  const node = new TextRenderable(renderer, {
    ...positioned(x, y, width, height),
    content: format(content),
    fg,
    bg,
    textAlign,
    wrapMode: "none",
    selectable: false,
  });
  parent.add(node);
  if (typeof value === "function") {
    redraw.push(() => {
      const next = measure();
      if (next !== content) {
        content = next;
        node.content = format(next);
      }
    });
  }
}

function tap(action: () => void) {
  return (event: MouseEvent) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();
    action();
  };
}

function button(x: number, y: number, width: number, height: number, label: string, action: () => void, parent = scene!) {
  if (width <= 0 || height <= 0) return;
  const node = box(x, y, width, height, colors.button, { onMouseDown: tap(action) }, parent);
  text(0, Math.floor((height - 1) / 2), width, label, colors.chromeText, 1, "center", undefined, node);
}

function number(value: number | null | undefined, suffix = "", decimals = 0): string {
  return value != null && Number.isFinite(value) ? value.toFixed(decimals) + suffix : "--";
}

function speed(value: number | null | undefined) {
  if (value == null) return "--";
  if (value < 1000) return number(value, "B/s");
  if (value < 1_000_000) return number(value / 1000, "KB/s", 1);
  return number(value / 1_000_000, "MB/s", 1);
}

function weatherCondition(code: number) {
  if (code === 0) return tr("晴", "Clear", "晴", "晴れ");
  if (code === 1) return tr("少云", "Mostly clear", "少雲", "おおむね晴れ");
  if (code === 2) return tr("多云", "Partly cloudy", "多雲", "一部曇り");
  if (code === 3) return tr("阴", "Overcast", "陰", "曇り");
  if (code === 45 || code === 48) return tr("雾", "Fog", "霧", "霧");
  if (code >= 95) return tr("雷雨", "Thunderstorms", "雷雨", "雷雨");
  if ([71, 73, 75, 77, 85, 86].includes(code)) return tr("雪", "Snow", "雪", "雪");
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return tr("雨", "Rain", "雨", "雨");
  return "";
}

const weatherAttribution = "https://open-meteo.com/en/licence";

function weather() {
  const state = status?.weather;
  return state
    ? [weatherLocationLabel(state.location), weatherCondition(state.code), number(state.temperatureC, "°C", 1)].filter(Boolean).join(" · ")
    : tr("天气暂不可用", "Weather unavailable", "天氣暫時無法取得", "天気を取得できません");
}

function networkName() {
  if (!status) return "--";
  const { connected, kind } = status.network;
  if (!connected) return tr("未连接", "Offline", "未連線", "未接続");
  return kind === "wifi" ? "Wi-Fi" : kind === "ethernet" ? tr("有线", "Ethernet", "有線", "有线") : tr("已连接", "Connected", "已連線", "接続済み");
}

function fresh() {
  return samplingAvailable && !!status && Date.now() - Date.parse(status.sampledAt) <= 10_000;
}

function stateLine() {
  if (fresh()) return "";
  if (status) return tr("采集异常 · 保留上次读数", "Last readings shown", "資料擷取失敗 · 保留上次讀數", "取得エラー · 前回の値を表示");
  return polling
    ? tr("正在读取状态", "Reading status", "正在讀取狀態", "状態を取得中")
    : tr("状态数据不可用", "Status unavailable", "狀態資料無法取得", "状態を取得できません");
}

function drawHeader(width: number, title: string) {
  box(0, 0, width, 1, colors.forest);
  const rightWidth = Math.min(22, Math.floor(width / 2));
  text(1, 0, width - rightWidth - 1, title, colors.chromeText);
  text(width - rightWidth, 0, rightWidth - 1, stateLine, colors.chromeText, 1, "right");
}

function drawFooter(width: number, height: number, entries: [string, () => void][]) {
  const segment = Math.floor(width / entries.length);
  const top = height - 2;
  box(0, top, width, 2, colors.forest);
  for (const [index, [label, action]] of entries.entries()) {
    const x = index * segment;
    const cellWidth = index === entries.length - 1 ? width - x : segment;
    button(x + 1, top, cellWidth - 2, 2, label, action);
  }
}

function overviewFooter(width: number, height: number) {
  drawFooter(width, height, [
    [tr("[L 启动器]", "[L Launcher]", "[L 啟動器]", "[L ランチャー]"), () => show("launcher")],
    [tr("[R 刷新]", "[R Refresh]", "[R 重新整理]", "[R 更新]"), () => { void refresh(); }],
  ]);
}

function dateLine() {
  const date = parts(dateFormat, now);
  return tr(
    `${date.month}月${date.day}日  ${date.weekday}`,
    englishDate.format(now),
    `${date.month}月${date.day}日  ${traditionalWeekday.format(now)}`,
    japaneseDate.format(now),
  );
}

function currentCalendarDate(): CalendarDate {
  const { year, month, day } = parts(dateFormat, now);
  return { year: Number(year), month: Number(month), day: Number(day) };
}

function holidaySummary() {
  const next = holidayCountdown(currentCalendarDate());
  if (!next) return tr("暂无已公布假期", "No announced holiday", "暫無已公布的假期", "発表済みの連休はありません");
  const name = holidayLabel(next.holiday.name);
  if (next.days === 0) return tr(`${name}假期今日开始`, `${name} today`, `${name}假期今天開始`, `今日から${name}の連休`);
  return tr(`距${name}假期 ${next.days} 天`, `${next.days}d to ${name}`, `距${name}假期還有 ${next.days} 天`, `${name}まであと${next.days}日`);
}

function lunarLine() {
  const lunar = lunarLabels(currentCalendarDate());
  return lunar ? tr(`农历${lunar.label}`, `Lunar: ${lunar.label}`, `農曆 ${lunar.label}`, `旧暦 ${lunar.label}`) : "";
}

function clockParts() {
  return parts(preferences.clockFormat === "12h" ? clockFormat12h[getLocale()] : clockFormat, now);
}

function compactClock() {
  const { hour, minute, second, dayPeriod } = clockParts();
  const time = preferences.showSeconds ? `${hour}:${minute}:${second}` : `${hour}:${minute}`;
  return [dayPeriod, time, dateLine()].filter(Boolean).join("  ");
}

function clock() {
  const { hour, minute } = clockParts();
  const display = `${hour}:${minute}`;
  return [0, 1, 2, 3, 4].map((row) => [...display].map((digit) =>
    digit === ":" ? [" ", "█", " ", "█", " "][row] : clockDigits[Number(digit)][row],
  ).join(" ")).join("\n");
}

function clockSeconds() {
  const { second } = clockParts();
  return [0, 1, 2].map((row) => [...second].map((digit) => secondDigits[Number(digit)][row]).join(" ")).join("\n");
}

function drawClock(x: number, y: number, width: number) {
  const timeWidth = 17;
  const secondsWidth = 7;
  const totalWidth = timeWidth + (preferences.showSeconds ? 1 + secondsWidth : 0);
  const start = x + Math.floor((width - totalWidth) / 2);
  text(start, y, timeWidth, clock, colors.accent, 5);
  if (preferences.showSeconds) {
    text(start + timeWidth + 1, y + 2, secondsWidth, clockSeconds, colors.accent, 3);
  }
  const lunar = lunarLine();
  text(x, y + 5, width, () => [clockParts().dayPeriod, lunar].filter(Boolean).join(" · "), colors.muted, 1, "center");
}

function drawCalendar(x: number, y: number, width: number, height: number) {
  const today = currentCalendarDate();
  const monthStart = new Date(Date.UTC(today.year, today.month - 1 + monthOffset, 1));
  const year = monthStart.getUTCFullYear();
  const month = monthStart.getUTCMonth() + 1;
  const mondayFirst = preferences.weekStart === "monday";
  const firstWeekday = (monthStart.getUTCDay() + (mondayFirst ? 6 : 0)) % 7;
  const days = monthDays(year, month);
  const contentWidth = width - 2;
  const contentHeight = height - 2;
  const firstColumn = Math.floor((contentWidth - 21) / 2);
  const weekStep = height >= 17 ? 2 : 1;
  const openMonth = () => openCalendar(monthOffset === 0 ? today : { year, month, day: 1 });
  const frame = box(x, y, width, height, colors.panel, { border: true, onMouseDown: tap(openMonth) });
  const panel = box(0, 0, contentWidth, contentHeight, colors.panel, {}, frame);
  button(0, 0, 3, 1, "‹", () => moveMonth(-1), panel);
  button(contentWidth - 3, 0, 3, 1, "›", () => moveMonth(1), panel);
  text(3, 0, contentWidth - 6, tr(`${year}年 ${month}月`, englishMonth.format(monthStart), `${year}年 ${month}月`, `${year}年${month}月`), colors.accent, 1, "center", undefined, panel);
  const weekHeader = mondayFirst
    ? tr("一 二 三 四 五 六 日", "Mo Tu We Th Fr Sa Su", "一 二 三 四 五 六 日", "月 火 水 木 金 土 日")
    : tr("日 一 二 三 四 五 六", "Su Mo Tu We Th Fr Sa", "日 一 二 三 四 五 六", "日 月 火 水 木 金 土");
  text(firstColumn, 1, 21, weekHeader, colors.muted, 1, "left", undefined, panel);
  for (let day = 1; day <= days; day++) {
    const slot = firstWeekday + day - 1;
    const isToday = monthOffset === 0 && day === today.day;
    const cell = box(firstColumn + slot % 7 * 3, 2 + Math.floor(slot / 7) * weekStep,
      3, weekStep, colors.panel, { onMouseDown: tap(() => openCalendar({ year, month, day })) }, panel);
    text(
      0, 0, 2, String(day).padStart(2, " "), isToday ? colors.onAccent : colors.ink, 1, "left",
      isToday ? colors.accent : undefined, cell,
    );
  }
  const lastDateRow = 2 + Math.floor((firstWeekday + days - 1) / 7) * weekStep + weekStep - 1;
  if (lastDateRow < contentHeight - 2) {
    button(0, contentHeight - 2, getLocale() === "en" ? 12 : 10, 1, tr("[M 日历]", "[M Calendar]", "[M 日曆]", "[M 暦]"), openMonth, panel);
    if (monthOffset !== 0) {
      button(contentWidth - 8, contentHeight - 2, 8, 1, tr("[0 本月]", "[0 Today]", "[0 本月]", "[0 今月]"), () => moveMonth(0, true), panel);
    }
  }
  text(0, contentHeight - 1, contentWidth, holidaySummary(), colors.accent, 1, "center", undefined, panel);
}

const resources = [
  [() => "CPU", () => number(status?.cpu.percent, "%")],
  [() => tr("内存", "RAM", "記憶體", "メモリ"), () => number(status?.memory.percent, "%")],
  [() => tr("磁盘", "Disk", "磁碟", "ディスク"), () => number(status?.disk.percent, "%")],
  [() => tr("温度", "Temp", "溫度", "温度"), () => number(status?.temperature.celsius, "°C", 1)],
] as const;

function drawOverview(width: number, height: number) {
  drawHeader(width, title());
  box(0, 1, width, 1, colors.paper);
  text(1, 1, width - 27, () => `IP ${status?.network.ipv4 ?? "--"} · ${networkName()}`, colors.accent);
  text(width - 25, 1, 24, () => `↑ ${speed(status?.network.txBytesPerSecond)}  ↓ ${speed(status?.network.rxBytesPerSecond)}`, colors.muted, 1, "right");

  const panelTop = 3;
  const resourceTop = height - 6;
  const panelHeight = resourceTop - panelTop;
  const calendarWidth = Math.max(23, Math.floor((width - 3) * 0.44));
  const clockWidth = width - calendarWidth - 3;
  box(1, panelTop, clockWidth, panelHeight, colors.panel, { border: true });
  text(2, panelTop + 1, clockWidth - 2, dateLine, colors.muted, 1, "center");
  const clockY = panelTop + Math.max(2, Math.floor((panelHeight - 8) / 2));
  drawClock(2, clockY, clockWidth - 2);
  if (preferences.showWeather) {
    text(2, panelTop + panelHeight - 3, clockWidth - 2, weather, colors.ink, 1, "center", undefined, scene, weatherAttribution);
    text(
      2, panelTop + panelHeight - 2, clockWidth - 2,
      () => status?.weather?.stale ? tr("显示上次预报", "Cached forecast", "顯示上次預報", "前回の予報を表示") : "",
      colors.muted, 1, "center",
    );
  }
  drawCalendar(clockWidth + 2, panelTop, calendarWidth, panelHeight);

  box(1, resourceTop + 1, width - 2, 3, colors.marker);
  const slotWidth = Math.floor((width - 2) / resources.length);
  for (const [index, [label, read]] of resources.entries()) {
    const x = 1 + index * slotWidth;
    text(x, resourceTop + 1, slotWidth, label(), colors.muted, 1, "center");
    text(x, resourceTop + 2, slotWidth, read, colors.accent, 1, "center");
  }
  text(1, height - 3, width - 2, () => {
    const temperature = status?.temperature;
    if (temperature?.undervoltage) return tr("供电欠压", "Undervoltage", "供電欠壓", "電源電圧低下");
    if (temperature?.throttled || temperature?.softLimit) return tr("温控生效", "Thermal throttling", "溫度限制生效中", "温度制限が作動中");
    return "";
  }, colors.alert);
  overviewFooter(width, height);
}

function drawCompact(width: number, height: number) {
  drawHeader(width, title());
  if (height >= 4) button(1, 1, width - 2, 1, holidaySummary(), () => openCalendar());
  const lunar = lunarLine();
  const lines = [
    compactClock,
    () => lunar,
    ...(preferences.showWeather ? [weather, () => status?.weather?.stale ? tr("显示上次预报", "Cached forecast", "顯示上次預報", "前回の予報を表示") : ""] : []),
    () => `IP ${status?.network.ipv4 ?? "--"} · ${networkName()}`,
    () => `↑ ${speed(status?.network.txBytesPerSecond)}  ↓ ${speed(status?.network.rxBytesPerSecond)}`,
    ...resources.map(([label, value]) => () => `${label()} ${value()}`),
  ];
  for (const [index, line] of lines.slice(0, Math.max(0, height - 4)).entries()) {
    text(1, index + 2, width - 2, line, index === 0 ? colors.accent : colors.ink,
      1, "left", undefined, scene, line === weather ? weatherAttribution : undefined);
  }
  if (height >= 4 && width >= 36) overviewFooter(width, height);
}

function updateValues() {
  if (!closed) for (const update of redraw) update();
}

function draw() {
  if (closed) return;
  if (scene) {
    launcher.unmount();
    calendarApp.unmount();
    settingsApp.unmount();
    systemDashboard.unmount();
    colorTest.unmount();
    touchTest.unmount();
    renderer.root.remove(scene);
    scene.destroyRecursively();
  }
  scene = new BoxRenderable(renderer, {
    width: "100%",
    height: "100%",
    backgroundColor: colors.paper,
  });
  renderer.root.add(scene);
  redraw = [];
  const { width, height } = renderer;
  if (view === "launcher") launcher.mount(scene, width, height);
  else if (view === "calendar") calendarApp.mount(scene, width, height);
  else if (view === "settings") settingsApp.mount(scene, width, height);
  else if (view === "touch") touchTest.mount(scene);
  else if (view === "colors") colorTest.mount(scene, width, height);
  else if (view === "system") {
    systemDashboard.mount(scene, width, height);
    systemDashboard.update(status, telemetry);
  }
  else if (width >= 52 && height >= 20) drawOverview(width, height);
  else drawCompact(width, height);
  renderer.requestRender();
}

function moveMonth(offset: number, reset = false) {
  monthOffset = reset ? 0 : monthOffset + offset;
  draw();
}

function show(next: View) {
  if (next === view) return;
  view = next;
  if (view === "touch") touchTest.reset();
  if (view === "system") systemDashboard.reset();
  if (view === "colors") colorTest.reset();
  if (view === "settings") settingsApp.reset();
  draw();
  if (view === "system") void refresh();
}

function openCalendar(date?: CalendarDate) {
  calendarApp.reset(date);
  show("calendar");
}

function updatePreferences(patch: Partial<Preferences>) {
  const next = { ...preferences, ...patch };
  const themeChanged = next.theme !== preferences.theme;
  const localeChanged = next.locale !== preferences.locale;
  const weatherChanged = next.showWeather !== preferences.showWeather || next.weatherCity !== preferences.weatherCity;
  preferences = next;
  preferencesStatus = "saving";
  if (weatherChanged && status) status = { ...status, weather: null };
  if (themeChanged) {
    setTheme(next.theme);
    syncTheme();
  }
  if (localeChanged) setLocale(next.locale);
  if (themeChanged || localeChanged) draw();
  else settingsApp.update();
  if (weatherChanged) void refresh();

  const revision = ++preferencesRevision;
  const report = (message: "saved" | "error") => {
    if (closed || revision !== preferencesRevision) return;
    preferencesStatus = message;
    if (view === "settings") settingsApp.update();
  };
  preferencesWrite = savePreferences(next).then(() => report("saved"), () => report("error"));
}

function syncTheme() {
  renderer.setBackgroundColor(colors.paper);
  if (process.env.MOSSLAMP_VTE_HOST === "1") process.stdout.write(`\x1b]11;${colors.paper}\x07`);
}

async function refreshTelemetry() {
  if (telemetryPending) return;
  telemetryPending = true;
  try {
    telemetry = await sampleSystemTelemetry();
  } catch {
    telemetry = null;
  } finally {
    telemetryPending = false;
    if (view === "system" && !closed) systemDashboard.update(status, telemetry);
  }
}

async function refresh() {
  if (closed) return;
  if (view === "system") void refreshTelemetry();
  if (polling) return;
  polling = true;
  updateValues();
  try {
    status = await sampleStatus();
    samplingAvailable = true;
  } catch {
    samplingAvailable = false;
  } finally {
    polling = false;
    updateValues();
    if (view === "system" && !closed) systemDashboard.update(status, telemetry);
  }
}

function tick() {
  now = new Date();
  const nextDateKey = dateFormat.format(now);
  if (dateKey !== nextDateKey) {
    dateKey = nextDateKey;
    draw();
  } else updateValues();
}

const clockTimer = setInterval(tick, 1000);
const statusTimer = setInterval(() => { void refresh(); }, 3000);

async function quit() {
  if (closed) return;
  closed = true;
  clearInterval(clockTimer);
  clearInterval(statusTimer);
  launcher.unmount();
  calendarApp.unmount();
  settingsApp.unmount();
  systemDashboard.unmount();
  colorTest.unmount();
  touchTest.unmount();
  renderer.destroy();
  await Promise.all([renderer.closed, touchTest.flush(), preferencesWrite]);
}

process.once("SIGINT", () => { void quit(); });
process.once("SIGTERM", () => { void quit(); });
renderer.on("resize", draw);
renderer.keyInput.on("keypress", ({ name, ctrl, shift }) => {
  if (ctrl && name === "c") { void quit(); return; }
  if (view === "launcher" && launcher.handleKey(name)) return;
  if (view === "calendar" && calendarApp.handleKey(name)) return;
  if (view === "settings" && settingsApp.handleKey(name, shift)) return;
  if (view === "colors" && colorTest.handleKey(name)) return;
  if (view === "touch" && touchTest.handleKey(name)) return;
  if (view === "system" && systemDashboard.handleKey(name, shift)) return;
  if (name === "l" && (view === "home" || view === "launcher")) show(view === "launcher" ? "home" : "launcher");
  else if (name === "r") void refresh();
  else if (view === "home") {
    if (name === "m") openCalendar();
    else if (name === "left") moveMonth(-1);
    else if (name === "right") moveMonth(1);
    else if (name === "0") moveMonth(0, true);
  }
});

syncTheme();
tick();
void refresh();
