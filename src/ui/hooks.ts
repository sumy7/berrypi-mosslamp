import type { KeyEvent } from "@opentui/core";
import { flushSync, useKeyboard } from "@opentui/react";
import { useDesktop } from "../desktop/store.ts";
import { themePalette } from "./theme.ts";

export function useTheme() {
  return useDesktop((state) => themePalette(state.preferences.theme));
}

export function useAppKeys(handle: (key: KeyEvent) => boolean) {
  const refresh = useDesktop((state) => state.refresh);
  useKeyboard((key) => {
    if (key.ctrl && key.name === "c") return;
    flushSync(() => {
      if (!handle(key) && key.name === "r") void refresh();
    });
  });
}

export function isSelectKey(name: string) {
  return name === "enter" || name === "return" || name === "space";
}

export function isBackKey(name: string) {
  return name === "escape" || name === "b";
}
