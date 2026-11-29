import type { AppModule } from "../types.ts";
import { translations } from "./i18n/index.ts";
import { SettingsApp } from "./screen.tsx";

export const settingsApp = {
  id: "settings",
  launcher: { shortcut: "s" },
  Screen: SettingsApp,
  translations,
} as const satisfies AppModule;
