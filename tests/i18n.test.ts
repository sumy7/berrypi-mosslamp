import { expect, test } from "bun:test";
import { holidayLabel, lunarLabels } from "../src/i18n/calendar.ts";
import { createI18n } from "../src/i18n/index.ts";
import type { Locale } from "../src/i18n/locales.ts";
import { weatherLocationLabel } from "../src/i18n/weather.ts";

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
    expect(i18n.t("home.holidayCountdown", { days: 7, name: holidayLabel(i18n.t, "元旦") })).toBe(labels.countdown);
    expect(lunarLabels(i18n.t, locale, { year: 2027, month: 2, day: 5 })).toEqual({
      label: labels.lunarDate, yearLabel: labels.lunarYear, festival: labels.festival,
    });
    expect(weatherLocationLabel(i18n.t, "广州")).toBe(labels.city);
    expect(weatherLocationLabel(i18n.t, "Local & custom")).toBe("Local & custom");
  }

  await i18n.changeLanguage("en");
  expect(i18n.t("touch.hit", { x: -2, y: 3 })).toBe("Offset (-2, 3) cells");
  expect(lunarLabels(i18n.t, "en", { year: 2025, month: 7, day: 25 })?.label).toBe("Leap 6/1");
});
