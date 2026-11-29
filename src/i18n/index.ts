import { createInstance } from "i18next";
import { appModules } from "../apps/index.ts";
import { defaultLocale, locales, type Locale } from "./locales.ts";
import en from "./locales/en.json";
import ja from "./locales/ja.json";
import zhCN from "./locales/zh-CN.json";
import zhTW from "./locales/zh-TW.json";
import { defineTranslations } from "./translations.ts";

const desktop = defineTranslations({ "zh-CN": zhCN, "zh-TW": zhTW, ja, en });
const namespaces = ["desktop", ...appModules.map(({ id }) => id)];

type AppResources = {
  [App in (typeof appModules)[number] as App["id"]]: App["translations"]["zh-CN"];
};

declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: "desktop";
    resources: { desktop: typeof zhCN } & AppResources;
    strictKeyChecks: true;
  }
}

export async function createI18n(locale: Locale) {
  const resources = Object.fromEntries(locales.map((language) => {
    const apps = appModules.map(({ id, translations }) => [id, translations[language]] as const);
    return [language, { desktop: desktop[language], ...Object.fromEntries(apps) }];
  }));
  const i18n = createInstance();
  await i18n.init({
    lng: locale,
    supportedLngs: locales,
    fallbackLng: defaultLocale,
    load: "currentOnly",
    ns: namespaces,
    defaultNS: "desktop",
    resources,
    interpolation: { escapeValue: false },
  });
  return i18n;
}
