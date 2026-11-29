import { expect, test } from "bun:test";
import { holidayLabel, lunarLabels } from "../src/apps/calendar/i18n/format.ts";
import { createI18n } from "../src/i18n/index.ts";
import type { Locale } from "../src/i18n/locales.ts";
import { weatherLocationLabel } from "../src/apps/weather/i18n/format.ts";

const expected: Record<Locale, { countdown: string; lunarDate: string; lunarYear: string; festival: string; city: string }> = {
  "zh-CN": { countdown: "距元旦假期 7 天", lunarDate: "腊月廿九", lunarYear: "丙午年 · 马", festival: "除夕", city: "广州" },
  "zh-TW": { countdown: "距元旦假期還有 7 天", lunarDate: "臘月廿九", lunarYear: "丙午年 · 馬", festival: "除夕", city: "廣州" },
  ja: { countdown: "元日まであと7日", lunarDate: "12月29日", lunarYear: "丙午年 · 馬", festival: "旧暦の大晦日", city: "広州" },
  en: { countdown: "7d to New Year's Day", lunarDate: "12/29", lunarYear: "Bing-Wu · Horse", festival: "Lunar New Year's Eve", city: "Guangzhou" },
};

test("i18next localizes dynamic calendar and weather labels in all four languages", async () => {
  const i18n = await createI18n("zh-CN");
  for (const locale of Object.keys(expected) as Locale[]) {
    const labels = expected[locale];
    await i18n.changeLanguage(locale);
    expect(i18n.resolvedLanguage).toBe(locale);
    const calendarText = i18n.getFixedT(locale, "calendar");
    const weatherText = i18n.getFixedT(locale, "weather");
    expect(calendarText("widget.holidayCountdown", { days: 7, name: holidayLabel(calendarText, "元旦") })).toBe(labels.countdown);
    expect(lunarLabels(calendarText, locale, { year: 2027, month: 2, day: 5 })).toEqual({
      label: labels.lunarDate, yearLabel: labels.lunarYear, festival: labels.festival,
    });
    expect(weatherLocationLabel(weatherText, "广州")).toBe(labels.city);
    expect(weatherLocationLabel(weatherText, "Local & custom")).toBe("Local & custom");
  }

  await i18n.changeLanguage("en");
  expect(i18n.t("hit", { ns: "touch", x: -2, y: 3 })).toBe("Offset (-2, 3) cells");
  expect(lunarLabels(i18n.getFixedT("en", "calendar"), "en", { year: 2025, month: 7, day: 25 })?.label).toBe("Leap 6/1");
});
