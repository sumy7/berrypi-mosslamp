import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useDesktop } from "../../desktop/store.ts";
import { resolveLocale } from "../../i18n/locales.ts";
import { isBackKey, useAppKeys, useTheme } from "../../ui/hooks.ts";
import { Label } from "../../ui/primitives.tsx";
import { Window } from "../../ui/window.tsx";
import { lunarLabels } from "../calendar/i18n/format.ts";
import type { ScreenProps } from "../types.ts";
import { clockFace, clockParts, clockTimeZone, secondsFace } from "./clock.ts";

export function ClockApp({ width, height }: ScreenProps) {
  const { t, i18n } = useTranslation("clock");
  const { t: calendarText } = useTranslation("calendar");
  const colors = useTheme();
  const now = useDesktop((state) => state.now);
  const today = useDesktop((state) => state.today);
  const clockFormat = useDesktop((state) => state.preferences.clockFormat);
  const showSeconds = useDesktop((state) => state.preferences.showSeconds);
  const show = useDesktop((state) => state.show);
  const updatePreferences = useDesktop((state) => state.updatePreferences);
  const locale = resolveLocale(i18n.resolvedLanguage);
  const dateFormat = useMemo(() => new Intl.DateTimeFormat(locale, { dateStyle: "full", timeZone: clockTimeZone }), [locale]);
  const { hour, minute, second, dayPeriod } = clockParts(now, locale, clockFormat);
  const lunar = lunarLabels(calendarText, locale, today);
  const lunarLabel = lunar ? calendarText("widget.lunarDate", { date: lunar.label }) : "";

  const back = () => show("home");
  const toggleFormat = () => updatePreferences({ clockFormat: clockFormat === "24h" ? "12h" : "24h" });
  const toggleSeconds = () => updatePreferences({ showSeconds: !showSeconds });

  useAppKeys(({ name }) => {
    if (isBackKey(name)) back();
    else if (name === "f") toggleFormat();
    else if (name === "s") toggleSeconds();
    else return false;
    return true;
  });

  return (
    <Window width={width} height={height} title={t("title")} back={back}
      menu={[
        { label: clockFormat === "24h" ? t("use12h") : t("use24h"), action: toggleFormat },
        { label: showSeconds ? t("hideSeconds") : t("showSeconds"), action: toggleSeconds },
      ]}>
      {({ height: bodyHeight }) => {
        const large = width >= 27 && bodyHeight >= 10;
        const time = showSeconds ? `${hour}:${minute}:${second}` : `${hour}:${minute}`;
        const details = [
          large ? dayPeriod : "",
          dateFormat.format(now),
          lunarLabel,
          clockTimeZone,
        ].filter(Boolean);
        const faceHeight = large ? 5 : 1;
        const y = Math.max(0, Math.floor((bodyHeight - faceHeight - details.length - 1) / 2));
        const x = Math.floor((width - (showSeconds ? 25 : 17)) / 2);

        return (
          <>
            {large ? <>
              <Label x={x} y={y} width={17} height={5} fg={colors.accent}>{clockFace(hour, minute)}</Label>
              {showSeconds && <Label x={x + 18} y={y + 2} width={7} height={3} fg={colors.accent}>{secondsFace(second)}</Label>}
            </> : <Label y={y} width={width} fg={colors.accent} align="center">{[dayPeriod, time].filter(Boolean).join(" ")}</Label>}
            {details.map((detail, index) => (
              <Label key={detail} y={y + faceHeight + index + Number(large)} width={width}
                fg={index === 0 ? colors.ink : colors.muted} align="center">{detail}</Label>
            ))}
          </>
        );
      }}
    </Window>
  );
}
