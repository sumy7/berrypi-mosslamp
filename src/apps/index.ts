import { aquariumApp } from "./aquarium/index.ts";
import { calendarApp } from "./calendar/index.ts";
import { clockApp } from "./clock/index.ts";
import { colorsApp } from "./colors/index.ts";
import { drawingApp } from "./drawing/index.ts";
import { petApp } from "./pet/index.ts";
import { settingsApp } from "./settings/index.ts";
import { systemApp } from "./system/index.ts";
import { touchApp } from "./touch/index.ts";
import { weatherApp } from "./weather/index.ts";

export const launcherApps = [systemApp, touchApp, colorsApp, settingsApp, calendarApp, drawingApp, petApp, aquariumApp] as const;
export const appModules = [...launcherApps, clockApp, weatherApp] as const;

export type AppId = Extract<(typeof appModules)[number], { Screen: unknown }>["id"];
