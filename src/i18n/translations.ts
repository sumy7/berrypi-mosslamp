import type { ResourceLanguage } from "i18next";
import type { Locale } from "./locales.ts";

export function defineTranslations<T extends ResourceLanguage>(
  translations: { "zh-CN": T } & Record<Exclude<Locale, "zh-CN">, NoInfer<T>>,
): Record<Locale, T> {
  return translations;
}
