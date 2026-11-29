import type { TFunction } from "i18next";
import { lunarDate, type CalendarDate } from "../calendar.ts";
import type { Locale } from "./locales.ts";

const holidays = {
  元旦: "newYear",
  春节: "springFestival",
  清明节: "qingming",
  劳动节: "laborDay",
  端午节: "dragonBoat",
  中秋节: "midAutumn",
  国庆节: "nationalDay",
  元宵节: "lanternFestival",
  七夕: "qixi",
  重阳节: "doubleNinth",
  腊八节: "laba",
  除夕: "lunarNewYearEve",
} as const;
const weekdays = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"] as const;
const monthNames = "正月 二月 三月 四月 五月 六月 七月 八月 九月 十月 冬月 腊月".split(" ");
const dayNames = "初一 初二 初三 初四 初五 初六 初七 初八 初九 初十 十一 十二 十三 十四 十五 十六 十七 十八 十九 二十 廿一 廿二 廿三 廿四 廿五 廿六 廿七 廿八 廿九 三十".split(" ");
const stemNames = "Jia Yi Bing Ding Wu Ji Geng Xin Ren Gui".split(" ");
const branchNames = "Zi Chou Yin Mao Chen Si Wu Wei Shen You Xu Hai".split(" ");
const animals = ["rat", "ox", "tiger", "rabbit", "dragon", "snake", "horse", "goat", "monkey", "rooster", "dog", "pig"] as const;
const englishMonth = new Intl.DateTimeFormat("en", { timeZone: "UTC", month: "short" });

export function englishMonthName(month: number): string {
  return englishMonth.format(Date.UTC(2000, month - 1, 1));
}

export function weekdayLabel(t: TFunction, weekday: number): string {
  return t(`calendar.weekdays.${weekdays[weekday]}`);
}

export function holidayLabel(t: TFunction, name: string): string {
  const id = Object.hasOwn(holidays, name) ? holidays[name as keyof typeof holidays] : undefined;
  return id ? t(`calendar.holidays.${id}`) : name;
}

export function lunarLabels(t: TFunction, locale: Locale, date: CalendarDate): ReturnType<typeof lunarDate> {
  const lunar = lunarDate(date);
  if (!lunar) return null;
  const festival = lunar.festival?.split(" · ").map((name) => holidayLabel(t, name)).join(" · ") ?? null;
  const leap = lunar.label.startsWith("闰");
  const label = leap ? lunar.label.slice(1) : lunar.label;
  const monthEnd = label.indexOf("月") + 1;
  const monthLabel = label.slice(0, monthEnd);
  const dayLabel = label.slice(monthEnd);
  const month = monthLabel === "十一月" ? 11 : monthLabel === "十二月" ? 12 : monthNames.indexOf(monthLabel) + 1;
  const day = dayNames.indexOf(dayLabel) + 1;
  const yearName = lunar.yearLabel.slice(0, 2);
  const stem = stemNames["甲乙丙丁戊己庚辛壬癸".indexOf(yearName.charAt(0))];
  const branchIndex = "子丑寅卯辰巳午未申酉戌亥".indexOf(yearName.charAt(1));
  const chinese = locale === "zh-CN" || locale === "zh-TW";
  const convertedMonth = locale === "zh-TW" ? monthLabel.replace("腊", "臘") : monthLabel;

  return {
    label: (chinese && monthEnd > 0) || (month && day)
      ? t(leap ? "calendar.lunar.leapDate" : "calendar.lunar.date", { month, day, monthLabel: convertedMonth, dayLabel })
      : lunar.label,
    yearLabel: stem && branchIndex >= 0
      ? t("calendar.lunar.year", { yearName, stem, branch: branchNames[branchIndex], animal: t(`calendar.lunar.animals.${animals[branchIndex]}`) })
      : lunar.yearLabel,
    festival,
  };
}
