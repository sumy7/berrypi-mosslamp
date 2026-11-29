import { lunarDate, type CalendarDate } from "../calendar.ts";
import { getLocale, tr } from "./index.ts";

const holidays = new Map<string, readonly [string, string, string]>([
  ["元旦", ["New Year's Day", "元旦", "元日"]],
  ["春节", ["Spring Festival", "春節", "春節"]],
  ["清明节", ["Qingming Festival", "清明節", "清明節"]],
  ["劳动节", ["Labor Day", "勞動節", "労働節"]],
  ["端午节", ["Dragon Boat Festival", "端午節", "端午節"]],
  ["中秋节", ["Mid-Autumn Festival", "中秋節", "中秋節"]],
  ["国庆节", ["National Day", "國慶節", "国慶節"]],
  ["元宵节", ["Lantern Festival", "元宵節", "元宵節"]],
  ["七夕", ["Qixi Festival", "七夕", "七夕"]],
  ["重阳节", ["Double Ninth Festival", "重陽節", "重陽節"]],
  ["腊八节", ["Laba Festival", "臘八節", "臘八節"]],
  ["除夕", ["Lunar New Year's Eve", "除夕", "旧暦の大晦日"]],
]);

const monthNames = "正月 二月 三月 四月 五月 六月 七月 八月 九月 十月 冬月 腊月".split(" ");
const dayNames = "初一 初二 初三 初四 初五 初六 初七 初八 初九 初十 十一 十二 十三 十四 十五 十六 十七 十八 十九 二十 廿一 廿二 廿三 廿四 廿五 廿六 廿七 廿八 廿九 三十".split(" ");
const stemNames = "Jia Yi Bing Ding Wu Ji Geng Xin Ren Gui".split(" ");
const branchNames = "Zi Chou Yin Mao Chen Si Wu Wei Shen You Xu Hai".split(" ");
const animalNames = "Rat Ox Tiger Rabbit Dragon Snake Horse Goat Monkey Rooster Dog Pig".split(" ");
const traditionalLunarCharacters: Readonly<Record<string, string>> = {
  闰: "閏", 腊: "臘", 龙: "龍", 马: "馬", 鸡: "雞", 猪: "豬",
};
const japaneseAnimals = "鼠牛虎兎竜蛇馬羊猿鶏犬猪";

export function holidayLabel(name: string): string {
  const translation = holidays.get(name);
  return translation ? tr(name, ...translation) : name;
}

export function lunarLabels(date: CalendarDate): ReturnType<typeof lunarDate> {
  const lunar = lunarDate(date);
  const locale = getLocale();
  if (!lunar || locale === "zh-CN") return lunar;

  const festival = lunar.festival?.split(" · ").map(holidayLabel).join(" · ") ?? null;
  if (locale === "zh-TW") {
    const traditional = (text: string) => text.replace(/[闰腊龙马鸡猪]/g, (character) => traditionalLunarCharacters[character]);
    return { label: traditional(lunar.label), yearLabel: traditional(lunar.yearLabel), festival };
  }

  const leap = lunar.label.startsWith("闰");
  const label = leap ? lunar.label.slice(1) : lunar.label;
  const monthEnd = label.indexOf("月") + 1;
  const monthLabel = label.slice(0, monthEnd);
  const month = monthLabel === "十一月" ? 11 : monthLabel === "十二月" ? 12 : monthNames.indexOf(monthLabel) + 1;
  const day = dayNames.indexOf(label.slice(monthEnd)) + 1;
  const stem = stemNames["甲乙丙丁戊己庚辛壬癸".indexOf(lunar.yearLabel.charAt(0))];
  const branchIndex = "子丑寅卯辰巳午未申酉戌亥".indexOf(lunar.yearLabel.charAt(1));
  if (locale === "ja") {
    return {
      label: month && day ? `${leap ? "閏" : ""}${month}月${day}日` : lunar.label,
      yearLabel: branchIndex >= 0 ? `${lunar.yearLabel.slice(0, 2)}年 · ${japaneseAnimals[branchIndex]}` : lunar.yearLabel,
      festival,
    };
  }
  return {
    label: month && day ? `${leap ? "Leap " : ""}${month}/${day}` : lunar.label,
    yearLabel: stem && branchIndex >= 0 ? `${stem}-${branchNames[branchIndex]} · ${animalNames[branchIndex]}` : lunar.yearLabel,
    festival,
  };
}
