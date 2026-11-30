import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useDesktop } from "../../desktop/store.ts";
import { resolveLocale } from "../../i18n/locales.ts";
import { useTheme } from "../../ui/hooks.ts";
import { Label, position, press } from "../../ui/primitives.tsx";
import { lunarLabels } from "../calendar/i18n/format.ts";
import type { WidgetProps } from "../types.ts";
import { clockFace, clockParts, formatDateLine, secondsFace } from "./clock.ts";

export function ClockWidget({ x, y, width, height, mode }: WidgetProps): ReactNode {
  const { t, i18n } = useTranslation("clock");
  const { t: calendarText } = useTranslation("calendar");
  const colors = useTheme();
  const now = useDesktop((state) => state.now);
  const today = useDesktop((state) => state.today);
  const show = useDesktop((state) => state.show);
  const clockFormat = useDesktop((state) => state.preferences.clockFormat);
  const showSeconds = useDesktop((state) => state.preferences.showSeconds);
  const locale = resolveLocale(i18n.resolvedLanguage);
  const { hour, minute, second, dayPeriod } = clockParts(now, locale, clockFormat);
  const dateLabel = formatDateLine(now, locale, t);
  const lunar = lunarLabels(calendarText, locale, today);
  const lunarLabel = lunar ? calendarText("widget.lunarDate", { date: lunar.label }) : "";
  const bounds = position(x, y, width, height);
  const open = press(() => show("clock"));

  if (mode === "compact") {
    const time = showSeconds ? `${hour}:${minute}:${second}` : `${hour}:${minute}`;
    return (
      <box {...bounds} onMouseDown={open}>
        <Label width={width} fg={colors.accent}>{[dayPeriod, time, dateLabel].filter(Boolean).join("  ")}</Label>
        {height > 1 && <Label y={1} width={width} fg={colors.ink}>{lunarLabel}</Label>}
      </box>
    );
  }

  const clockY = Math.max(2, Math.floor((height - 5) / 2));
  const secondsStart = width >= 25 ? 18 : 17;
  const clockStart = Math.floor((width - (showSeconds ? secondsStart + 7 : 17)) / 2);
  return (
    <box {...bounds} onMouseDown={open}>
      <Label y={1} width={width} fg={colors.muted} align="center">{dateLabel}</Label>
      <Label x={clockStart} y={clockY} width={17} height={5} fg={colors.accent}>{clockFace(hour, minute)}</Label>
      {showSeconds && <Label x={clockStart + secondsStart} y={clockY + 2} width={7} height={3} fg={colors.accent}>{secondsFace(second)}</Label>}
      <Label y={clockY + 5} width={width} fg={colors.muted} align="center">
        {[dayPeriod, lunarLabel].filter(Boolean).join(" · ")}
      </Label>
    </box>
  );
}
