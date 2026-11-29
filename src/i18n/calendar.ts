import { lunarDate, type CalendarDate } from "../calendar.ts";
import { getLocale } from "./index.ts";

const holidays: Readonly<Partial<Record<string, string>>> = {
  元旦: "New Year's Day",
  春节: "Spring Festival",
  清明节: "Qingming Festival",
  劳动节: "Labor Day",
  端午节: "Dragon Boat Festival",
  中秋节: "Mid-Autumn Festival",
  国庆节: "National Day",
  元宵节: "Lantern Festival",
  七夕: "Qixi Festival",
  重阳节: "Double Ninth Festival",
  腊八节: "Laba Festival",
  除夕: "Lunar New Year's Eve",
};

const monthNames = "正月 二月 三月 四月 五月 六月 七月 八月 九月 十月 冬月 腊月".split(" ");
const dayNames = "初一 初二 初三 初四 初五 初六 初七 初八 初九 初十 十一 十二 十三 十四 十五 十六 十七 十八 十九 二十 廿一 廿二 廿三 廿四 廿五 廿六 廿七 廿八 廿九 三十".split(" ");
const stemNames = "Jia Yi Bing Ding Wu Ji Geng Xin Ren Gui".split(" ");
const branchNames = "Zi Chou Yin Mao Chen Si Wu Wei Shen You Xu Hai".split(" ");
const animalNames = "Rat Ox Tiger Rabbit Dragon Snake Horse Goat Monkey Rooster Dog Pig".split(" ");

export function holidayLabel(name: string): string {
  return getLocale() === "en" ? holidays[name] ?? name : name;
}

export function lunarLabels(date: CalendarDate): ReturnType<typeof lunarDate> {
  const lunar = lunarDate(date);
  if (!lunar || getLocale() !== "en") return lunar;

  const leap = lunar.label.startsWith("闰");
  const label = leap ? lunar.label.slice(1) : lunar.label;
  const monthEnd = label.indexOf("月") + 1;
  const monthLabel = label.slice(0, monthEnd);
  const month = monthLabel === "十一月" ? 11 : monthLabel === "十二月" ? 12 : monthNames.indexOf(monthLabel) + 1;
  const day = dayNames.indexOf(label.slice(monthEnd)) + 1;
  const stem = stemNames["甲乙丙丁戊己庚辛壬癸".indexOf(lunar.yearLabel.charAt(0))];
  const branchIndex = "子丑寅卯辰巳午未申酉戌亥".indexOf(lunar.yearLabel.charAt(1));
  return {
    label: month && day ? `${leap ? "Leap " : ""}${month}/${day}` : lunar.label,
    yearLabel: stem && branchIndex >= 0 ? `${stem}-${branchNames[branchIndex]} · ${animalNames[branchIndex]}` : lunar.yearLabel,
    festival: lunar.festival?.split(" · ").map(holidayLabel).join(" · ") ?? null,
  };
}
