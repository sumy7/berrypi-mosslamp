import { create } from "zustand";
import type { CalendarDate } from "../calendar.ts";
import { setLocale } from "../i18n/index.ts";
import { defaultPreferences, savePreferences, type Preferences } from "../preferences.ts";
import { createStatusSampler, type Status } from "../system/status.ts";
import { createSystemTelemetrySampler, type SystemTelemetry } from "../system/system-telemetry.ts";
import { calendarDate } from "./clock.ts";

type View = "home" | "launcher" | "system" | "touch" | "colors" | "settings" | "calendar";
type PreferencesStatus = "idle" | "saving" | "saved" | "error";

type DesktopState = {
  view: View;
  launcherSelection: number;
  calendarSelection: CalendarDate;
  monthOffset: number;
  preferences: Preferences;
  preferencesStatus: PreferencesStatus;
  now: Date;
  today: CalendarDate;
  status: Status | null;
  telemetry: SystemTelemetry | null;
  polling: boolean;
  samplingAvailable: boolean;
  show: (view: View) => void;
  openCalendar: (date?: CalendarDate) => void;
  selectLauncher: (index: number) => void;
  moveMonth: (offset: number | "reset") => void;
  updatePreferences: (patch: Partial<Preferences>) => void;
  refresh: () => Promise<void>;
};

const now = new Date();
const today = calendarDate(now);
let preferencesWrite = Promise.resolve();
let revision = 0;
let sampling: { refresh: () => Promise<void> } | undefined;

export const useDesktop = create<DesktopState>()((set, get) => ({
  view: "home",
  launcherSelection: 0,
  calendarSelection: today,
  monthOffset: 0,
  preferences: { ...defaultPreferences },
  preferencesStatus: "idle",
  now,
  today,
  status: null,
  telemetry: null,
  polling: false,
  samplingAvailable: false,
  show(view) {
    set({ view });
    if (view === "system") void get().refresh();
  },
  openCalendar(date = get().today) {
    set({ view: "calendar", calendarSelection: date });
  },
  selectLauncher(index) {
    set({ launcherSelection: index });
  },
  moveMonth(offset) {
    set((state) => ({ monthOffset: offset === "reset" ? 0 : state.monthOffset + offset }));
  },
  updatePreferences(patch) {
    const { preferences, status } = get();
    const next = { ...preferences, ...patch };
    const weatherChanged = next.showWeather !== preferences.showWeather || next.weatherCity !== preferences.weatherCity;
    if (next.locale !== preferences.locale) setLocale(next.locale);
    set({ preferences: next, preferencesStatus: "saving", status: weatherChanged && status ? { ...status, weather: null } : status });
    const write = ++revision;
    function report(preferencesStatus: PreferencesStatus) {
      if (write === revision) set({ preferencesStatus });
    }
    preferencesWrite = savePreferences(next).then(() => report("saved"), () => report("error"));
    if (weatherChanged) void get().refresh();
  },
  async refresh() {
    await sampling?.refresh();
  },
}));

export function startDesktop(preferences: Preferences) {
  setLocale(preferences.locale);
  const now = new Date();
  useDesktop.setState({ preferences, now, today: calendarDate(now) });
  const sampleStatus = createStatusSampler(() => useDesktop.getState().preferences);
  const sampleTelemetry = createSystemTelemetrySampler();
  let stopped = false;
  let telemetryPending = false;

  async function refreshTelemetry() {
    if (telemetryPending) return;
    telemetryPending = true;
    try {
      const telemetry = await sampleTelemetry();
      if (!stopped) useDesktop.setState({ telemetry });
    } catch {
      if (!stopped) useDesktop.setState({ telemetry: null });
    } finally {
      telemetryPending = false;
    }
  }

  async function refresh() {
    if (stopped) return;
    if (useDesktop.getState().view === "system") void refreshTelemetry();
    if (useDesktop.getState().polling) return;
    useDesktop.setState({ polling: true });
    try {
      const status = await sampleStatus.sample();
      if (!stopped) useDesktop.setState({ status, samplingAvailable: true, polling: false });
    } catch {
      if (!stopped) useDesktop.setState({ samplingAvailable: false, polling: false });
    }
  }

  sampling = { refresh };
  const clockTimer = setInterval(() => {
    const now = new Date();
    const date = calendarDate(now);
    const { today } = useDesktop.getState();
    const sameDay = date.year === today.year && date.month === today.month && date.day === today.day;
    useDesktop.setState({ now, today: sameDay ? today : date });
  }, 1000);
  const statusTimer = setInterval(() => { void refresh(); }, 3000);
  void refresh();

  return function stopDesktop() {
    stopped = true;
    sampling = undefined;
    clearInterval(clockTimer);
    clearInterval(statusTimer);
    sampleStatus.dispose();
    return preferencesWrite;
  };
}
