import type { ReactNode } from "react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { useDesktop } from "../../desktop/store.ts";
import { useTheme } from "../../ui/hooks.ts";
import { Label } from "../../ui/primitives.tsx";
import type { WidgetProps } from "../types.ts";
import { weatherLocationLabel } from "./i18n/format.ts";

const weatherAttribution = "https://open-meteo.com/en/licence";

function weatherCondition(t: TFunction<"weather">, code: number) {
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

export function WeatherWidget({ x, y, width, height, mode }: WidgetProps): ReactNode {
  const { t } = useTranslation("weather");
  const colors = useTheme();
  const forecast = useDesktop((state) => state.status?.weather);
  const showWeather = useDesktop((state) => state.preferences.showWeather);
  if (!showWeather) return null;

  const weather = forecast
    ? [weatherLocationLabel(t, forecast.location), weatherCondition(t, forecast.code), forecast.temperatureC.toFixed(1) + "°C"].filter(Boolean).join(" · ")
    : t("unavailable");
  const align = mode === "overview" ? "center" : "left";
  return (
    <>
      <Label x={x} y={y} width={width} fg={colors.ink} align={align} href={forecast ? weatherAttribution : undefined}>
        {weather}
      </Label>
      {height > 1 && forecast?.stale && (
        <Label x={x} y={y + 1} width={width} fg={mode === "overview" ? colors.muted : colors.ink} align={align}>
          {t("cachedForecast")}
        </Label>
      )}
    </>
  );
}
