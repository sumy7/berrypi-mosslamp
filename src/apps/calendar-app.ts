import { BoxRenderable, ScrollBoxRenderable, TextRenderable, type CliRenderer, type MouseEvent } from "@opentui/core";
import { holidayCountdown, holidayMark, holidayPeriods, monthDays, shiftCalendarDate, weekday, yearProgress,
  type CalendarDate } from "../calendar.ts";
import { tr } from "../i18n/index.ts";
import { colors } from "../ui/theme.ts";
import { clipText, createWindow } from "../ui/window.ts";
import { holidayLabel, lunarLabels } from "../i18n/calendar.ts";

type Actions = {
  back: () => void;
  today: () => CalendarDate;
  weekStart: () => "sunday" | "monday";
};

const weekdays = ["日", "一", "二", "三", "四", "五", "六"];
const englishWeekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const japaneseWeekdays = ["日", "月", "火", "水", "木", "金", "土"];
const englishMonths = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");

function position(left: number, top: number, width: number, height: number) {
  return { position: "absolute" as const, left, top, width, height };
}

function onPress(action: () => void) {
  return (event: MouseEvent) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    action();
  };
}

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

export function createCalendarApp(renderer: CliRenderer, actions: Actions) {
  let owner: BoxRenderable | null = null;
  let page: BoxRenderable | null = null;
  let scroll: ScrollBoxRenderable | null = null;
  let width = 0;
  let height = 0;
  let activeTab = 0;
  let selected = actions.today();
  let holidayYear = selected.year;
  let holidayOffset = 0;

  const small = () => height < 16;
  const controlHeight = () => small() ? 1 : 2;

  function box(parent: BoxRenderable, x: number, y: number, w: number, h: number, fill: string,
    click?: () => void) {
    const node = new BoxRenderable(renderer, {
      ...position(x, y, w, h),
      backgroundColor: fill,
      ...(click ? { onMouseDown: onPress(click) } : {}),
    });
    parent.add(node);
    return node;
  }

  function text(parent: BoxRenderable, x: number, y: number, w: number, label: string, fg: string,
    align: "left" | "center" | "right" = "left") {
    if (w < 1 || !label) return;
    parent.add(new TextRenderable(renderer, {
      ...position(x, y, w, 1),
      content: clipText(label, w),
      fg,
      textAlign: align,
      wrapMode: "none",
      selectable: false,
    }));
  }

  function button(parent: BoxRenderable, x: number, y: number, w: number, h: number, label: string,
    fill: string, fg: string, click: () => void) {
    const node = box(parent, x, y, w, h, fill, click);
    text(node, 0, Math.floor((h - 1) / 2), w, label, fg, "center");
  }

  function controls(parent: BoxRenderable, x: number, y: number, w: number, label: string,
    move: (delta: number) => void) {
    const h = controlHeight();
    button(parent, x, y, 5, h, "‹", colors.button, colors.chromeText, () => move(-1));
    button(parent, x + w - 5, y, 5, h, "›", colors.button, colors.chromeText, () => move(1));
    text(parent, x + 5, y, w - 10, label, colors.accent, "center");
  }

  function clear(remember = true) {
    if (remember && scroll) holidayOffset = scroll.scrollTop;
    if (page) {
      page.parent?.remove(page);
      page.destroyRecursively();
    }
    page = null;
    scroll = null;
  }

  function select(date: CalendarDate) {
    selected = date;
    draw();
  }

  function changeMonth(delta: number) {
    const monthIndex = selected.month - 1 + delta;
    const year = selected.year + Math.floor(monthIndex / 12);
    const month = (monthIndex + 12) % 12 + 1;
    select({ year, month, day: Math.min(selected.day, monthDays(year, month)) });
  }

  function changeHolidayYear(year: number) {
    if (year === holidayYear) return;
    holidayYear = year;
    holidayOffset = 0;
    draw(false);
  }

  function switchTab(tab: number) {
    if (tab === activeTab) return;
    activeTab = tab;
    draw();
  }

  function drawMonthGrid(parent: BoxRenderable, w: number, rowsRoom: number, today: CalendarDate) {
    const { year, month } = selected;
    const monthLabel = `${year} 年 ${month} 月`;
    controls(parent, 0, 0, w, tr(monthLabel, `${englishMonths[month - 1]} ${year}`, monthLabel, `${year}年${month}月`), changeMonth);
    const weekdayY = controlHeight();
    const firstWeekday = actions.weekStart() === "monday" ? 1 : 0;
    const offset = (weekday({ year, month, day: 1 }) - firstWeekday + 7) % 7;
    const rowHeight = Math.min(3, Math.floor((rowsRoom - weekdayY - 1) / 6));
    const dayColumn = (column: number) => Math.floor(column * w / 7);
    for (let column = 0; column < 7; column++) {
      const x = dayColumn(column);
      const colWidth = dayColumn(column + 1) - x;
      const index = (column + firstWeekday) % 7;
      text(parent, x, weekdayY, colWidth, tr(weekdays[index], englishWeekdays[index], weekdays[index], japaneseWeekdays[index]), colors.muted, "center");
    }
    const dayCount = monthDays(year, month);
    for (let day = 1; day <= dayCount; day++) {
      const date = { year, month, day };
      const slot = day - 1 + offset;
      const column = slot % 7;
      const x = dayColumn(column);
      const y = weekdayY + 1 + Math.floor(slot / 7) * rowHeight;
      const colWidth = dayColumn(column + 1) - x;
      const mark = holidayMark(date)?.kind;
      const focused = day === selected.day;
      const isToday = isSameDate(date, today);
      const label = day.toString().padStart(2, " ") + (mark === "work" ? tr("班", "W", "班", "出") : mark === "rest" ? tr("休", "R", "休", "休") : "");
      const fill = focused ? colors.active : isToday ? colors.marker : colors.panel;
      const foreground = focused ? colors.onActive : mark === "work" ? colors.alert : mark === "rest" ? colors.accent : colors.ink;
      button(parent, x, y, colWidth, rowHeight, label, fill, foreground, () => select(date));
    }
    if (rowsRoom > weekdayY + 1 + rowHeight * 6) {
      text(parent, 1, rowsRoom - 1, w - 2, tr("休 放假    班 补班", "R Rest    W Makeup work", "休 放假    班 補班", "休 休日    出 振替出勤"), colors.muted);
    }
  }

  function progressBar(parent: BoxRenderable, x: number, y: number, w: number, ratio: number) {
    box(parent, x, y, w, 1, colors.track);
    const filled = Math.round(w * ratio);
    if (filled > 0) box(parent, x, y, filled, 1, colors.active);
  }

  function drawSidebar(parent: BoxRenderable, x: number, w: number, h: number, today: CalendarDate) {
    const sidebar = box(parent, x, 0, w, h, colors.marker);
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
    text(sidebar, 1, 1, w - 2, tr("选中日期", "Selected date", "選取日期", "選択した日付"), colors.accent);
    text(sidebar, 1, 3, w - 2, dateLabel, colors.ink);
    const lunarLabel = lunar
      ? tr(`农历 ${lunar.label}`, `Lunar ${lunar.label}`, `農曆 ${lunar.label}`, `旧暦 ${lunar.label}`)
      : tr("农历暂无数据", "Lunar date unavailable", "暫無農曆資料", "旧暦データなし");
    text(sidebar, 1, 4, w - 2, lunarLabel, colors.ink);
    if (lunar) text(sidebar, 1, 5, w - 2, lunar.yearLabel, colors.muted);
    if (lunar?.festival) text(sidebar, 1, 7, w - 2, lunar.festival, colors.accent);
    if (mark) {
      const name = holidayLabel(mark.name);
      const label = mark.kind === "rest"
        ? tr(`${name} 休 · 放假`, `Rest · ${name}`, `${name} 休 · 放假`, `休日 · ${name}`)
        : tr(`${name} 班 · 补班`, `Makeup · ${name}`, `${name} 班 · 補班`, `振替出勤 · ${name}`);
      text(sidebar, 1, 8, w - 2, label, mark.kind === "rest" ? colors.accent : colors.alert);
    }
    const progress = yearProgress(today);
    const todayBox = box(sidebar, 0, h - 6, w, 6, colors.panel, () => select(today));
    text(todayBox, 1, 1, w - 2, tr(`今天 ${shortDate(today)}`, `Today ${shortDate(today)}`, `今天 ${shortDate(today)}`, `今日 ${shortDate(today)}`), colors.accent);
    const fraction = `${progress.day}/${progress.days} · ${progress.percent}%`;
    text(todayBox, 1, 3, w - 2, tr(`年进度 ${fraction}`, `Year ${fraction}`, `年度進度 ${fraction}`, `年の経過 ${fraction}`), colors.ink);
    progressBar(todayBox, 1, 4, w - 2, progress.day / progress.days);
  }

  function drawMonth(parent: BoxRenderable, bodyWidth: number, bandHeight: number) {
    const today = actions.today();
    const w = bodyWidth - 2;
    const body = box(parent, 1, 0, w, bandHeight, colors.panel);
    if (width >= 63 && bandHeight >= 16) {
      const calendarWidth = Math.floor((w - 1) * 0.64);
      drawMonthGrid(body, calendarWidth, bandHeight, today);
      drawSidebar(body, calendarWidth + 1, w - calendarWidth - 1, bandHeight, today);
      return;
    }

    const detailsHeight = height >= 17 ? 2 : 1;
    const gridHeight = bandHeight - detailsHeight - (small() ? 0 : 1);
    drawMonthGrid(body, w, gridHeight, today);
    const lunar = lunarLabels(selected);
    const mark = holidayMark(selected);
    const markLabel = mark ? (mark.kind === "rest" ? tr(`休${mark.name}`, "Rest", `休${holidayLabel(mark.name)}`, "休日") : tr(`班${mark.name}`, "Makeup", `班${holidayLabel(mark.name)}`, "振替出勤")) : "";
    const lunarLabel = lunar
      ? tr(`农历${lunar.label}`, `Lunar ${lunar.label}`, `農曆 ${lunar.label}`, `旧暦 ${lunar.label}`)
      : tr("农历暂无数据", "Lunar date unavailable", "暫無農曆資料", "旧暦データなし");
    const detail = [shortDate(selected), lunarLabel, markLabel || lunar?.festival].filter(Boolean).join(" · ");
    const details = box(body, 0, gridHeight, w, detailsHeight, colors.marker);
    text(details, 1, 0, w - 2, detail, colors.ink);
    if (detailsHeight === 2 && lunar) {
      const info = [lunar.yearLabel, mark ? holidayLabel(mark.name) : null].filter(Boolean).join(" · ");
      text(details, 1, 1, w - 2, info, colors.muted);
    }
    if (small()) return;
    const progress = yearProgress(today);
    const fraction = `${progress.day}/${progress.days} ${progress.percent}%`;
    const label = tr(`今天 年进度 ${fraction}`, `Today · Year ${fraction}`, `今天 年度進度 ${fraction}`, `今日 · 年の経過 ${fraction}`);
    const progressRow = box(body, 0, bandHeight - 1, w, 1, colors.panel, () => select(today));
    const labelWidth = Bun.stringWidth(label);
    text(progressRow, 1, 0, Math.min(labelWidth, w - 2), label, colors.accent);
    const meterWidth = w - labelWidth - 3;
    if (meterWidth >= 4) progressBar(progressRow, labelWidth + 2, 0, meterWidth, progress.day / progress.days);
  }

  function drawHolidayList(parent: BoxRenderable, bodyWidth: number, bodyHeight: number) {
    controls(parent, 1, 0, bodyWidth - 2, tr(`${holidayYear} 年`, `${holidayYear}`, `${holidayYear} 年`, `${holidayYear}年`), (delta) => changeHolidayYear(holidayYear + delta));
    const next = holidayCountdown(actions.today());
    const name = next ? holidayLabel(next.holiday.name) : "";
    const summary = next
      ? next.days === 0
        ? tr(`${name}假期今天开始`, `Today · ${name}`, `${name}假期今天開始`, `今日から${name}の連休`)
        : tr(`距${name}假期还有 ${next.days} 天`, `${next.days}d to ${name}`, `距${name}假期還有 ${next.days} 天`, `${name}まであと${next.days}日`)
      : tr("暂无已公布的下一次假期", "No upcoming published holiday", "暫無已公布的下一次假期", "発表済みの次の連休はありません");
    const summaryY = controlHeight();
    text(parent, 2, summaryY, bodyWidth - 4, summary, colors.accent);
    const listY = summaryY + 1;
    const barWidth = width >= 52 ? 3 : 2;
    const listWidth = bodyWidth - barWidth - 4;
    scroll = new ScrollBoxRenderable(renderer, {
      ...position(1, listY, bodyWidth - 2, bodyHeight - listY),
      scrollY: true,
      scrollX: false,
      focusable: false,
      contentOptions: { flexDirection: "column" },
      viewportOptions: { paddingLeft: 1, paddingRight: 1 },
      backgroundColor: colors.panel,
      verticalScrollbarOptions: {
        width: barWidth,
        showArrows: false,
        trackOptions: { backgroundColor: colors.track, foregroundColor: colors.active },
      },
    });
    parent.add(scroll);

    function row(label: string, fg: string) {
      scroll!.add(new TextRenderable(renderer, {
        width: "100%", height: 1, flexShrink: 0,
        content: clipText(label, listWidth), fg, selectable: false, wrapMode: "none",
      }));
    }

    const periods = holidayPeriods(holidayYear);
    if (!periods) row(tr("暂无该年的放假与补班安排", "No holiday schedule for this year", "暫無該年的放假與補班安排", "この年の休日・振替出勤の予定はありません"), colors.muted);
    for (const holiday of periods ?? []) {
      const start = monthDay(holiday.start);
      const end = monthDay(holiday.end);
      const range = start === end ? start : `${start}–${end}`;
      const label = holidayLabel(holiday.name);
      row(tr(`${label}  休 ${range}`, `${range} Rest · ${label}`, `${label}  休 ${range}`, `${range} 休日 · ${label}`), colors.ink);
      if (holiday.workdays.length) {
        const dates = holiday.workdays.map(monthDay);
        row(tr(`  班 ${dates.join("、")}`, `  Makeup ${dates.join(", ")}`, `  班 ${dates.join("、")}`, `  振替出勤 ${dates.join("、")}`), colors.alert);
      }
      row("", colors.muted);
    }
    scroll.scrollTo(holidayOffset);
  }

  function draw(remember = true) {
    clear(remember);
    if (!owner || width < 1 || height < 1) return;
    const fitsCalendar = width >= 30 && height >= 12;
    const menu: { label: string; action: () => void }[] = [];
    let status: string | undefined;
    if (small() && fitsCalendar && activeTab === 0) {
      const today = actions.today();
      const progress = yearProgress(today);
      const fraction = `${progress.day}/${progress.days} ${progress.percent}%`;
      status = tr(`年进度 ${fraction}`, `Year ${fraction}`, `年度進度 ${fraction}`, `年の経過 ${fraction}`);
      menu.push({ label: tr("[0 今天]", "[0 Today]", "[0 今天]", "[0 今日]"), action: () => select(today) });
    }
    const window = createWindow(renderer, owner, width, height, {
      title: tr("日历", "Calendar", "日曆", "カレンダー"), status, activeTab, back: actions.back, menu,
      tabs: fitsCalendar ? [
        { label: tr("1 月历", "1 Month", "1 月曆", "1 月間"), action: () => switchTab(0) },
        { label: tr("2 节假日", "2 Holidays", "2 節假日", "2 休日"), action: () => switchTab(1) },
      ] : undefined,
    });
    page = window.root;
    if (!fitsCalendar) {
      if (window.bodyHeight > 0) text(window.body, 1, 0, width - 2, tr("请放大终端", "Enlarge the terminal", "請放大終端機", "端末を拡大してください"), colors.ink);
    } else if (activeTab === 0) drawMonth(window.body, window.bodyWidth, window.bodyHeight);
    else drawHolidayList(window.body, window.bodyWidth, window.bodyHeight);
    renderer.requestRender();
  }

  function mount(parent: BoxRenderable, columns: number, rows: number) {
    owner = parent;
    width = columns;
    height = rows;
    draw();
  }

  function unmount() {
    clear();
    owner = null;
  }

  function reset(date = actions.today()) {
    activeTab = 0;
    selected = date;
    holidayYear = date.year;
    holidayOffset = 0;
    if (page) draw(false);
  }

  function handleKey(name: string): boolean {
    if (name === "escape" || name === "b") actions.back();
    else if (name === "tab") switchTab(1 - activeTab);
    else if (name === "1" || name === "2") switchTab(Number(name) - 1);
    else if (activeTab === 0) {
      switch (name) {
        case "0": select(actions.today()); break;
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
        case "0": changeHolidayYear(actions.today().year); break;
        case "left": changeHolidayYear(holidayYear - 1); break;
        case "right": changeHolidayYear(holidayYear + 1); break;
        case "up": scroll?.scrollBy(-1); break;
        case "down": scroll?.scrollBy(1); break;
        case "pageup": scroll?.scrollBy(-1, "viewport"); break;
        case "pagedown": scroll?.scrollBy(1, "viewport"); break;
        default: return false;
      }
    }
    return true;
  }

  return { mount, unmount, reset, handleKey };
}
