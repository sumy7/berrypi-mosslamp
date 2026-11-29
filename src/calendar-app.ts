import { BoxRenderable, ScrollBoxRenderable, TextRenderable, type CliRenderer, type MouseEvent } from "@opentui/core";
import { holidayCountdown, holidayMark, holidayPeriods, lunarDate, monthDays, shiftCalendarDate, weekday, yearProgress,
  type CalendarDate } from "./calendar.ts";
import { colors } from "./theme.ts";

type Actions = {
  back: () => void;
  today: () => CalendarDate;
  weekStart: () => "sunday" | "monday";
};

const weekdays = ["日", "一", "二", "三", "四", "五", "六"];
const tabs = ["1 月历", "2 节假日"];

function position(left: number, top: number, width: number, height: number) {
  return { position: "absolute" as const, left, top, width, height };
}

function clip(label: string, width: number): string {
  if (Bun.stringWidth(label) <= width) return label;
  let prefix = "";
  for (const character of label) {
    if (Bun.stringWidth(prefix + character + "…") > width) break;
    prefix += character;
  }
  return prefix + "…";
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
  return `${month}月${day}日`;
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
  const bodyTop = () => small() ? 2 : 3;
  const bodyBottom = () => small() ? height : height - 2;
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
      content: clip(label, w),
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
    controls(parent, 0, 0, w, `${year} 年 ${month} 月`, changeMonth);
    const weekdayY = controlHeight();
    const firstWeekday = actions.weekStart() === "monday" ? 1 : 0;
    const offset = (weekday({ year, month, day: 1 }) - firstWeekday + 7) % 7;
    const rowHeight = Math.min(3, Math.floor((rowsRoom - weekdayY - 1) / 6));
    const dayColumn = (column: number) => Math.floor(column * w / 7);
    for (let column = 0; column < 7; column++) {
      const x = dayColumn(column);
      const colWidth = dayColumn(column + 1) - x;
      text(parent, x, weekdayY, colWidth, weekdays[(column + firstWeekday) % 7], colors.muted, "center");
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
      const label = day.toString().padStart(2, " ") + (mark === "work" ? "班" : mark === "rest" ? "休" : "");
      const fill = focused ? colors.active : isToday ? colors.marker : colors.panel;
      const foreground = focused ? colors.onActive : mark === "work" ? colors.alert : mark === "rest" ? colors.accent : colors.ink;
      button(parent, x, y, colWidth, rowHeight, label, fill, foreground, () => select(date));
    }
    if (rowsRoom > weekdayY + 1 + rowHeight * 6) {
      text(parent, 1, rowsRoom - 1, w - 2, "休 放假    班 补班", colors.muted);
    }
  }

  function progressBar(parent: BoxRenderable, x: number, y: number, w: number, ratio: number) {
    box(parent, x, y, w, 1, colors.track);
    const filled = Math.round(w * ratio);
    if (filled > 0) box(parent, x, y, filled, 1, colors.active);
  }

  function drawSidebar(parent: BoxRenderable, x: number, w: number, h: number, today: CalendarDate) {
    const sidebar = box(parent, x, 0, w, h, colors.marker);
    const lunar = lunarDate(selected);
    const mark = holidayMark(selected);
    text(sidebar, 1, 1, w - 2, "选中日期", colors.accent);
    text(sidebar, 1, 3, w - 2, `${selected.year}年${shortDate(selected)} 周${weekdays[weekday(selected)]}`, colors.ink);
    text(sidebar, 1, 4, w - 2, lunar ? `农历 ${lunar.label}` : "农历暂无数据", colors.ink);
    if (lunar) text(sidebar, 1, 5, w - 2, lunar.yearLabel, colors.muted);
    if (lunar?.festival) text(sidebar, 1, 7, w - 2, lunar.festival, colors.accent);
    if (mark) {
      const kindLabel = mark.kind === "rest" ? "休 · 放假" : "班 · 补班";
      text(sidebar, 1, 8, w - 2, `${mark.name} ${kindLabel}`, mark.kind === "rest" ? colors.accent : colors.alert);
    }
    const progress = yearProgress(today);
    const todayBox = box(sidebar, 0, h - 6, w, 6, colors.panel, () => select(today));
    text(todayBox, 1, 1, w - 2, `今天 ${shortDate(today)}`, colors.accent);
    text(todayBox, 1, 3, w - 2, `年进度 ${progress.day}/${progress.days} · ${progress.percent}%`, colors.ink);
    progressBar(todayBox, 1, 4, w - 2, progress.day / progress.days);
  }

  function drawMonth() {
    const today = actions.today();
    const bandHeight = bodyBottom() - bodyTop();
    const body = box(page!, 1, bodyTop(), width - 2, bandHeight, colors.panel);
    if (width >= 63 && bandHeight >= 16) {
      const calendarWidth = Math.floor((width - 3) * 0.64);
      drawMonthGrid(body, calendarWidth, bandHeight, today);
      drawSidebar(body, calendarWidth + 1, width - calendarWidth - 3, bandHeight, today);
      return;
    }

    const detailsHeight = height >= 17 ? 2 : 1;
    const gridHeight = bandHeight - detailsHeight - 1;
    const w = width - 2;
    drawMonthGrid(body, w, gridHeight, today);
    const lunar = lunarDate(selected);
    const mark = holidayMark(selected);
    const markLabel = mark ? `${mark.kind === "rest" ? "休" : "班"}${mark.name}` : "";
    const detail = [shortDate(selected), lunar ? `农历${lunar.label}` : "农历暂无数据", markLabel || lunar?.festival]
      .filter(Boolean).join(" · ");
    const details = box(body, 0, gridHeight, w, detailsHeight, colors.marker);
    text(details, 1, 0, w - 2, detail, colors.ink);
    if (detailsHeight === 2 && lunar) text(details, 1, 1, w - 2, lunar.yearLabel, colors.muted);
    const progress = yearProgress(today);
    const label = `今天 年进度 ${progress.day}/${progress.days} ${progress.percent}%`;
    const progressRow = box(body, 0, bandHeight - 1, w, 1, colors.panel, () => select(today));
    const labelWidth = Bun.stringWidth(label);
    text(progressRow, 1, 0, Math.min(labelWidth, w - 2), label, colors.accent);
    const meterWidth = w - labelWidth - 3;
    if (meterWidth >= 4) progressBar(progressRow, labelWidth + 2, 0, meterWidth, progress.day / progress.days);
  }

  function drawHolidayList() {
    const top = bodyTop();
    controls(page!, 1, top, width - 2, `${holidayYear} 年`, (delta) => changeHolidayYear(holidayYear + delta));
    const next = holidayCountdown(actions.today());
    const summary = next
      ? next.days === 0 ? `${next.holiday.name}假期今天开始` : `距${next.holiday.name}假期还有 ${next.days} 天`
      : "暂无已公布的下一次假期";
    const summaryY = top + controlHeight();
    text(page!, 2, summaryY, width - 4, summary, colors.accent);
    const listY = summaryY + 1;
    const barWidth = width >= 52 ? 3 : 2;
    const listWidth = width - barWidth - 4;
    scroll = new ScrollBoxRenderable(renderer, {
      ...position(1, listY, width - 2, bodyBottom() - listY),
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
    page!.add(scroll);

    function row(label: string, fg: string) {
      scroll!.add(new TextRenderable(renderer, {
        width: "100%", height: 1, flexShrink: 0,
        content: clip(label, listWidth), fg, selectable: false, wrapMode: "none",
      }));
    }

    const periods = holidayPeriods(holidayYear);
    if (!periods) row("暂无该年的放假与补班安排", colors.muted);
    for (const holiday of periods ?? []) {
      const start = monthDay(holiday.start);
      const end = monthDay(holiday.end);
      row(`${holiday.name}  休 ${start === end ? start : `${start}–${end}`}`, colors.ink);
      if (holiday.workdays.length) row(`  班 ${holiday.workdays.map(monthDay).join("、")}`, colors.alert);
      row("", colors.muted);
    }
    scroll.scrollTo(holidayOffset);
  }

  function draw(remember = true) {
    clear(remember);
    if (!owner || width < 1 || height < 1) return;
    page = box(owner, 0, 0, width, height, colors.paper);
    const header = box(page, 0, 0, width, 1, colors.forest);
    text(header, 1, 0, width - 2, "日历", colors.chromeText);
    if (small() && width >= 21) {
      button(header, width - 14, 0, 14, 1, "[B 返回主页]", colors.button, colors.chromeText, actions.back);
    } else if (!small()) {
      button(page, 0, height - 2, width, 2, "[B 返回主页]", colors.forest, colors.chromeText, actions.back);
    }
    if (width < 30 || height < 12) {
      if (height > 2) text(page, 1, 1, width - 2, "请放大终端", colors.ink);
      renderer.requestRender();
      return;
    }
    for (const [index, label] of tabs.entries()) {
      const x = Math.floor(index * width / tabs.length);
      const end = Math.floor((index + 1) * width / tabs.length);
      const active = index === activeTab;
      button(page, x, 1, end - x, bodyTop() - 1, label,
        active ? colors.active : colors.marker, active ? colors.onActive : colors.ink, () => switchTab(index));
    }
    if (activeTab === 0) drawMonth();
    else drawHolidayList();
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
