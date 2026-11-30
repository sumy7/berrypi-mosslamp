import type { AppModule } from "../types.ts";
import { translations } from "./i18n/index.ts";
import { ClockApp } from "./screen.tsx";
import { ClockWidget } from "./widget.tsx";

export const clockApp = {
  id: "clock",
  Screen: ClockApp,
  translations,
  widgets: { clock: ClockWidget },
} as const satisfies AppModule;
