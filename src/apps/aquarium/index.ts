import type { AppModule } from "../types.ts";
import { translations } from "./i18n/index.ts";
import { AquariumScreen } from "./screen.tsx";

export const aquariumApp = {
  id: "aquarium",
  launcher: { shortcut: "a" },
  Screen: AquariumScreen,
  translations,
} as const satisfies AppModule;
