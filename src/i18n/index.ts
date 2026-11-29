import { createInstance } from "i18next";
import { defaultLocale, locales, type Locale } from "./locales.ts";
import en from "./locales/en.json";
import ja from "./locales/ja.json";
import zhCN from "./locales/zh-CN.json";
import zhTW from "./locales/zh-TW.json";

const resources: Record<Locale, { translation: typeof zhCN }> = {
  "zh-CN": { translation: zhCN },
  "zh-TW": { translation: zhTW },
  ja: { translation: ja },
  en: { translation: en },
};

declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: "translation";
    resources: { translation: typeof zhCN };
    strictKeyChecks: true;
  }
}

export async function createI18n(locale: Locale) {
  const i18n = createInstance();
  await i18n.init({
    lng: locale,
    supportedLngs: locales,
    fallbackLng: defaultLocale,
    load: "currentOnly",
    resources,
    interpolation: { escapeValue: false },
  });
  return i18n;
}
