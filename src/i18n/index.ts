export const locales = ["zh-CN", "zh-TW", "ja", "en"] as const;
export type Locale = (typeof locales)[number];

export const localeNames: Readonly<Record<Locale, string>> = {
  "zh-CN": "简体中文",
  "zh-TW": "繁體中文",
  ja: "日本語",
  en: "English",
};

let locale: Locale = "zh-CN";

export function isLocale(value: unknown): value is Locale {
  return locales.some((entry) => entry === value);
}

export function setLocale(next: Locale): void {
  locale = next;
}

export function getLocale(): Locale {
  return locale;
}

export function tr(simplified: string, english: string, traditional: string, japanese: string): string {
  switch (locale) {
    case "zh-CN": return simplified;
    case "en": return english;
    case "zh-TW": return traditional;
    case "ja": return japanese;
  }
}
