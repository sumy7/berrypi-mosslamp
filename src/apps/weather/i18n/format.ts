import type { TFunction } from "i18next";
import { weatherCities } from "../forecast.ts";

export function weatherLocationLabel(t: TFunction<"weather">, name: string): string {
  const city = weatherCities.find(({ id, label }) => id !== "system" && label === name);
  return city ? t(`locations.${city.id}`) : name;
}
