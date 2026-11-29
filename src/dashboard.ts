import { appendFile } from "node:fs/promises";
import { BoxRenderable, TextRenderable, createCliRenderer, link, t, type MouseEvent } from "@opentui/core";
import { createCalendarApp } from "./calendar-app.ts";
import { holidayCountdown, lunarDate, monthDays, type CalendarDate } from "./calendar.ts";
import { createColorTest } from "./color-test.ts";
import { createLauncher } from "./launcher.ts";
import { loadPreferences, savePreferences, type Preferences } from "./preferences.ts";
import { createSettingsApp } from "./settings-app.ts";
import { createStatusSampler, type Status } from "./status.ts";
import { createSystemDashboard } from "./system-dashboard.ts";
import { createSystemTelemetrySampler, type SystemTelemetry } from "./system-telemetry.ts";
import { colors, setTheme } from "./theme.ts";

type View = "home" | "launcher" | "system" | "touch" | "colors" | "settings" | "calendar";
type Bounds = { x: number; y: number; width: number; height: number };
type Point = { x: number; y: number };

const title = "苔灯 · Mosslamp";
const timeZone = process.env.MOSSLAMP_TIMEZONE?.trim() || "Asia/Shanghai";
let preferences = await loadPreferences();
setTheme(preferences.theme);
const sampleStatus = createStatusSampler(() => preferences);
const sampleSystemTelemetry = createSystemTelemetrySampler();
const clockOptions = { timeZone, hour: "2-digit", minute: "2-digit", second: "2-digit" } as const;
const clockFormat = new Intl.DateTimeFormat("zh-CN", { ...clockOptions, hourCycle: "h23" });
const clockFormat12h = new Intl.DateTimeFormat("zh-CN", { ...clockOptions, hourCycle: "h12" });
const dateFormat = new Intl.DateTimeFormat("zh-CN", {
  timeZone,
  year: "numeric",
  month: "numeric",
  day: "numeric",
  weekday: "short",
});
const clockDigits = [
  ["███", "█ █", "█ █", "█ █", "███"], [" ██", "  █", "  █", "  █", "  █"],
  ["███", "  █", "███", "█  ", "███"], ["███", "  █", "███", "  █", "███"],
  ["█ █", "█ █", "███", "  █", "  █"], ["███", "█  ", "███", "  █", "███"],
  ["███", "█  ", "███", "█ █", "███"], ["███", "  █", "  █", " █ ", " █ "],
  ["███", "█ █", "███", "█ █", "███"], ["███", "█ █", "███", "  █", "███"],
];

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
  status: () => preferencesStatus,
});
const launcher = createLauncher(renderer, [
  { id: "system", title: "System Dashboard", description: "CPU、内存、存储和网络", shortcut: "d", open: () => show("system") },
  { id: "touch", title: "触控测试", description: "五点落点检测", shortcut: "t", open: () => show("touch") },
  { id: "colors", title: "颜色测试", description: "调色盘和全屏纯色", shortcut: "c", open: () => show("colors") },
  { id: "settings", title: "设置", description: "主题、时钟和天气", shortcut: "s", open: () => show("settings") },
  { id: "calendar", title: "日历", description: "农历、节假日和年度进度", shortcut: "m", open: () => openCalendar() },
  { id: "desktop", title: "回到桌面", description: "关闭苔灯全屏", shortcut: "q", open: () => { void quit(); } },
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
let touchStep = 0;
let touchMisses = 0;
let touchMaxOffset = 0;
let touchFeedback = "";
let lastPress = -Infinity;
let attempt = 0;
let touchLog = Promise.resolve();
let preferencesWrite = Promise.resolve();
let preferencesStatus = "";
let preferencesRevision = 0;

const calendarApp = createCalendarApp(renderer, {
  back: () => show("home"),
  today: currentCalendarDate,
  weekStart: () => preferences.weekStart,
});

function parts(format: Intl.DateTimeFormat, date: Date) {
  return Object.fromEntries(format.formatToParts(date).map(({ type, value }) => [type, value]));
}

function shortText(value: string, width: number): string {
  return value.split("\n").map((line) => {
    if (Bun.stringWidth(line) <= width) return line;
    let candidate = "";
    for (const character of line) {
      if (Bun.stringWidth(candidate + character + "…") > width) break;
      candidate += character;
    }
    return candidate + "…";
  }).join("\n");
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
  const measure = () => shortText(typeof value === "string" ? value : value(), width);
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
  if (code === 0) return "晴";
  if (code === 1) return "少云";
  if (code === 2) return "多云";
  if (code === 3) return "阴";
  if (code === 45 || code === 48) return "雾";
  if (code >= 95) return "雷雨";
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "雪";
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return "雨";
  return "";
}

const weatherAttribution = "https://open-meteo.com/en/licence";

function weather() {
  const state = status?.weather;
  return state
    ? [state.location, weatherCondition(state.code), number(state.temperatureC, "°C", 1)].filter(Boolean).join(" · ")
    : "天气暂不可用";
}

function networkName() {
  if (!status) return "--";
  const { connected, kind } = status.network;
  if (!connected) return "未连接";
  return kind === "wifi" ? "Wi-Fi" : kind === "ethernet" ? "有线" : "已连接";
}

function fresh() {
  return samplingAvailable && !!status && Date.now() - Date.parse(status.sampledAt) <= 10_000;
}

function stateLine() {
  if (fresh()) return "";
  return status ? "采集异常 · 保留上次读数" : polling ? "正在读取状态" : "状态数据不可用";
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
    ["[L 启动器]", () => show("launcher")],
    ["[R 刷新]", () => { void refresh(); }],
  ]);
}

