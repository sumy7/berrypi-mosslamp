import type { AppModule } from "../types.ts";
import { translations } from "./i18n/index.ts";
import { WeatherWidget } from "./widget.tsx";

export const weatherApp = {
  id: "weather",
  translations,
  widgets: { weather: WeatherWidget },
} as const satisfies AppModule;
