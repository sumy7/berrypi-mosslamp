import { create } from "zustand";
import { useDesktop } from "../../desktop/store.ts";
import type { CalendarDate } from "./model.ts";

type CalendarState = { initialDate: CalendarDate | null; monthOffset: number };

export const useCalendar = create<CalendarState>(() => ({ initialDate: null, monthOffset: 0 }));
export const calendarShortcut = "m";

export function openCalendar(date: CalendarDate = useDesktop.getState().today): void {
  useCalendar.setState({ initialDate: date });
  useDesktop.getState().show("calendar");
}

export function moveMonth(offset: number | "reset") {
  useCalendar.setState((state) => ({ monthOffset: offset === "reset" ? 0 : state.monthOffset + offset }));
}

export function handleCalendarWidgetKey(name: string) {
  if (name === calendarShortcut) openCalendar();
  else if (name === "left") moveMonth(-1);
  else if (name === "right") moveMonth(1);
  else if (name === "0") moveMonth("reset");
  else return false;
  return true;
}
