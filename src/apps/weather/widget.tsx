import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useDesktop } from "../../desktop/store.ts";
import { useTheme } from "../../ui/hooks.ts";
import { Label, position, press } from "../../ui/primitives.tsx";
import type { WidgetProps } from "../types.ts";
import { weatherCondition, weatherLocationLabel } from "./i18n/format.ts";

export function WeatherWidget({ x, y, width, height, mode }: WidgetProps): ReactNode {
  const { t } = useTranslation("weather");
  const colors = useTheme();
  const show = useDesktop((state) => state.show);
  const forecast = useDesktop((state) => state.status?.weather);
  const showWeather = useDesktop((state) => state.preferences.showWeather);
  if (!showWeather) return null;

  const weather = forecast
    ? [weatherLocationLabel(t, forecast.location), weatherCondition(t, forecast.code), forecast.temperatureC.toFixed(1) + "°C"].filter(Boolean).join(" · ")
    : t("unavailable");
  const align = mode === "overview" ? "center" : "left";
  return (
    <box {...position(x, y, width, height)} onMouseDown={press(() => show("weather"))}>
      <Label width={width} fg={colors.ink} align={align}>
        {weather}
      </Label>
      {height > 1 && forecast?.stale && (
        <Label y={1} width={width} fg={mode === "overview" ? colors.muted : colors.ink} align={align}>
          {t("cachedForecast")}
        </Label>
      )}
    </box>
  );
}
