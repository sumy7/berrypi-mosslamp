import { useKeyboard, useRenderer, useTerminalDimensions } from "@opentui/react";
import type { i18n as I18n } from "i18next";
import { createElement, useLayoutEffect } from "react";
import { I18nextProvider } from "react-i18next";
import { CalendarApp } from "../apps/calendar-app.tsx";
import { ColorTest } from "../apps/color-test.tsx";
import { SettingsApp } from "../apps/settings-app.tsx";
import { SystemDashboard } from "../apps/system-dashboard.tsx";
import { TouchTest } from "../apps/touch-test.tsx";
import { useTheme } from "../ui/hooks.ts";
import { Home } from "./home.tsx";
import { Launcher } from "./launcher.tsx";
import { useDesktop } from "./store.ts";

export function App({ quit, i18n }: { quit: () => void; i18n: I18n }) {
  const locale = useDesktop((state) => state.preferences.locale);
  useLayoutEffect(() => {
    if (i18n.language !== locale) void i18n.changeLanguage(locale);
  }, [i18n, locale]);

  return createElement(I18nextProvider, { i18n }, <Desktop quit={quit} />);
}

function Desktop({ quit }: { quit: () => void }) {
  const renderer = useRenderer();
  const size = useTerminalDimensions();
  const colors = useTheme();
  const view = useDesktop((state) => state.view);

  useLayoutEffect(() => {
    renderer.setBackgroundColor(colors.paper);
    if (process.env.MOSSLAMP_VTE_HOST === "1") process.stdout.write(`\x1b]11;${colors.paper}\x07`);
  }, [renderer, colors.paper]);

  useKeyboard(({ name, ctrl }) => {
    if (ctrl && name === "c") quit();
  });

  return (
    <box width="100%" height="100%" backgroundColor={colors.paper} overflow="hidden">
      {view === "launcher" && <Launcher {...size} quit={quit} />}
      {view === "calendar" && <CalendarApp {...size} />}
      {view === "colors" && <ColorTest {...size} />}
      {view === "settings" && <SettingsApp {...size} />}
      {view === "system" && <SystemDashboard {...size} />}
      {view === "touch" && <TouchTest {...size} />}
      {view === "home" && <Home {...size} />}
    </box>
  );
}
