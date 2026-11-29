import type { TFunction } from "i18next";
import { weatherCities } from "../system/weather.ts";

export function weatherLocationLabel(t: TFunction, name: string): string {
  const city = weatherCities.find(({ id, label }) => id !== "system" && label === name);
  return city ? t(`weather.locations.${city.id}`) : name;
}