function dateLine() {
  const date = parts(dateFormat, now);
  return `${date.month}月${date.day}日  ${date.weekday}`;
}

function currentCalendarDate(): CalendarDate {
  const { year, month, day } = parts(dateFormat, now);
  return { year: Number(year), month: Number(month), day: Number(day) };
}

function holidaySummary() {
  const next = holidayCountdown(currentCalendarDate());
  if (!next) return "暂无已公布假期";
  return next.days === 0 ? `${next.holiday.name}假期今日开始` : `距${next.holiday.name}假期 ${next.days} 天`;
}

function lunarLine() {
  const lunar = lunarDate(currentCalendarDate());
  return lunar ? `农历${lunar.label}` : "";
}

function clockParts() {
  return parts(preferences.clockFormat === "12h" ? clockFormat12h : clockFormat, now);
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

function drawClock(x: number, y: number, width: number) {
  const timeWidth = 17;
  const secondsWidth = 2;
  const totalWidth = timeWidth + (preferences.showSeconds ? 1 + secondsWidth : 0);
  const start = x + Math.floor((width - totalWidth) / 2);
  text(start, y, timeWidth, clock, colors.accent, 5);
  if (preferences.showSeconds) {
    text(start + timeWidth + 1, y + 4, secondsWidth, () => clockParts().second, colors.accent);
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
  text(3, 0, contentWidth - 6, `${year}年 ${month}月`, colors.accent, 1, "center", undefined, panel);
  text(firstColumn, 1, 21, mondayFirst ? "一 二 三 四 五 六 日" : "日 一 二 三 四 五 六", colors.muted, 1, "left", undefined, panel);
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
    button(0, contentHeight - 2, 10, 1, "[M 日历]", openMonth, panel);
    if (monthOffset !== 0) {
      button(contentWidth - 8, contentHeight - 2, 8, 1, "[0 本月]", () => moveMonth(0, true), panel);
    }
  }
  text(0, contentHeight - 1, contentWidth, holidaySummary(), colors.accent, 1, "center", undefined, panel);
}

const resources = [
  ["CPU", () => number(status?.cpu.percent, "%")],
  ["内存", () => number(status?.memory.percent, "%")],
  ["磁盘", () => number(status?.disk.percent, "%")],
  ["温度", () => number(status?.temperature.celsius, "°C", 1)],
] as const;

function drawOverview(width: number, height: number) {
  drawHeader(width, title);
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
      () => status?.weather?.stale ? "显示上次预报" : "",
      colors.muted, 1, "center",
    );
  }
  drawCalendar(clockWidth + 2, panelTop, calendarWidth, panelHeight);

  box(1, resourceTop + 1, width - 2, 3, colors.marker);
  const slotWidth = Math.floor((width - 2) / resources.length);
  for (const [index, [label, read]] of resources.entries()) {
    const x = 1 + index * slotWidth;
    text(x, resourceTop + 1, slotWidth, label, colors.muted, 1, "center");
    text(x, resourceTop + 2, slotWidth, read, colors.accent, 1, "center");
  }
  text(1, height - 3, width - 2, () => {
    const temperature = status?.temperature;
    if (temperature?.undervoltage) return "供电欠压";
    if (temperature?.throttled || temperature?.softLimit) return "温控生效";
    return "";
  }, colors.alert);
  overviewFooter(width, height);
}

