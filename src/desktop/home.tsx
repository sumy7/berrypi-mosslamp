import { useTranslation } from "react-i18next";
import { calendarApp, handleCalendarWidgetKey } from "../apps/calendar/index.ts";
import { clockApp } from "../apps/clock/index.ts";
import { petApp } from "../apps/pet/index.ts";
import { systemApp } from "../apps/system/index.ts";
import type { ScreenProps } from "../apps/types.ts";
import { weatherApp } from "../apps/weather/index.ts";
import { useAppKeys, useTheme } from "../ui/hooks.ts";
import { Button, Label, position } from "../ui/primitives.tsx";
import { useDesktop } from "./store.ts";

const { month: CalendarWidget } = calendarApp.widgets;
const { clock: ClockWidget } = clockApp.widgets;
const { pet: PetWidget } = petApp.widgets;
const { weather: WeatherWidget } = weatherApp.widgets;
const { network: NetworkWidget, resources: ResourcesWidget, sampling: SamplingWidget, thermal: ThermalWidget } = systemApp.widgets;

function Footer({ width, height }: ScreenProps) {
  const { t } = useTranslation();
  const colors = useTheme();
  const show = useDesktop((state) => state.show);
  const refresh = useDesktop((state) => state.refresh);
  const segment = Math.floor(width / 2);
  return (
    <box {...position(0, height - 2, width, 2)} backgroundColor={colors.forest}>
      <Button x={1} y={0} width={segment - 2} height={2} fill={colors.button} fg={colors.chromeText} action={() => show("launcher")}>
        {t("home.launcherButton")}
      </Button>
      <Button x={segment + 1} y={0} width={width - segment - 2} height={2} fill={colors.button} fg={colors.chromeText} action={() => { void refresh(); }}>
        {t("common.refresh")}
      </Button>
    </box>
  );
}

function OverviewWidgets({ width, height }: ScreenProps) {
  const colors = useTheme();
  const showWeather = useDesktop((state) => state.preferences.showWeather);
  const panelTop = 3;
  const resourceTop = height - 6;
  const panelHeight = resourceTop - panelTop;
  const calendarWidth = Math.max(23, Math.floor((width - 3) * 0.44));
  const clockWidth = width - calendarWidth - 3;
  const clockHeight = panelHeight - (showWeather ? 3 : 1);
  return (
    <>
      <NetworkWidget x={0} y={1} width={width} height={1} mode="overview" />
      <box {...position(1, panelTop, clockWidth, panelHeight)} backgroundColor={colors.panel} border borderColor={colors.line} />
      <ClockWidget x={2} y={panelTop} width={clockWidth - 2} height={clockHeight} mode="overview" />
      <WeatherWidget x={2} y={resourceTop - 3} width={clockWidth - 2} height={2} mode="overview" />
      <CalendarWidget x={clockWidth + 2} y={panelTop} width={calendarWidth} height={panelHeight} mode="overview" />
      <ResourcesWidget x={1} y={resourceTop + 1} width={width - 2} height={3} mode="overview" />
      <ThermalWidget x={1} y={height - 3} width={width - 2} height={1} mode="overview" />
    </>
  );
}

function CompactWidgets({ width, height }: ScreenProps) {
  const showWeather = useDesktop((state) => state.preferences.showWeather);
  const widgets = [
    { id: "clock", Widget: ClockWidget, rows: 2 },
    ...(showWeather ? [{ id: "weather", Widget: WeatherWidget, rows: 2 }] : []),
    { id: "network", Widget: NetworkWidget, rows: 2 },
    { id: "resources", Widget: ResourcesWidget, rows: 4 },
  ];
  let y = 2;
  return (
    <>
      {height >= 4 && <CalendarWidget x={1} y={1} width={width - 2} height={1} mode="compact" />}
      {widgets.map(({ id, Widget, rows }) => {
        const top = y;
        y += rows;
        const visible = Math.min(rows, height - 2 - top);
        return visible > 0 && <Widget key={id} x={1} y={top} width={width - 2} height={visible} mode="compact" />;
      })}
    </>
  );
}

export function Home({ width, height }: ScreenProps) {
  const { t } = useTranslation();
  const colors = useTheme();
  const show = useDesktop((state) => state.show);
  const showPet = useDesktop((state) => state.preferences.showPet);
  const showWeather = useDesktop((state) => state.preferences.showWeather);
  const overview = width >= 52 && height >= 20;
  const hasFooter = height >= 4 && width >= 36;
  const rightWidth = Math.min(22, Math.floor(width / 2));

  useAppKeys(({ name }) => {
    if (name === "l") show("launcher");
    else if (name === "h") show("clock");
    else if (name === "w" && showWeather) show("weather");
    else return handleCalendarWidgetKey(name);
    return true;
  });

  return (
    <>
      <box {...position(0, 0, width, 1)} backgroundColor={colors.forest}>
        <Label x={1} width={width - rightWidth - 1} fg={colors.chromeText}>{t("home.title")}</Label>
        <SamplingWidget x={width - rightWidth} y={0} width={rightWidth - 1} height={1} mode={overview ? "overview" : "compact"} />
      </box>
      {overview ? <OverviewWidgets width={width} height={height} /> : <CompactWidgets width={width} height={height} />}
      {hasFooter && <Footer width={width} height={height} />}
      {showPet && <PetWidget x={0} y={1} width={width} height={height - (hasFooter ? 3 : 1)}
        mode={overview ? "overview" : "compact"} followCpuLoad />}
    </>
  );
}
