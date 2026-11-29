import { useKeyboard, useRenderer, useTerminalDimensions } from "@opentui/react";
import type { i18n as I18n } from "i18next";
import { createElement, useLayoutEffect } from "react";
import { I18nextProvider } from "react-i18next";
import { launcherApps } from "../apps/index.ts";
import { PetSaver, saverBackground } from "../apps/pet/screen.tsx";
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
  const background = view === "pet-saver" ? saverBackground : colors.paper;
  const Screen = launcherApps.find((app) => app.id === view)?.Screen;

  useLayoutEffect(() => {
    renderer.setBackgroundColor(background);
    if (process.env.MOSSLAMP_VTE_HOST === "1") process.stdout.write(`\x1b]11;${background}\x07`);
  }, [renderer, background]);

  useKeyboard(({ name, ctrl }) => {
    if (ctrl && name === "c") quit();
  });

  return (
    <box width="100%" height="100%" backgroundColor={background} overflow="hidden">
      {view === "launcher" && <Launcher {...size} quit={quit} />}
      {Screen && <Screen {...size} />}
      {view === "home" && <Home {...size} />}
      {view === "pet-saver" && <PetSaver {...size} />}
    </box>
  );
}
