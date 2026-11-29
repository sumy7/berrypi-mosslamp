import { defineTranslations } from "../../../i18n/translations.ts";
import en from "./en.json";
import ja from "./ja.json";
import zhCN from "./zh-CN.json";
import zhTW from "./zh-TW.json";

export const translations = defineTranslations({ "zh-CN": zhCN, "zh-TW": zhTW, ja, en });