function drawCompact(width: number, height: number) {
  drawHeader(width, title);
  if (height >= 4) button(1, 1, width - 2, 1, holidaySummary(), () => openCalendar());
  const lunar = lunarLine();
  const lines = [
    compactClock,
    () => lunar,
    ...(preferences.showWeather ? [weather, () => status?.weather?.stale ? "显示上次预报" : ""] : []),
    () => `IP ${status?.network.ipv4 ?? "--"} · ${networkName()}`,
    () => `↑ ${speed(status?.network.txBytesPerSecond)}  ↓ ${speed(status?.network.rxBytesPerSecond)}`,
    ...resources.map(([name, value]) => () => `${name} ${value()}`),
  ];
  for (const [index, line] of lines.slice(0, Math.max(0, height - 4)).entries()) {
    text(1, index + 2, width - 2, line, index === 0 ? colors.accent : colors.ink,
      1, "left", undefined, scene, line === weather ? weatherAttribution : undefined);
  }
  if (height >= 4 && width >= 36) overviewFooter(width, height);
}

const targetNames = ["左上", "右上", "右下", "左下", "中央"];
const logPath = process.env.MOSSLAMP_TOUCH_LOG;

function logPoint(event: "hit" | "miss", point: Point, target: Point) {
  if (!logPath) return;
  const record = JSON.stringify({
    ts: new Date().toISOString(),
    event,
    step: touchStep + 1,
    target: targetNames[touchStep],
    x: point.x,
    y: point.y,
    targetX: target.x,
    targetY: target.y,
    dx: point.x - target.x,
    dy: point.y - target.y,
    width: renderer.width,
    height: renderer.height,
    attempt,
  });
  touchLog = touchLog.then(() => appendFile(logPath, record + "\n")).catch(() => {
    touchFeedback = "无法写入测试日志";
    updateValues();
  });
}

function handleTouch(event: MouseEvent, bounds: Bounds) {
  if (event.button !== 0 || touchStep >= targetNames.length) return;
  event.stopPropagation();
  event.preventDefault();
  const pressed = performance.now();
  if (pressed - lastPress < 180) return;
  lastPress = pressed;
  const point = { x: event.x, y: event.y };
  const target = {
    x: bounds.x + Math.floor(bounds.width / 2),
    y: bounds.y + Math.floor(bounds.height / 2),
  };
  const hit = point.x >= bounds.x && point.x < bounds.x + bounds.width
    && point.y >= bounds.y && point.y < bounds.y + bounds.height;
  logPoint(hit ? "hit" : "miss", point, target);
  if (!hit) {
    touchMisses++;
    touchFeedback = `未命中 · 落点 (${point.x}, ${point.y})`;
    updateValues();
    return;
  }
  const dx = point.x - target.x;
  const dy = point.y - target.y;
  touchMaxOffset = Math.max(touchMaxOffset, Math.hypot(dx, dy));
  touchFeedback = `已记录 · 偏移 (${dx}, ${dy}) 格`;
  touchStep++;
  draw();
}

