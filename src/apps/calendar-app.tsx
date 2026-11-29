import type { ScrollBoxRenderable } from "@opentui/core";
import { useLayoutEffect, useRef, useState, type Ref } from "react";
import { holidayCountdown, holidayMark, holidayPeriods, monthDays, shiftCalendarDate, weekday, yearProgress,
  type CalendarDate } from "../calendar.ts";
import { useDesktop } from "../desktop/store.ts";
import { tr } from "../i18n/index.ts";
import { holidayLabel, lunarLabels } from "../i18n/calendar.ts";
import { isBackKey, useAppKeys, useTheme } from "../ui/hooks.ts";
import { Button, clipText, Label, position, press, ScrollList } from "../ui/primitives.tsx";
import { EnlargeTerminal, Window } from "../ui/window.tsx";

const weekdays = ["日", "一", "二", "三", "四", "五", "六"];
const englishWeekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const japaneseWeekdays = ["日", "月", "火", "水", "木", "金", "土"];
const englishMonths = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");

function isSameDate(a: CalendarDate, b: CalendarDate): boolean {
  return a.year === b.year && a.month === b.month && a.day === b.day;
}

function shortDate({ month, day }: CalendarDate): string {
  const date = `${month}月${day}日`;
  return tr(date, `${englishMonths[month - 1]} ${day}`, date, date);
}

function monthDay({ month, day }: CalendarDate): string {
  return `${month.toString().padStart(2, "0")}/${day.toString().padStart(2, "0")}`;
}

function Controls({ x, width, height, label, move }: {
  x: number; width: number; height: number; label: string; move: (delta: number) => void;
}) {
  const colors = useTheme();
  return (
    <>
      <Button x={x} y={0} width={5} height={height} fill={colors.button} fg={colors.chromeText} action={() => move(-1)}>‹</Button>
      <Label x={x + 5} width={width - 10} fg={colors.accent} align="center">{label}</Label>
      <Button x={x + width - 5} y={0} width={5} height={height} fill={colors.button} fg={colors.chromeText} action={() => move(1)}>›</Button>
    </>
  );
}

type MonthProps = {
  selected: CalendarDate;
  today: CalendarDate;
  select: (date: CalendarDate) => void;
  changeMonth: (delta: number) => void;
  controlHeight: number;
};

function MonthGrid({ width, height, selected, today, select, changeMonth, controlHeight }: MonthProps & { width: number; height: number }) {
  const colors = useTheme();
  const weekStart = useDesktop((state) => state.preferences.weekStart);
  const { year, month } = selected;
  const monthLabel = `${year} 年 ${month} 月`;
  const firstWeekday = weekStart === "monday" ? 1 : 0;
  const offset = (weekday({ year, month, day: 1 }) - firstWeekday + 7) % 7;
  const rowHeight = Math.min(3, Math.floor((height - controlHeight - 1) / 6));
  const dayColumn = (column: number) => Math.floor(column * width / 7);

  return (
    <>
      <Controls x={0} width={width} height={controlHeight} move={changeMonth}
        label={tr(monthLabel, `${englishMonths[month - 1]} ${year}`, monthLabel, `${year}年${month}月`)} />
      {Array.from({ length: 7 }, (_, column) => {
        const x = dayColumn(column);
        const index = (column + firstWeekday) % 7;
        return (
          <Label key={index} x={x} y={controlHeight} width={dayColumn(column + 1) - x} fg={colors.muted} align="center">
            {tr(weekdays[index], englishWeekdays[index], weekdays[index], japaneseWeekdays[index])}
          </Label>
        );
      })}
      {Array.from({ length: monthDays(year, month) }, (_, index) => {
        const day = index + 1;
        const date = { year, month, day };
        const slot = index + offset;
        const column = slot % 7;
        const x = dayColumn(column);
        const mark = holidayMark(date)?.kind;
        const focused = day === selected.day;
        const label = day.toString().padStart(2, " ") + (mark === "work" ? tr("班", "W", "班", "出") : mark === "rest" ? tr("休", "R", "休", "休") : "");
        const fill = focused ? colors.active : isSameDate(date, today) ? colors.marker : colors.panel;
        const fg = focused ? colors.onActive : mark === "work" ? colors.alert : mark === "rest" ? colors.accent : colors.ink;
        return (
          <Button key={day} x={x} y={controlHeight + 1 + Math.floor(slot / 7) * rowHeight}
            width={dayColumn(column + 1) - x} height={rowHeight} fill={fill} fg={fg} action={() => select(date)}>
            {label}
          </Button>
        );
      })}
      {height > controlHeight + 1 + rowHeight * 6 && (
        <Label x={1} y={height - 1} width={width - 2} fg={colors.muted}>
          {tr("休 放假    班 补班", "R Rest    W Makeup work", "休 放假    班 補班", "休 休日    出 振替出勤")}
        </Label>
      )}
    </>
  );
}

