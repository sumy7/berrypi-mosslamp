import { expect, test } from "bun:test";
import {
  holidayCountdown, holidayMark, holidayPeriods, lunarDate, monthDays, shiftCalendarDate, weekday, yearProgress,
  type CalendarDate,
} from "../src/apps/calendar/model.ts";

function date(year: number, month: number, day: number): CalendarDate {
  return { year, month, day };
}

test("civil date arithmetic handles leap days and the year boundary", () => {
  expect(monthDays(1900, 2)).toBe(28);
  expect(monthDays(2000, 2)).toBe(29);
  expect(shiftCalendarDate(date(2028, 3, 1), -1)).toEqual(date(2028, 2, 29));
  expect(shiftCalendarDate(date(2026, 12, 31), 1)).toEqual(date(2027, 1, 1));
  expect(weekday(date(2026, 11, 29))).toBe(0);
});

test("year progress uses the civil date and the year's actual length", () => {
  expect(yearProgress(date(2026, 11, 29))).toEqual({ day: 333, days: 365, percent: 91 });
  expect(yearProgress(date(2028, 2, 29))).toEqual({ day: 60, days: 366, percent: 16 });
  expect(yearProgress(date(2028, 12, 31))).toEqual({ day: 366, days: 366, percent: 100 });
  expect(yearProgress(date(2029, 1, 1))).toEqual({ day: 1, days: 365, percent: 0 });
});

test("countdown crosses years and advances beyond a holiday's start", () => {
  expect(holidayCountdown(date(2026, 11, 29))).toMatchObject({
    days: 33,
    holiday: { name: "元旦", start: date(2027, 1, 1) },
  });
  expect(holidayCountdown(date(2027, 1, 1))?.days).toBe(0);
  expect(holidayCountdown(date(2027, 1, 2))).toMatchObject({
    days: 34,
    holiday: { name: "春节", start: date(2027, 2, 5) },
  });
  expect(holidayCountdown(date(2027, 10, 8))).toBeNull();
});

test("work and rest marks follow the published schedule", () => {
  expect(holidayPeriods(2026)).toHaveLength(7);
  expect(holidayPeriods(2027)).toHaveLength(7);
  expect(holidayPeriods(2028)).toBeUndefined();
  expect(holidayMark(date(2026, 9, 20))).toEqual({ kind: "work", name: "国庆节" });
  expect(holidayMark(date(2027, 1, 31))).toEqual({ kind: "work", name: "春节" });
  expect(holidayMark(date(2027, 2, 13))).toEqual({ kind: "rest", name: "春节" });
  expect(holidayMark(date(2027, 2, 14))).toEqual({ kind: "work", name: "春节" });
  expect(holidayMark(date(2027, 6, 9))).toEqual({ kind: "rest", name: "端午节" });
  expect(holidayMark(date(2027, 6, 10))).toBeNull();
  expect(holidayMark(date(2028, 1, 1))).toBeNull();
});

test("lunar day details include leap months, zodiac, and the correct New Year's Eve", () => {
  expect(lunarDate(date(2025, 7, 25))).toMatchObject({ label: "闰六月初一", festival: null });
  expect(lunarDate(date(2027, 2, 5))).toEqual({ label: "腊月廿九", yearLabel: "丙午年 · 马", festival: "除夕" });
  expect(lunarDate(date(2027, 2, 6))).toEqual({ label: "正月初一", yearLabel: "丁未年 · 羊", festival: "春节" });
  expect(lunarDate(date(2027, 2, 20))).toMatchObject({ label: "正月十五", festival: "元宵节" });
  expect(lunarDate(date(2027, 3, 8))).toMatchObject({ label: "二月初一", festival: null });
  expect(lunarDate(date(2026, 9, 25))).toMatchObject({ label: "八月十五", festival: "中秋节" });
  expect(lunarDate(date(2027, 12, 31))).toMatchObject({ label: "腊月初四" });
  expect(lunarDate(date(2028, 1, 1))?.festival).toBe("元旦");
});
