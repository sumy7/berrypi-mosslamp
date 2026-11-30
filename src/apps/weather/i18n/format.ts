import type { TFunction } from "i18next";
import { weatherCities } from "../forecast.ts";

export function weatherLocationLabel(t: TFunction<"weather">, name: string): string {
  const city = weatherCities.find(({ id, label }) => id !== "system" && label === name);
  return city ? t(`locations.${city.id}`) : name;
}

export function weatherCondition(t: TFunction<"weather">, code: number) {
  if (code === 0) return t("conditions.clear");
  if (code === 1) return t("conditions.mostlyClear");
  if (code === 2) return t("conditions.partlyCloudy");
  if (code === 3) return t("conditions.overcast");
  if (code === 45 || code === 48) return t("conditions.fog");
  if (code >= 95) return t("conditions.thunderstorms");
  if ([71, 73, 75, 77, 85, 86].includes(code)) return t("conditions.snow");
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return t("conditions.rain");
  return "";
}
