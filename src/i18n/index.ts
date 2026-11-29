export const locales = ["zh-CN", "en"] as const;
export type Locale = (typeof locales)[number];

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

export function tr(chinese: string, english: string): string {
  return locale === "en" ? english : chinese;
}