function ProgressBar({ x, y, width, ratio }: { x: number; y: number; width: number; ratio: number }) {
  const colors = useTheme();
  const filled = Math.round(width * ratio);
  return (
    <box {...position(x, y, width, 1)} backgroundColor={colors.track}>
      {filled > 0 && <box {...position(0, 0, filled, 1)} backgroundColor={colors.active} />}
    </box>
  );
}

function Sidebar({ x, width, height, today, selected, select }: Omit<MonthProps, "controlHeight" | "changeMonth"> & {
  x: number; width: number; height: number;
}) {
  const colors = useTheme();
  const lunar = lunarLabels(selected);
  const mark = holidayMark(selected);
  const weekdayIndex = weekday(selected);
  const date = shortDate(selected);
  const dateLabel = tr(
    `${selected.year}年${date} 周${weekdays[weekdayIndex]}`,
    `${englishWeekdays[weekdayIndex]}, ${date}, ${selected.year}`,
    `${selected.year}年${date} 週${weekdays[weekdayIndex]}`,
    `${selected.year}年${date}（${japaneseWeekdays[weekdayIndex]}）`,
  );
  const name = mark ? holidayLabel(mark.name) : "";
  const markLabel = mark?.kind === "rest"
    ? tr(`${name} 休 · 放假`, `Rest · ${name}`, `${name} 休 · 放假`, `休日 · ${name}`)
    : tr(`${name} 班 · 补班`, `Makeup · ${name}`, `${name} 班 · 補班`, `振替出勤 · ${name}`);
  const progress = yearProgress(today);
  const fraction = `${progress.day}/${progress.days} · ${progress.percent}%`;

  return (
    <box {...position(x, 0, width, height)} backgroundColor={colors.marker}>
      <Label x={1} y={1} width={width - 2} fg={colors.accent}>{tr("选中日期", "Selected date", "選取日期", "選択した日付")}</Label>
      <Label x={1} y={3} width={width - 2} fg={colors.ink}>{dateLabel}</Label>
      <Label x={1} y={4} width={width - 2} fg={colors.ink}>{lunar
        ? tr(`农历 ${lunar.label}`, `Lunar ${lunar.label}`, `農曆 ${lunar.label}`, `旧暦 ${lunar.label}`)
        : tr("农历暂无数据", "Lunar date unavailable", "暫無農曆資料", "旧暦データなし")}</Label>
      {lunar && <Label x={1} y={5} width={width - 2} fg={colors.muted}>{lunar.yearLabel}</Label>}
      {lunar?.festival && <Label x={1} y={7} width={width - 2} fg={colors.accent}>{lunar.festival}</Label>}
      {mark && <Label x={1} y={8} width={width - 2} fg={mark.kind === "rest" ? colors.accent : colors.alert}>{markLabel}</Label>}
      <box {...position(0, height - 6, width, 6)} backgroundColor={colors.panel} onMouseDown={press(() => select(today))}>
        <Label x={1} y={1} width={width - 2} fg={colors.accent}>
          {tr(`今天 ${shortDate(today)}`, `Today ${shortDate(today)}`, `今天 ${shortDate(today)}`, `今日 ${shortDate(today)}`)}
        </Label>
        <Label x={1} y={3} width={width - 2} fg={colors.ink}>
          {tr(`年进度 ${fraction}`, `Year ${fraction}`, `年度進度 ${fraction}`, `年の経過 ${fraction}`)}
        </Label>
        <ProgressBar x={1} y={4} width={width - 2} ratio={progress.day / progress.days} />
      </box>
    </box>
  );
}