function drawTouch(width: number, height: number) {
  drawHeader(width, "触控落点测试");
  if (width < 22 || height < 10) {
    text(1, 2, width - 2, "请放大终端窗口");
  } else {
    const area = { x: 0, y: 3, width, height: height - 6 };
    const targetWidth = width >= 50 ? 9 : 7;
    const targetHeight = 3;
    const left = area.x + 1;
    const right = area.x + area.width - targetWidth - 1;
    const top = area.y;
    const bottom = area.y + area.height - targetHeight;
    const positions = [
      [left, top], [right, top], [right, bottom], [left, bottom],
      [Math.floor((width - targetWidth) / 2), Math.floor((height - targetHeight) / 2)],
    ];
    const position = positions[touchStep];
    const bounds = position && { x: position[0], y: position[1], width: targetWidth, height: targetHeight };
    const press = (event: MouseEvent) => { if (bounds) handleTouch(event, bounds); };
    box(area.x, area.y, area.width, area.height, colors.panel, { onMouseDown: press });
    text(1, 1, width - 2, bounds
      ? `${touchStep + 1} / 5 · 点按${targetNames[touchStep]}目标中心`
      : `5 / 5 · 最大偏移 ${touchMaxOffset.toFixed(1)} 格`, colors.accent);
    text(1, height - 3, width - 2, () => `未命中 ${touchMisses} 次${touchFeedback ? " · " + touchFeedback : ""}`, colors.muted);
    if (bounds) {
      const tile = box(bounds.x, bounds.y, bounds.width, bounds.height, colors.accent, { onMouseDown: press });
      text(0, 1, bounds.width, `[${touchStep + 1}]`, colors.onAccent, 1, "center", undefined, tile);
    }
  }
  if (height >= 4) drawFooter(width, height, [
    ["[B 返回主页]", () => show("home")],
    ["[R 重测]", resetTouch],
  ]);
}

function resetTouch() {
  attempt++;
  touchStep = 0;
  touchMisses = 0;
  touchMaxOffset = 0;
  touchFeedback = "";
  lastPress = -Infinity;
  draw();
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
  else if (view === "touch") drawTouch(width, height);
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
  if (next === view && next !== "touch") return;
  view = next;
  if (view === "touch") resetTouch();
  else {
    if (view === "system") systemDashboard.reset();
    if (view === "colors") colorTest.reset();
    if (view === "settings") settingsApp.reset();
    draw();
    if (view === "system") void refresh();
  }
}

function openCalendar(date?: CalendarDate) {
  calendarApp.reset(date);
  show("calendar");
}

function updatePreferences(patch: Partial<Preferences>) {
  const next = { ...preferences, ...patch };
  const themeChanged = next.theme !== preferences.theme;
  const weatherChanged = next.showWeather !== preferences.showWeather || next.weatherCity !== preferences.weatherCity;
  preferences = next;
  preferencesStatus = "正在保存";
  if (weatherChanged && status) status = { ...status, weather: null };
  if (themeChanged) {
    setTheme(next.theme);
    syncTheme();
    draw();
  } else settingsApp.update();
  if (weatherChanged) void refresh();

  const revision = ++preferencesRevision;
  const report = (message: string) => {
    if (closed || revision !== preferencesRevision) return;
    preferencesStatus = message;
    if (view === "settings") settingsApp.update();
  };
  preferencesWrite = savePreferences(next).then(() => report("已保存"), () => report("设置保存失败"));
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
  renderer.destroy();
  await Promise.all([renderer.closed, touchLog, preferencesWrite]);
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
  if (view === "system" && systemDashboard.handleKey(name, shift)) return;
  if (name === "l" && (view === "home" || view === "launcher")) show(view === "launcher" ? "home" : "launcher");
  else if (view === "touch" && (name === "escape" || name === "b")) show("home");
  else if (name === "r") {
    if (view === "touch") resetTouch();
    else void refresh();
  } else if (view === "home") {
    if (name === "m") openCalendar();
    else if (name === "left") moveMonth(-1);
    else if (name === "right") moveMonth(1);
    else if (name === "0") moveMonth(0, true);
  }
});

syncTheme();
tick();
void refresh();
