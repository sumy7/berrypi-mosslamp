import type { AppModule } from "../types.ts";
import { translations } from "./i18n/index.ts";
import { ClockWidget } from "./widget.tsx";

export const clockApp = {
  id: "clock",
  translations,
  widgets: { clock: ClockWidget },
} as const satisfies AppModule;