function MonthView({ width, height, bodyHeight, ...month }: MonthProps & { width: number; height: number; bodyHeight: number }) {
  const colors = useTheme();
  const w = width - 2;
  if (width >= 63 && bodyHeight >= 16) {
    const calendarWidth = Math.floor((w - 1) * 0.64);
    return (
      <box {...position(1, 0, w, bodyHeight)} backgroundColor={colors.panel}>
        <MonthGrid {...month} width={calendarWidth} height={bodyHeight} />
        <Sidebar x={calendarWidth + 1} width={w - calendarWidth - 1} height={bodyHeight}
          today={month.today} selected={month.selected} select={month.select} />
      </box>
    );
  }

  const { selected, today, select } = month;
  const detailsHeight = height >= 17 ? 2 : 1;
  const small = height < 16;
  const gridHeight = bodyHeight - detailsHeight - Number(!small);
  const lunar = lunarLabels(selected);
  const mark = holidayMark(selected);
  const markLabel = mark
    ? mark.kind === "rest" ? tr(`休${mark.name}`, "Rest", `休${holidayLabel(mark.name)}`, "休日")
      : tr(`班${mark.name}`, "Makeup", `班${holidayLabel(mark.name)}`, "振替出勤")
    : "";
  const lunarLabel = lunar
    ? tr(`农历${lunar.label}`, `Lunar ${lunar.label}`, `農曆 ${lunar.label}`, `旧暦 ${lunar.label}`)
    : tr("农历暂无数据", "Lunar date unavailable", "暫無農曆資料", "旧暦データなし");
  const detail = [shortDate(selected), lunarLabel, markLabel || lunar?.festival].filter(Boolean).join(" · ");
  const progress = yearProgress(today);
  const fraction = `${progress.day}/${progress.days} ${progress.percent}%`;
  const label = tr(`今天 年进度 ${fraction}`, `Today · Year ${fraction}`, `今天 年度進度 ${fraction}`, `今日 · 年の経過 ${fraction}`);
  const labelWidth = Bun.stringWidth(label);
  const meterWidth = w - labelWidth - 3;

  return (
    <box {...position(1, 0, w, bodyHeight)} backgroundColor={colors.panel}>
      <MonthGrid {...month} width={w} height={gridHeight} />
      <box {...position(0, gridHeight, w, detailsHeight)} backgroundColor={colors.marker}>
        <Label x={1} width={w - 2} fg={colors.ink}>{detail}</Label>
        {detailsHeight === 2 && lunar && <Label x={1} y={1} width={w - 2} fg={colors.muted}>
          {[lunar.yearLabel, mark ? holidayLabel(mark.name) : null].filter(Boolean).join(" · ")}
        </Label>}
      </box>
      {!small && <box {...position(0, bodyHeight - 1, w, 1)} backgroundColor={colors.panel} onMouseDown={press(() => select(today))}>
        <Label x={1} width={Math.min(labelWidth, w - 2)} fg={colors.accent}>{label}</Label>
        {meterWidth >= 4 && <ProgressBar x={labelWidth + 2} y={0} width={meterWidth} ratio={progress.day / progress.days} />}
      </box>}
    </box>
  );
}

function HolidayList({ width, height, year, today, changeYear, controlHeight, scroll }: {
  width: number; height: number; year: number; today: CalendarDate; changeYear: (year: number) => void;
  controlHeight: number; scroll: Ref<ScrollBoxRenderable>;
}) {
  const colors = useTheme();
  const next = holidayCountdown(today);
  const name = next ? holidayLabel(next.holiday.name) : "";
  const summary = next
    ? next.days === 0
      ? tr(`${name}假期今天开始`, `Today · ${name}`, `${name}假期今天開始`, `今日から${name}の連休`)
      : tr(`距${name}假期还有 ${next.days} 天`, `${next.days}d to ${name}`, `距${name}假期還有 ${next.days} 天`, `${name}まであと${next.days}日`)
    : tr("暂无已公布的下一次假期", "No upcoming published holiday", "暫無已公布的下一次假期", "発表済みの次の連休はありません");
  const listY = controlHeight + 1;
  const barWidth = width >= 52 ? 3 : 2;
  const listWidth = width - barWidth - 4;
  const periods = holidayPeriods(year);
  const rows: { label: string; fg: string }[] = [];

  if (!periods) rows.push({
    label: tr("暂无该年的放假与补班安排", "No holiday schedule for this year", "暫無該年的放假與補班安排", "この年の休日・振替出勤の予定はありません"),
    fg: colors.muted,
  });
  for (const holiday of periods ?? []) {
    const start = monthDay(holiday.start);
    const end = monthDay(holiday.end);
    const range = start === end ? start : `${start}–${end}`;
    const label = holidayLabel(holiday.name);
    rows.push({ label: tr(`${label}  休 ${range}`, `${range} Rest · ${label}`, `${label}  休 ${range}`, `${range} 休日 · ${label}`), fg: colors.ink });
    if (holiday.workdays.length) {
      const dates = holiday.workdays.map(monthDay);
      rows.push({ label: tr(`  班 ${dates.join("、")}`, `  Makeup ${dates.join(", ")}`, `  班 ${dates.join("、")}`, `  振替出勤 ${dates.join("、")}`), fg: colors.alert });
    }
    rows.push({ label: "", fg: colors.muted });
  }

  return (
    <>
      <Controls x={1} width={width - 2} height={controlHeight} move={(delta) => changeYear(year + delta)}
        label={tr(`${year} 年`, `${year}`, `${year} 年`, `${year}年`)} />
      <Label x={2} y={controlHeight} width={width - 4} fg={colors.accent}>{summary}</Label>
      <ScrollList ref={scroll} {...position(1, listY, width - 2, height - listY)}
        backgroundColor={colors.panel} barWidth={barWidth} track={colors.track} thumb={colors.active} gutter={1}>
        {rows.map(({ label, fg }, index) => (
          <text key={index} width="100%" height={1} flexShrink={0} fg={fg} wrapMode="none" selectable={false}>
            {clipText(label, listWidth)}
          </text>
        ))}
      </ScrollList>
    </>
  );
}

