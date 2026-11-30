import type { AppModule } from "../types.ts";
import { translations } from "./i18n/index.ts";
import { WeatherApp } from "./screen.tsx";
import { WeatherWidget } from "./widget.tsx";

export const weatherApp = {
  id: "weather",
  Screen: WeatherApp,
  translations,
  widgets: { weather: WeatherWidget },
} as const satisfies AppModule;
