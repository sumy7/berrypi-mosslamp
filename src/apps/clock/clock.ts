import type { TFunction } from "i18next";
import type { CalendarDate } from "../calendar/model.ts";
import { locales, type Locale } from "../../i18n/locales.ts";

const timeZone = process.env.MOSSLAMP_TIMEZONE?.trim() || "Asia/Shanghai";
export { timeZone as clockTimeZone };
const clockOptions = { timeZone, hour: "2-digit", minute: "2-digit", second: "2-digit" } as const;
const clockFormat = new Intl.DateTimeFormat("zh-CN", { ...clockOptions, hourCycle: "h23" });
const clockFormat12h = Object.fromEntries(locales.map((locale) =>
  [locale, new Intl.DateTimeFormat(locale, { ...clockOptions, hourCycle: "h12" })],
));
const dateFormat = new Intl.DateTimeFormat("zh-CN", {
  timeZone, year: "numeric", month: "numeric", day: "numeric", weekday: "short",
});
const englishDate = new Intl.DateTimeFormat("en", { timeZone, month: "short", day: "numeric", weekday: "short" });
const traditionalWeekday = new Intl.DateTimeFormat("zh-TW", { timeZone, weekday: "short" });
const japaneseDate = new Intl.DateTimeFormat("ja", { timeZone, month: "long", day: "numeric", weekday: "short" });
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

function parts(format: Intl.DateTimeFormat, date: Date) {
  return Object.fromEntries(format.formatToParts(date).map(({ type, value }) => [type, value]));
}

export function calendarDate(now: Date): CalendarDate {
  const { year, month, day } = parts(dateFormat, now);
  return { year: Number(year), month: Number(month), day: Number(day) };
}

export function formatDateLine(now: Date, locale: Locale, t: TFunction<"clock">) {
  if (locale === "en" || locale === "ja") {
    return t("date", { formatted: (locale === "en" ? englishDate : japaneseDate).format(now) });
  }
  const { month, day, weekday } = parts(dateFormat, now);
  return t("date", { month, day, weekday: locale === "zh-TW" ? traditionalWeekday.format(now) : weekday });
}

export function clockParts(now: Date, locale: Locale, format: "12h" | "24h") {
  return parts(format === "12h" ? clockFormat12h[locale] : clockFormat, now);
}

export function clockFace(hour: string, minute: string) {
  return [0, 1, 2, 3, 4].map((row) => [...`${hour}:${minute}`].map((digit) =>
    digit === ":" ? [" ", "█", " ", "█", " "][row] : clockDigits[Number(digit)][row],
  ).join(" ")).join("\n");
}

export function secondsFace(second: string) {
  return [0, 1, 2].map((row) => [...second].map((digit) => secondDigits[Number(digit)][row]).join(" ")).join("\n");
}
