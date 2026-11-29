import type { AppModule } from "../types.ts";
import { translations } from "./i18n/index.ts";
import { DrawingApp } from "./screen.tsx";

export const drawingApp = {
  id: "drawing",
  launcher: { shortcut: "p" },
  Screen: DrawingApp,
  translations,
} as const satisfies AppModule;
