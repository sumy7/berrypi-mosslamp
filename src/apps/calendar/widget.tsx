import type { TFunction } from "i18next";
import { memo, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useDesktop } from "../../desktop/store.ts";
import { useTheme } from "../../ui/hooks.ts";
import { Button, Label, position, press } from "../../ui/primitives.tsx";
import type { WidgetProps } from "../types.ts";
import { englishMonthName, holidayLabel } from "./i18n/format.ts";
import { holidayCountdown, monthDays, type CalendarDate } from "./model.ts";
import { moveMonth, openCalendar, useCalendar } from "./navigation.ts";

function holidaySummary(t: TFunction<"calendar">, today: CalendarDate) {
  const next = holidayCountdown(today);
  if (!next) return t("widget.noHoliday");
  const name = holidayLabel(t, next.holiday.name);
  if (next.days === 0) return t("widget.holidayToday", { name });
  return t("widget.holidayCountdown", { name, days: next.days });
}

export const CalendarWidget = memo(function CalendarWidget({ x, y, width, height, mode }: WidgetProps): ReactNode {
  const { t, i18n } = useTranslation("calendar");
  const colors = useTheme();
  const today = useDesktop((state) => state.today);
  const monthOffset = useCalendar((state) => state.monthOffset);
  const mondayFirst = useDesktop((state) => state.preferences.weekStart === "monday");
  const summary = holidaySummary(t, today);
  if (mode === "compact") {
    return (
      <Button x={x} y={y} width={width} height={height} fill={colors.button} fg={colors.chromeText} action={() => openCalendar()}>
        {summary}
      </Button>
    );
  }
  const monthStart = new Date(Date.UTC(today.year, today.month - 1 + monthOffset, 1));
  const year = monthStart.getUTCFullYear();
  const month = monthStart.getUTCMonth() + 1;
  const firstWeekday = (monthStart.getUTCDay() + (mondayFirst ? 6 : 0)) % 7;
  const days = monthDays(year, month);
  const contentWidth = width - 2;
  const contentHeight = height - 2;
  const firstColumn = Math.floor((contentWidth - 21) / 2);
  const weekStep = height >= 17 ? 2 : 1;
  const openMonth = () => openCalendar(monthOffset === 0 ? today : { year, month, day: 1 });
  const weekHeader = mondayFirst
    ? t("widget.weekHeader.monday")
    : t("widget.weekHeader.sunday");
  const lastDateRow = 2 + Math.floor((firstWeekday + days - 1) / 7) * weekStep + weekStep - 1;

  return (
    <box {...position(x, y, width, height)} backgroundColor={colors.panel} border borderColor={colors.line} onMouseDown={press(openMonth)}>
      <box {...position(0, 0, contentWidth, contentHeight)} backgroundColor={colors.panel}>
        <Button x={0} y={0} width={3} height={1} fill={colors.button} fg={colors.chromeText} action={() => moveMonth(-1)}>‹</Button>
        <Button x={contentWidth - 3} y={0} width={3} height={1} fill={colors.button} fg={colors.chromeText} action={() => moveMonth(1)}>›</Button>
        <Label x={3} width={contentWidth - 6} fg={colors.accent} align="center">
          {t("widget.monthLabel", { year, month, monthName: englishMonthName(month) })}
        </Label>
        <Label x={firstColumn} y={1} width={21} fg={colors.muted}>{weekHeader}</Label>
        {Array.from({ length: days }, (_, index) => {
          const day = index + 1;
          const slot = firstWeekday + index;
          const isToday = monthOffset === 0 && day === today.day;
          return (
            <box key={day} {...position(firstColumn + slot % 7 * 3, 2 + Math.floor(slot / 7) * weekStep, 3, weekStep)}
              backgroundColor={colors.panel} onMouseDown={press(() => openCalendar({ year, month, day }))}>
              <Label width={2} fg={isToday ? colors.onAccent : colors.ink} bg={isToday ? colors.accent : undefined}>
                {String(day).padStart(2, " ")}
              </Label>
            </box>
          );
        })}
        {lastDateRow < contentHeight - 2 && <>
          <Button x={0} y={contentHeight - 2} width={i18n.resolvedLanguage === "en" ? 12 : 10} height={1} fill={colors.button} fg={colors.chromeText} action={openMonth}>
            {t("widget.calendarButton")}
          </Button>
          {monthOffset !== 0 && <Button x={contentWidth - 8} y={contentHeight - 2} width={8} height={1} fill={colors.button} fg={colors.chromeText} action={() => moveMonth("reset")}>
            {t("widget.currentMonth")}
          </Button>}
        </>}
        <Label y={contentHeight - 1} width={contentWidth} fg={colors.accent} align="center">{summary}</Label>
      </box>
    </box>
  );
});