export function CalendarApp({ width, height }: { width: number; height: number }) {
  const today = useDesktop((state) => state.today);
  const date = useDesktop((state) => state.calendarSelection);
  const show = useDesktop((state) => state.show);
  const [activeTab, setActiveTab] = useState(0);
  const [selected, select] = useState(date);
  const [holidayYear, setHolidayYear] = useState(date.year);
  const holidayOffset = useRef(0);
  const scroll = useRef<ScrollBoxRenderable>(null);
  const small = height < 16;
  const controlHeight = small ? 1 : 2;
  const fitsCalendar = width >= 30 && height >= 12;
  const back = () => show("home");

  useLayoutEffect(() => {
    scroll.current?.scrollTo(holidayOffset.current);
  }, [activeTab, holidayYear, fitsCalendar]);

  function changeMonth(delta: number) {
    const monthIndex = selected.month - 1 + delta;
    const year = selected.year + Math.floor(monthIndex / 12);
    const month = (monthIndex + 12) % 12 + 1;
    select({ year, month, day: Math.min(selected.day, monthDays(year, month)) });
  }

  function changeHolidayYear(year: number) {
    if (year === holidayYear) return;
    holidayOffset.current = 0;
    setHolidayYear(year);
  }

  function switchTab(tab: number) {
    if (tab === activeTab) return;
    if (scroll.current) holidayOffset.current = scroll.current.scrollTop;
    setActiveTab(tab);
  }

  useAppKeys(({ name }) => {
    if (isBackKey(name)) back();
    else if (name === "tab") switchTab(1 - activeTab);
    else if (name === "1" || name === "2") switchTab(Number(name) - 1);
    else if (activeTab === 0) {
      switch (name) {
        case "0": select(today); break;
        case "left": select(shiftCalendarDate(selected, -1)); break;
        case "right": select(shiftCalendarDate(selected, 1)); break;
        case "up": select(shiftCalendarDate(selected, -7)); break;
        case "down": select(shiftCalendarDate(selected, 7)); break;
        case "pageup": changeMonth(-1); break;
        case "pagedown": changeMonth(1); break;
        default: return false;
      }
    } else {
      switch (name) {
        case "0": changeHolidayYear(today.year); break;
        case "left": changeHolidayYear(holidayYear - 1); break;
        case "right": changeHolidayYear(holidayYear + 1); break;
        case "up": scroll.current?.scrollBy(-1); break;
        case "down": scroll.current?.scrollBy(1); break;
        case "pageup": scroll.current?.scrollBy(-1, "viewport"); break;
        case "pagedown": scroll.current?.scrollBy(1, "viewport"); break;
        default: return false;
      }
    }
    return true;
  });

  const showProgress = small && fitsCalendar && activeTab === 0;
  const progress = yearProgress(today);
  const fraction = `${progress.day}/${progress.days} ${progress.percent}%`;
  const menu = showProgress ? [{ label: tr("[0 今天]", "[0 Today]", "[0 今天]", "[0 今日]"), action: () => select(today) }] : [];
  const status = showProgress ? tr(`年进度 ${fraction}`, `Year ${fraction}`, `年度進度 ${fraction}`, `年の経過 ${fraction}`) : undefined;
  const tabs = fitsCalendar ? [
    { label: tr("1 月历", "1 Month", "1 月曆", "1 月間"), action: () => switchTab(0) },
    { label: tr("2 节假日", "2 Holidays", "2 節假日", "2 休日"), action: () => switchTab(1) },
  ] : [];

  return (
    <Window width={width} height={height} title={tr("日历", "Calendar", "日曆", "カレンダー")}
      status={status} activeTab={activeTab} back={back} menu={menu} tabs={tabs}>
      {({ height: bodyHeight }) => {
        if (!fitsCalendar) return <EnlargeTerminal width={width} />;
        if (activeTab === 0) {
          return <MonthView width={width} height={height} bodyHeight={bodyHeight} selected={selected} today={today}
            select={select} changeMonth={changeMonth} controlHeight={controlHeight} />;
        }
        return <HolidayList width={width} height={bodyHeight} year={holidayYear} today={today}
          changeYear={changeHolidayYear} controlHeight={controlHeight} scroll={scroll} />;
      }}
    </Window>
  );
}
