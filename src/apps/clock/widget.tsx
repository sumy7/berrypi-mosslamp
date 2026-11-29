import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useDesktop } from "../../desktop/store.ts";
import { resolveLocale } from "../../i18n/locales.ts";
import { useTheme } from "../../ui/hooks.ts";
import { Label } from "../../ui/primitives.tsx";
import { lunarLabels } from "../calendar/i18n/format.ts";
import type { WidgetProps } from "../types.ts";
import { clockFace, clockParts, formatDateLine, secondsFace } from "./clock.ts";

export function ClockWidget({ x, y, width, height, mode }: WidgetProps): ReactNode {
  const { t, i18n } = useTranslation("clock");
  const { t: calendarText } = useTranslation("calendar");
  const colors = useTheme();
  const now = useDesktop((state) => state.now);
  const today = useDesktop((state) => state.today);
  const clockFormat = useDesktop((state) => state.preferences.clockFormat);
  const showSeconds = useDesktop((state) => state.preferences.showSeconds);
  const locale = resolveLocale(i18n.resolvedLanguage);
  const { hour, minute, second, dayPeriod } = clockParts(now, locale, clockFormat);
  const dateLabel = formatDateLine(now, locale, t);
  const lunar = lunarLabels(calendarText, locale, today);
  const lunarLabel = lunar ? calendarText("widget.lunarDate", { date: lunar.label }) : "";

  if (mode === "compact") {
    const time = showSeconds ? `${hour}:${minute}:${second}` : `${hour}:${minute}`;
    return (
      <>
        <Label x={x} y={y} width={width} fg={colors.accent}>{[dayPeriod, time, dateLabel].filter(Boolean).join("  ")}</Label>
        {height > 1 && <Label x={x} y={y + 1} width={width} fg={colors.ink}>{lunarLabel}</Label>}
      </>
    );
  }

  const clockY = y + Math.max(2, Math.floor((height - 8) / 2));
  const clockStart = x + Math.floor((width - (showSeconds ? 25 : 17)) / 2);
  return (
    <>
      <Label x={x} y={y + 1} width={width} fg={colors.muted} align="center">{dateLabel}</Label>
      <Label x={clockStart} y={clockY} width={17} height={5} fg={colors.accent}>{clockFace(hour, minute)}</Label>
      {showSeconds && <Label x={clockStart + 18} y={clockY + 2} width={7} height={3} fg={colors.accent}>{secondsFace(second)}</Label>}
      <Label x={x} y={clockY + 5} width={width} fg={colors.muted} align="center">
        {[dayPeriod, lunarLabel].filter(Boolean).join(" · ")}
      </Label>
    </>
  );
}
