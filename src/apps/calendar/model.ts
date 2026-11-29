export type CalendarDate = { year: number; month: number; day: number };

export type Holiday = {
  name: string;
  start: CalendarDate;
  end: CalendarDate;
  workdays: readonly CalendarDate[];
};

const dayMilliseconds = 24 * 60 * 60 * 1000;

function civilTime({ year, month, day }: CalendarDate): number {
  // UTC represents a civil day without daylight-saving changes or local-zone offsets.
  return new Date(0).setUTCFullYear(year, month - 1, day);
}

export function shiftCalendarDate(date: CalendarDate, delta: number): CalendarDate {
  const shifted = new Date(civilTime(date) + delta * dayMilliseconds);
  return { year: shifted.getUTCFullYear(), month: shifted.getUTCMonth() + 1, day: shifted.getUTCDate() };
}

export function weekday(date: CalendarDate): number {
  return new Date(civilTime(date)).getUTCDay();
}

export function monthDays(year: number, month: number): number {
  return new Date(civilTime({ year, month: month + 1, day: 0 })).getUTCDate();
}

export function yearProgress(date: CalendarDate): { day: number; days: number; percent: number } {
  const start = civilTime({ year: date.year, month: 1, day: 1 });
  const nextStart = civilTime({ year: date.year + 1, month: 1, day: 1 });
  const day = (civilTime(date) - start) / dayMilliseconds + 1;
  const days = (nextStart - start) / dayMilliseconds;
  return { day, days, percent: Math.floor(day * 100 / days) };
}

function parseDate(value: string): CalendarDate {
  const [year, month, day] = value.split("-").map(Number);
  return { year, month, day };
}

// Each row gives the inclusive holiday range followed by any makeup workdays.
const holidays: readonly Holiday[] = ([
  // 国办发明电〔2025〕7号 https://www.gov.cn/zhengce/zhengceku/202511/content_7047091.htm
  ["元旦", "2026-01-01", "2026-01-03", "2026-01-04"],
  ["春节", "2026-02-15", "2026-02-23", "2026-02-14", "2026-02-28"],
  ["清明节", "2026-04-04", "2026-04-06"],
  ["劳动节", "2026-05-01", "2026-05-05", "2026-05-09"],
  ["端午节", "2026-06-19", "2026-06-21"],
  ["中秋节", "2026-09-25", "2026-09-27"],
  ["国庆节", "2026-10-01", "2026-10-07", "2026-09-20", "2026-10-10"],
  // 国办发明电〔2026〕10号 https://www.gov.cn/zhengce/content/202611/content_7085101.htm
  ["元旦", "2027-01-01", "2027-01-03"],
  ["春节", "2027-02-05", "2027-02-13", "2027-01-31", "2027-02-14"],
  ["清明节", "2027-04-03", "2027-04-05"],
  ["劳动节", "2027-05-01", "2027-05-05", "2027-05-08"],
  ["端午节", "2027-06-09", "2027-06-09"],
  ["中秋节", "2027-09-15", "2027-09-15"],
  ["国庆节", "2027-10-01", "2027-10-07", "2027-09-26", "2027-10-09"],
] as const).map(([name, start, end, ...workdays]) => ({
  name, start: parseDate(start), end: parseDate(end), workdays: workdays.map(parseDate),
}));

export function holidayPeriods(year: number): readonly Holiday[] | undefined {
  const periods = holidays.filter(({ start }) => start.year === year);
  return periods.length ? periods : undefined;
}

export function holidayMark(date: CalendarDate): { kind: "rest" | "work"; name: string } | null {
  const time = civilTime(date);
  const work = holidays.find(({ workdays }) => workdays.some((day) => civilTime(day) === time));
  if (work) return { kind: "work", name: work.name };
  const rest = holidays.find(({ start, end }) => civilTime(start) <= time && time <= civilTime(end));
  return rest ? { kind: "rest", name: rest.name } : null;
}

export function holidayCountdown(date: CalendarDate): { holiday: Holiday; days: number } | null {
  const time = civilTime(date);
  const holiday = holidays.find(({ start }) => civilTime(start) >= time);
  return holiday ? { holiday, days: (civilTime(holiday.start) - time) / dayMilliseconds } : null;
}

