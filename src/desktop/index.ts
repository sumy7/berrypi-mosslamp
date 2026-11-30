import { createCliRenderer } from "@opentui/core";
import { createRoot } from "@opentui/react";
import { createElement } from "react";
import { flushTouchLog } from "../apps/touch/index.ts";
import { createI18n } from "../i18n/index.ts";
import { loadPreferences } from "../preferences.ts";
import { themePalette } from "../ui/theme.ts";
import { App } from "./app.tsx";
import { startDesktop, type DesktopSources } from "./store.ts";

export async function runDesktop(sources?: DesktopSources) {
  const preferences = await loadPreferences();
  const i18n = await createI18n(preferences.locale);
  const renderer = await createCliRenderer({
    backgroundColor: themePalette(preferences.theme).paper,
    consoleMode: "disabled",
    useMouse: true,
    enableMouseMovement: false,
    useKittyKeyboard: null,
    screenMode: "alternate-screen",
    exitOnCtrlC: false,
    exitSignals: [],
    targetFps: 12,
  });
  const root = createRoot(renderer);
  const stopDesktop = startDesktop(preferences, sources);
  let closed = false;

  async function quit() {
    if (closed) return;
    closed = true;
    process.off("SIGINT", quit);
    process.off("SIGTERM", quit);
    const preferencesWrite = stopDesktop();
    root.unmount();
    renderer.destroy();
    await Promise.all([renderer.closed, flushTouchLog(), preferencesWrite]);
  }

  process.once("SIGINT", quit);
  process.once("SIGTERM", quit);
  root.render(createElement(App, { quit, i18n }));
}

if (import.meta.main) await runDesktop();
