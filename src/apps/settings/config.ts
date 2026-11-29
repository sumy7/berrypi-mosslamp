import type { TFunction } from "i18next";
import { localeNames, locales } from "../../i18n/locales.ts";
import type { Preferences } from "../../preferences.ts";
import type { ChoiceItem } from "../../ui/choice-menu.tsx";
import { themes } from "../../ui/theme.ts";
import { weatherCities } from "../weather/forecast.ts";

type Choice = ChoiceItem & { patch: Partial<Preferences> };
type Setting =
  | { label: string; kind: "choice"; choices: readonly Choice[]; selected: (preferences: Preferences) => number }
  | { label: string; kind: "toggle"; field: "showSeconds" | "showWeather" };

export const tabCount = 3;

function choice<K extends keyof Preferences>(field: K, label: string,
  values: readonly (ChoiceItem & { value: Preferences[K] })[]): Setting {
  return {
    kind: "choice",
    label,
    choices: values.map(({ value, ...item }) => ({ ...item, patch: { [field]: value } })),
    selected: (preferences) => values.findIndex(({ value }) => value === preferences[field]),
  };
}

export function settingsFor(t: TFunction<["settings", "weather"]>, tab: number): Setting[] {
  if (tab === 0) return [
    choice("locale", t("language"),
      locales.map((value) => ({ value, label: localeNames[value] }))),
    choice("theme", t("theme"), themes.map(({ id, palette }) => ({
      value: id,
      label: t(`themes.${id}`),
      swatches: [palette.paper, palette.forest, palette.button, palette.accent, palette.active],
    }))),
  ];
  if (tab === 1) return [
    choice("clockFormat", t("clockFormat"), [
      { value: "24h", label: t("clock24") }, { value: "12h", label: t("clock12") },
    ]),
    { kind: "toggle", field: "showSeconds", label: t("showSeconds") },
    choice("weekStart", t("weekStart"), [
      { value: "sunday", label: t("sunday") }, { value: "monday", label: t("monday") },
    ]),
  ];
  return [
    { kind: "toggle", field: "showWeather", label: t("showWeather") },
    choice("weatherCity", t("weatherCity"), weatherCities.map(({ id }) => ({
      value: id,
      label: t(`weather:locations.${id}`),
    }))),
  ];
}