const lunarFormat = new Intl.DateTimeFormat("zh-CN-u-ca-chinese", {
  timeZone: "UTC",
  year: "numeric",
  month: "long",
  day: "numeric",
});
const hasLunarCalendar = lunarFormat.resolvedOptions().calendar === "chinese";
const lunarDays = "初一 初二 初三 初四 初五 初六 初七 初八 初九 初十 十一 十二 十三 十四 十五 十六 十七 十八 十九 二十 廿一 廿二 廿三 廿四 廿五 廿六 廿七 廿八 廿九 三十".split(" ");
const zodiac = "鼠牛虎兔龙蛇马羊猴鸡狗猪";
const branches = "子丑寅卯辰巳午未申酉戌亥";

// Hong Kong Observatory conversion tables, with the adjacent month starts at each end.
// https://www.hko.gov.hk/en/gts/time/conversion.htm
// Use published dates where bundled. ICU on Linux can place a new moon on the wrong civil date.
const publishedLunarMonths = [
  {
    yearName: "乙巳",
    months: [["冬月", "2025-12-20"], ["腊月", "2026-01-19"]],
  },
  {
    yearName: "丙午",
    months: [
      ["正月", "2026-02-17"], ["二月", "2026-03-19"], ["三月", "2026-04-17"],
      ["四月", "2026-05-17"], ["五月", "2026-06-15"], ["六月", "2026-07-14"],
      ["七月", "2026-08-13"], ["八月", "2026-09-11"], ["九月", "2026-10-10"],
      ["十月", "2026-11-09"], ["冬月", "2026-12-09"], ["腊月", "2027-01-08"],
    ],
  },
  {
    yearName: "丁未",
    months: [
      ["正月", "2027-02-06"], ["二月", "2027-03-08"], ["三月", "2027-04-07"],
      ["四月", "2027-05-06"], ["五月", "2027-06-05"], ["六月", "2027-07-04"],
      ["七月", "2027-08-02"], ["八月", "2027-09-01"], ["九月", "2027-09-30"],
      ["十月", "2027-10-29"], ["冬月", "2027-11-28"], ["腊月", "2027-12-28"],
    ],
  },
  { yearName: "戊申", months: [["正月", "2028-01-26"]] },
].flatMap(({ yearName, months }) => months.map(([month, date]) => ({
  yearName, month, start: civilTime(parseDate(date)),
})));
const lastPublishedLunarDay = civilTime({ year: 2028, month: 1, day: 26 });

const fixedFestivals: Readonly<Partial<Record<string, string>>> = {
  "1-1": "元旦",
  "5-1": "劳动节",
  "10-1": "国庆节",
};
const lunarFestivals: Readonly<Partial<Record<string, string>>> = {
  正月初一: "春节",
  正月十五: "元宵节",
  五月初五: "端午节",
  七月初七: "七夕",
  八月十五: "中秋节",
  九月初九: "重阳节",
  腊月初八: "腊八节",
};

function lunarParts(time: number) {
  if (time <= lastPublishedLunarDay) {
    const published = publishedLunarMonths.findLast(({ start }) => start <= time);
    if (published) {
      const { month, yearName, start } = published;
      return { month, yearName, day: lunarDays[(time - start) / dayMilliseconds] };
    }
  }
  if (!hasLunarCalendar) return null;
  const { month, day, yearName } = Object.fromEntries(
    lunarFormat.formatToParts(time).map(({ type, value }) => [type, value]),
  );
  return { month, day: lunarDays[Number(day) - 1] ?? day, yearName };
}

export function lunarDate(date: CalendarDate): { label: string; yearLabel: string; festival: string | null } | null {
  const time = civilTime(date);
  const detail = lunarParts(time);
  if (!detail) return null;
  const { month, day, yearName } = detail;
  const label = month + day;
  const animal = yearName && zodiac[branches.indexOf(yearName[1])];
  const yearLabel = yearName ? `${yearName}年${animal ? ` · ${animal}` : ""}` : "";
  let festival = lunarFestivals[label];

  if (month.endsWith("腊月") && (day === "廿九" || day === "三十")) {
    const next = lunarParts(time + dayMilliseconds);
    if (next?.month === "正月" && next.day === "初一") festival = "除夕";
  }
  const festivals = [fixedFestivals[`${date.month}-${date.day}`], festival].filter(Boolean);
  return { label, yearLabel, festival: festivals.join(" · ") || null };
}
