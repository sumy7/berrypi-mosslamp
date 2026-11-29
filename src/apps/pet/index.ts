import type { AppModule } from "../types.ts";
import { translations } from "./i18n/index.ts";
import { PetScreen } from "./screen.tsx";
import { PetWidget } from "./widget.tsx";

export const petApp = {
  id: "pet",
  launcher: { shortcut: "e" },
  Screen: PetScreen,
  translations,
  widgets: { pet: PetWidget },
} as const satisfies AppModule;
