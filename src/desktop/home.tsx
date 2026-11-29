import { memo } from "react";
import { holidayCountdown, monthDays, type CalendarDate } from "../calendar.ts";
import { holidayLabel, lunarLabels } from "../i18n/calendar.ts";
import { getLocale, tr } from "../i18n/index.ts";
import { weatherLocationLabel } from "../i18n/weather.ts";
import type { Status } from "../system/status.ts";
import { useAppKeys, useTheme } from "../ui/hooks.ts";
import { Button, Label, position, press } from "../ui/primitives.tsx";
import { clockFace, clockParts, dateLines, secondsFace } from "./clock.ts";
import { useDesktop } from "./store.ts";

const englishMonth = new Intl.DateTimeFormat("en", { timeZone: "UTC", month: "short", year: "numeric" });
const weatherAttribution = "https://open-meteo.com/en/licence";

function number(value: number | null | undefined, suffix = "", decimals = 0) {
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

function networkName(status: Status | null) {
  if (!status) return "--";
  const { connected, kind } = status.network;
  if (!connected) return tr("未连接", "Offline", "未連線", "未接続");
  if (kind === "wifi") return "Wi-Fi";
  return kind === "ethernet" ? tr("有线", "Ethernet", "有線", "有線") : tr("已连接", "Connected", "已連線", "接続済み");
}

function statusLine(status: Status | null, now: Date, samplingAvailable: boolean, polling: boolean) {
  if (samplingAvailable && status && now.getTime() - Date.parse(status.sampledAt) <= 10_000) return "";
  if (status) return tr("采集异常 · 保留上次读数", "Last readings shown", "資料擷取失敗 · 保留上次讀數", "取得エラー · 前回の値を表示");
  return polling
    ? tr("正在读取状态", "Reading status", "正在讀取狀態", "状態を取得中")
    : tr("状态数据不可用", "Status unavailable", "狀態資料無法取得", "状態を取得できません");
}

function holidaySummary(today: CalendarDate) {
  const next = holidayCountdown(today);
  if (!next) return tr("暂无已公布假期", "No announced holiday", "暫無已公布的假期", "発表済みの連休はありません");
  const name = holidayLabel(next.holiday.name);
  if (next.days === 0) return tr(`${name}假期今日开始`, `${name} today`, `${name}假期今天開始`, `今日から${name}の連休`);
  return tr(`距${name}假期 ${next.days} 天`, `${next.days}d to ${name}`, `距${name}假期還有 ${next.days} 天`, `${name}まであと${next.days}日`);
}

const MiniCalendar = memo(function MiniCalendar({ x, y, width, height, summary }: { x: number; y: number; width: number; height: number; summary: string }) {
  const colors = useTheme();
  const today = useDesktop((state) => state.today);
  const monthOffset = useDesktop((state) => state.monthOffset);
  const mondayFirst = useDesktop((state) => state.preferences.weekStart === "monday");
  const openCalendar = useDesktop((state) => state.openCalendar);
  const moveMonth = useDesktop((state) => state.moveMonth);
  const monthStart = new Date(Date.UTC(today.year, today.month - 1 + monthOffset, 1));
  const year = monthStart.getUTCFullYear();
  const month = monthStart.getUTCMonth() + 1;
  const firstWeekday = (monthStart.getUTCDay() + (mondayFirst ? 6 : 0)) % 7;
  const days = monthDays(year, month);
  const contentWidth = width - 2;
  const contentHeight = height - 2;
  const firstColumn = Math.floor((contentWidth - 21) / 2);
  const weekStep = height >= 17 ? 2 : 1;
  const openMonth = () => openCalendar(monthOffset === 0 ? today : { year, month, day: 1 });
  const weekHeader = mondayFirst
    ? tr("一 二 三 四 五 六 日", "Mo Tu We Th Fr Sa Su", "一 二 三 四 五 六 日", "月 火 水 木 金 土 日")
    : tr("日 一 二 三 四 五 六", "Su Mo Tu We Th Fr Sa", "日 一 二 三 四 五 六", "日 月 火 水 木 金 土");
  const lastDateRow = 2 + Math.floor((firstWeekday + days - 1) / 7) * weekStep + weekStep - 1;

  return (
    <box {...position(x, y, width, height)} backgroundColor={colors.panel} border borderColor={colors.line} onMouseDown={press(openMonth)}>
      <box {...position(0, 0, contentWidth, contentHeight)} backgroundColor={colors.panel}>
        <Button x={0} y={0} width={3} height={1} fill={colors.button} fg={colors.chromeText} action={() => moveMonth(-1)}>‹</Button>
        <Button x={contentWidth - 3} y={0} width={3} height={1} fill={colors.button} fg={colors.chromeText} action={() => moveMonth(1)}>›</Button>
        <Label x={3} width={contentWidth - 6} fg={colors.accent} align="center">
          {tr(`${year}年 ${month}月`, englishMonth.format(monthStart), `${year}年 ${month}月`, `${year}年${month}月`)}
        </Label>
        <Label x={firstColumn} y={1} width={21} fg={colors.muted}>{weekHeader}</Label>
        {Array.from({ length: days }, (_, index) => {
          const day = index + 1;
          const slot = firstWeekday + index;
          const isToday = monthOffset === 0 && day === today.day;
          return (
            <box key={day} {...position(firstColumn + slot % 7 * 3, 2 + Math.floor(slot / 7) * weekStep, 3, weekStep)}
              backgroundColor={colors.panel} onMouseDown={press(() => openCalendar({ year, month, day }))}>
              <Label width={2} fg={isToday ? colors.onAccent : colors.ink} bg={isToday ? colors.accent : undefined}>
                {String(day).padStart(2, " ")}
              </Label>
            </box>
          );
        })}
        {lastDateRow < contentHeight - 2 && <>
          <Button x={0} y={contentHeight - 2} width={getLocale() === "en" ? 12 : 10} height={1} fill={colors.button} fg={colors.chromeText} action={openMonth}>
            {tr("[M 日历]", "[M Calendar]", "[M 日曆]", "[M 暦]")}
          </Button>
          {monthOffset !== 0 && <Button x={contentWidth - 8} y={contentHeight - 2} width={8} height={1} fill={colors.button} fg={colors.chromeText} action={() => moveMonth("reset")}>
            {tr("[0 本月]", "[0 Today]", "[0 本月]", "[0 今月]")}
          </Button>}
        </>}
        <Label y={contentHeight - 1} width={contentWidth} fg={colors.accent} align="center">{summary}</Label>
      </box>
    </box>
  );
});

function Footer({ width, height }: { width: number; height: number }) {
  const colors = useTheme();
  const show = useDesktop((state) => state.show);
  const refresh = useDesktop((state) => state.refresh);
  const segment = Math.floor(width / 2);
  return (
    <box {...position(0, height - 2, width, 2)} backgroundColor={colors.forest}>
      <Button x={1} y={0} width={segment - 2} height={2} fill={colors.button} fg={colors.chromeText} action={() => show("launcher")}>
        {tr("[L 启动器]", "[L Launcher]", "[L 啟動器]", "[L ランチャー]")}
      </Button>
      <Button x={segment + 1} y={0} width={width - segment - 2} height={2} fill={colors.button} fg={colors.chromeText} action={() => { void refresh(); }}>
        {tr("[R 刷新]", "[R Refresh]", "[R 重新整理]", "[R 更新]")}
      </Button>
    </box>
  );
}

function alerts(status: Status | null) {
  if (status?.temperature.undervoltage) return tr("供电欠压", "Undervoltage", "供電欠壓", "電源電圧低下");
  if (status?.temperature.throttled || status?.temperature.softLimit) return tr("温控生效", "Thermal throttling", "溫度限制生效中", "温度制限が作動中");
  return "";
}

export function Home({ width, height }: { width: number; height: number }) {
  const colors = useTheme();
  const show = useDesktop((state) => state.show);
  const openCalendar = useDesktop((state) => state.openCalendar);
  const moveMonth = useDesktop((state) => state.moveMonth);
  const now = useDesktop((state) => state.now);
  const today = useDesktop((state) => state.today);
  const preferences = useDesktop((state) => state.preferences);
  const status = useDesktop((state) => state.status);
  const polling = useDesktop((state) => state.polling);
  const samplingAvailable = useDesktop((state) => state.samplingAvailable);

  useAppKeys(({ name }) => {
    if (name === "l") show("launcher");
    else if (name === "m") openCalendar();
    else if (name === "left") moveMonth(-1);
    else if (name === "right") moveMonth(1);
    else if (name === "0") moveMonth("reset");
    else return false;
    return true;
  });

  const overview = width >= 52 && height >= 20;
  const rightWidth = Math.min(22, Math.floor(width / 2));
  const { hour, minute, second, dayPeriod } = clockParts(now, getLocale(), preferences.clockFormat);
  const time = preferences.showSeconds ? `${hour}:${minute}:${second}` : `${hour}:${minute}`;
  const date = dateLines(now);
  const dateLabel = tr(`${date.month}月${date.day}日  ${date.weekday}`, date.english, `${date.month}月${date.day}日  ${date.traditionalWeekday}`, date.japanese);
  const lunar = lunarLabels(today);
  const lunarLabel = lunar ? tr(`农历${lunar.label}`, `Lunar: ${lunar.label}`, `農曆 ${lunar.label}`, `旧暦 ${lunar.label}`) : "";
  const summary = holidaySummary(today);
  const forecast = status?.weather;
  const weather = forecast
    ? [weatherLocationLabel(forecast.location), weatherCondition(forecast.code), number(forecast.temperatureC, "°C", 1)].filter(Boolean).join(" · ")
    : tr("天气暂不可用", "Weather unavailable", "天氣暫時無法取得", "天気を取得できません");
  const cached = forecast?.stale ? tr("显示上次预报", "Cached forecast", "顯示上次預報", "前回の予報を表示") : "";
  const ip = `IP ${status?.network.ipv4 ?? "--"} · ${networkName(status)}`;
  const rates = `↑ ${speed(status?.network.txBytesPerSecond)}  ↓ ${speed(status?.network.rxBytesPerSecond)}`;
  const resources = [
    ["CPU", number(status?.cpu.percent, "%")],
    [tr("内存", "RAM", "記憶體", "メモリ"), number(status?.memory.percent, "%")],
    [tr("磁盘", "Disk", "磁碟", "ディスク"), number(status?.disk.percent, "%")],
    [tr("温度", "Temp", "溫度", "温度"), number(status?.temperature.celsius, "°C", 1)],
  ];
  const weatherLink = forecast ? weatherAttribution : undefined;

  const panelTop = 3;
  const resourceTop = height - 6;
  const panelHeight = resourceTop - panelTop;
  const calendarWidth = Math.max(23, Math.floor((width - 3) * 0.44));
  const clockWidth = width - calendarWidth - 3;
  const clockY = panelTop + Math.max(2, Math.floor((panelHeight - 8) / 2));
  const clockStart = 2 + Math.floor((clockWidth - 2 - (preferences.showSeconds ? 25 : 17)) / 2);
  const slotWidth = Math.floor((width - 2) / resources.length);

  return (
    <>
      <box {...position(0, 0, width, 1)} backgroundColor={colors.forest}>
        <Label x={1} width={width - rightWidth - 1} fg={colors.chromeText}>
          {tr("苔灯 · Mosslamp", "Mosslamp", "苔燈 · Mosslamp", "Mosslamp")}
        </Label>
        <Label x={width - rightWidth} width={rightWidth - 1} fg={colors.chromeText} align="right">
          {statusLine(status, now, samplingAvailable, polling)}
        </Label>
      </box>
      {overview ? <>
        <Label x={1} y={1} width={width - 27} fg={colors.accent}>{ip}</Label>
        <Label x={width - 25} y={1} width={24} fg={colors.muted} align="right">{rates}</Label>
        <box {...position(1, panelTop, clockWidth, panelHeight)} backgroundColor={colors.panel} border borderColor={colors.line} />
        <Label x={2} y={panelTop + 1} width={clockWidth - 2} fg={colors.muted} align="center">{dateLabel}</Label>
        <Label x={clockStart} y={clockY} width={17} height={5} fg={colors.accent}>{clockFace(hour, minute)}</Label>
        {preferences.showSeconds && <Label x={clockStart + 18} y={clockY + 2} width={7} height={3} fg={colors.accent}>{secondsFace(second)}</Label>}
        <Label x={2} y={clockY + 5} width={clockWidth - 2} fg={colors.muted} align="center">
          {[dayPeriod, lunarLabel].filter(Boolean).join(" · ")}
        </Label>
        {preferences.showWeather && <>
          <Label x={2} y={panelTop + panelHeight - 3} width={clockWidth - 2} fg={colors.ink} align="center" href={weatherLink}>{weather}</Label>
          <Label x={2} y={panelTop + panelHeight - 2} width={clockWidth - 2} fg={colors.muted} align="center">{cached}</Label>
        </>}
        <MiniCalendar x={clockWidth + 2} y={panelTop} width={calendarWidth} height={panelHeight} summary={summary} />
        <box {...position(1, resourceTop + 1, width - 2, 3)} backgroundColor={colors.marker}>
          {resources.map(([label, value], index) => (
            <box key={index} {...position(index * slotWidth, 0, slotWidth, 2)}>
              <Label width={slotWidth} fg={colors.muted} align="center">{label}</Label>
              <Label y={1} width={slotWidth} fg={colors.accent} align="center">{value}</Label>
            </box>
          ))}
        </box>
        <Label x={1} y={height - 3} width={width - 2} fg={colors.alert}>{alerts(status)}</Label>
      </> : <>
        {height >= 4 && <Button x={1} y={1} width={width - 2} height={1} fill={colors.button} fg={colors.chromeText} action={() => openCalendar()}>
          {summary}
        </Button>}
        {[
          { label: [dayPeriod, time, dateLabel].filter(Boolean).join("  ") },
          { label: lunarLabel },
          ...(preferences.showWeather ? [{ label: weather, href: weatherLink }, { label: cached }] : []),
          { label: ip }, { label: rates },
          ...resources.map(([label, value]) => ({ label: `${label} ${value}` })),
        ].slice(0, Math.max(0, height - 4)).map(({ label, href }, index) => (
          <Label key={index} x={1} y={index + 2} width={width - 2} fg={index === 0 ? colors.accent : colors.ink} href={href}>{label}</Label>
        ))}
      </>}
      {height >= 4 && width >= 36 && <Footer width={width} height={height} />}
    </>
  );
}
