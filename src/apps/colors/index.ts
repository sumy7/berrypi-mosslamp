import type { AppModule } from "../types.ts";
import { translations } from "./i18n/index.ts";
import { ColorTest } from "./screen.tsx";

export const colorsApp = {
  id: "colors",
  launcher: { shortcut: "c" },
  Screen: ColorTest,
  translations,
} as const satisfies AppModule;
