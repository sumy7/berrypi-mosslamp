import type { AppModule } from "../types.ts";
import { translations } from "./i18n/index.ts";
import { TouchTest } from "./screen.tsx";

export const touchApp = {
  id: "touch",
  launcher: { shortcut: "t" },
  Screen: TouchTest,
  translations,
} as const satisfies AppModule;

export { flushTouchLog } from "./screen.tsx";
