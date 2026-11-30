import type { ScrollBoxRenderable } from "@opentui/core";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { useDesktop } from "../../desktop/store.ts";
import { resolveLocale } from "../../i18n/locales.ts";
import { isBackKey, useAppKeys, useTheme } from "../../ui/hooks.ts";
import { clipText, position, ScrollList } from "../../ui/primitives.tsx";
import { EnlargeTerminal, Window } from "../../ui/window.tsx";
import type { ScreenProps } from "../types.ts";
import { weatherCondition, weatherLocationLabel } from "./i18n/format.ts";

const weatherAttribution = "https://open-meteo.com/en/licence";

export function WeatherApp({ width, height }: ScreenProps) {
  const { t, i18n } = useTranslation("weather");
  const colors = useTheme();
  const weather = useDesktop((state) => state.status?.weather);
  const show = useDesktop((state) => state.show);
  const scroll = useRef<ScrollBoxRenderable>(null);
  const back = () => show("home");

  useAppKeys(({ name }) => {
    if (isBackKey(name)) back();
    else if (name === "up") scroll.current?.scrollBy(-1);
    else if (name === "down") scroll.current?.scrollBy(1);
    else if (name === "pageup") scroll.current?.scrollBy(-1, "viewport");
    else if (name === "pagedown") scroll.current?.scrollBy(1, "viewport");
    else return false;
    return true;
  });

  const locale = resolveLocale(i18n.resolvedLanguage);
  const panelWidth = Math.min(width, 58);
  const textWidth = panelWidth - 4;
  const rows: { id: string; text: string; fg: string; href?: string }[] = [];
  if (weather) {
    const location = weatherLocationLabel(t, weather.location);
    const reading = [weather.temperatureC.toFixed(1) + "°C", weatherCondition(t, weather.code)].filter(Boolean).join(" · ");
    const observed = new Date(Date.parse(weather.observedAt) + weather.utcOffsetSeconds * 1000);
    const time = new Intl.DateTimeFormat(locale, { timeZone: "UTC", hour: "2-digit", minute: "2-digit" }).format(observed);
    const date = new Intl.DateTimeFormat(locale, { timeZone: "UTC", weekday: "short", month: "numeric", day: "numeric" });
    rows.push(
      { id: "location", text: location, fg: colors.accent },
      { id: "reading", text: reading, fg: colors.ink },
      { id: "time", text: t("observedAt", { time }), fg: colors.muted },
    );
    if (weather.stale) rows.push({ id: "cached", text: t("cachedForecast"), fg: colors.alert });
    rows.push({ id: "space", text: "", fg: colors.ink }, { id: "forecast", text: t("forecastTitle"), fg: colors.accent });
    for (const day of weather.daily) {
      const range = `${Math.round(day.lowC)}°C / ${Math.round(day.highC)}°C`;
      const summary = `${date.format(new Date(day.date))} · ${range}`;
      const condition = weatherCondition(t, day.code);
      const details = condition ? `${summary} · ${condition}` : summary;
      if (condition && Bun.stringWidth(details) > textWidth) {
        rows.push({ id: day.date, text: summary, fg: colors.ink });
        rows.push({ id: `${day.date}-condition`, text: `  ${condition}`, fg: colors.muted });
      } else {
        rows.push({ id: day.date, text: details, fg: colors.ink });
      }
    }
    if (!weather.daily.length) rows.push({ id: "no-forecast", text: t("forecastUnavailable"), fg: colors.muted });
    rows.push({ id: "source", text: t("attribution"), fg: colors.muted, href: weatherAttribution });
  } else {
    rows.push({ id: "unavailable", text: t("unavailable"), fg: colors.ink });
  }

  return (
    <Window width={width} height={height} title={t("title")} back={back}>
      {({ height: bodyHeight }) => panelWidth < 24 ? <EnlargeTerminal width={width} /> : (
        <ScrollList ref={scroll} {...position(Math.floor((width - panelWidth) / 2), 0, panelWidth, bodyHeight)}
          backgroundColor={colors.panel} barWidth={2} track={colors.track} thumb={colors.active} gutter={1}>
          {rows.map(({ id, text, fg, href }) => (
            <text key={id} width="100%" height={1} flexShrink={0} fg={fg} wrapMode="none" selectable={false}>
              {href ? <a href={href}>{clipText(text, textWidth)}</a> : clipText(text, textWidth)}
            </text>
          ))}
        </ScrollList>
      )}
    </Window>
  );
}
