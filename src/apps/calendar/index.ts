import type { AppModule } from "../types.ts";
import { translations } from "./i18n/index.ts";
import { calendarShortcut, openCalendar } from "./navigation.ts";
import { CalendarWidget } from "./widget.tsx";
import { CalendarApp } from "./screen.tsx";

export const calendarApp = {
  id: "calendar",
  launcher: { shortcut: calendarShortcut, open: openCalendar },
  Screen: CalendarApp,
  translations,
  widgets: { month: CalendarWidget },
} as const satisfies AppModule;

export { handleCalendarWidgetKey } from "./navigation.ts";
