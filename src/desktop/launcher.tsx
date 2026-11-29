import { useState } from "react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { ChoiceMenu } from "../ui/choice-menu.tsx";
import { isBackKey, isSelectKey, useAppKeys, useTheme } from "../ui/hooks.ts";
import { Label, position, press } from "../ui/primitives.tsx";
import { EnlargeTerminal, Window } from "../ui/window.tsx";
import { useDesktop } from "./store.ts";

function launcherApps(t: TFunction) {
  return [
    {
      id: "system", shortcut: "d",
      title: t("common.systemDashboard"),
      description: t("launcher.apps.system"),
    },
    {
      id: "touch", shortcut: "t", title: t("launcher.touchTest"),
      description: t("launcher.apps.touch"),
    },
    {
      id: "colors", shortcut: "c", title: t("common.colorTest"),
      description: t("launcher.apps.colors"),
    },
    {
      id: "settings", shortcut: "s", title: t("common.settings"),
      description: t("launcher.apps.settings"),
    },
    {
      id: "calendar", shortcut: "m", title: t("common.calendar"),
      description: t("launcher.apps.calendar"),
    },
    {
      id: "desktop", shortcut: "q", title: t("launcher.exit"),
      description: t("launcher.apps.exit"),
    },
  ] as const;
}

function cardLayout(count: number, columns: number, bodyHeight: number) {
  const across = columns >= 68 ? 3 : 2;
  const rowCount = Math.ceil(count / across);
  const columnGap = columns >= 52 ? 2 : 1;
  const areaHeight = bodyHeight - 1;
  const rowGap = areaHeight >= 3 * rowCount - 1 ? 1 : 0;
  const cardHeight = areaHeight - rowGap * (rowCount - 1);
  return Array.from({ length: count }, (_, index) => {
    const row = Math.floor(index / across);
    const column = index % across;
    const cardsInRow = Math.min(across, count - row * across);
    const cardWidth = columns - 2 - columnGap * (cardsInRow - 1);
    const left = Math.floor(column * cardWidth / cardsInRow);
    const top = Math.floor(row * cardHeight / rowCount);
    return {
      row,
      bounds: position(1 + left + column * columnGap, 1 + top + row * rowGap,
        Math.floor((column + 1) * cardWidth / cardsInRow) - left,
        Math.floor((row + 1) * cardHeight / rowCount) - top),
    };
  });
}

export function Launcher({ width, height, quit }: { width: number; height: number; quit: () => void }) {
  const { t } = useTranslation();
  const colors = useTheme();
  const show = useDesktop((state) => state.show);
  const openCalendar = useDesktop((state) => state.openCalendar);
  const selected = useDesktop((state) => state.launcherSelection);
  const selectLauncher = useDesktop((state) => state.selectLauncher);
  const [confirmExit, setConfirmExit] = useState(false);
  const apps = launcherApps(t);
  const compact = width < 34 || height < 10;
  const cards = compact ? [] : cardLayout(apps.length, width, height - (height < 16 ? 2 : 3));
  const back = () => show("home");

  function launch(index: number) {
    const app = apps[index];
    if (!app) return false;
    selectLauncher(index);
    if (app.id === "desktop") {
      if (!compact) setConfirmExit(true);
    } else if (app.id === "calendar") openCalendar();
    else show(app.id);
    return true;
  }

  useAppKeys(({ name }) => {
    if (confirmExit) return true;
    if (isBackKey(name) || name === "l") { back(); return true; }
    if (isSelectKey(name)) return launch(selected);
    if (/^[1-9]$/.test(name)) return launch(Number(name) - 1);
    const shortcut = apps.findIndex((app) => app.shortcut === name.toLowerCase());
    if (shortcut !== -1) return launch(shortcut);

    const current = cards[selected];
    if (!current) return false;
    if (name === "left" || name === "right") {
      const next = selected + (name === "left" ? -1 : 1);
      if (cards[next]?.row === current.row) selectLauncher(next);
    } else if (name === "up" || name === "down") {
      const row = current.row + (name === "up" ? -1 : 1);
      const center = current.bounds.left + current.bounds.width / 2;
      let nearest = Infinity;
      let next = selected;
      for (const [index, card] of cards.entries()) {
        if (card.row !== row) continue;
        const distance = Math.abs(card.bounds.left + card.bounds.width / 2 - center);
        if (distance < nearest) {
          nearest = distance;
          next = index;
        }
      }
      selectLauncher(next);
    } else return false;
    return true;
  });

  return (
    <Window width={width} height={height} title={t("launcher.title")} back={back}
      overlay={confirmExit && <ChoiceMenu width={width} height={height}
        title={t("launcher.confirmExit")}
        items={[{ label: t("common.cancel") }, { label: apps[5].title }]}
        selected={0} cancel={() => setConfirmExit(false)} select={(index) => {
          setConfirmExit(false);
          if (index === 1) quit();
        }} />}>
      {() => compact ? <EnlargeTerminal width={width} /> : cards.map(({ bounds }, index) => {
        const app = apps[index];
        const active = index === selected;
        const showDescription = width >= 52 && bounds.height >= 4;
        const showKey = bounds.height >= 2;
        const firstLine = Math.floor((bounds.height - 1 - Number(showKey) - Number(showDescription)) / 2);
        const descriptionColor = active ? colors.subtleActive : colors.muted;
        return (
          <box key={app.id} id={"launcher-" + app.id} {...bounds}
            backgroundColor={active ? colors.active : colors.marker} onMouseDown={press(() => launch(index))}>
            <Label y={firstLine} width={bounds.width} fg={active ? colors.onActive : colors.ink} align="center">{app.title}</Label>
            {showDescription && <Label x={1} y={firstLine + 1} width={bounds.width - 2} fg={descriptionColor} align="center">{app.description}</Label>}
            {showKey && <Label y={firstLine + 1 + Number(showDescription)} width={bounds.width} fg={descriptionColor} align="center">
              {`[${index + 1} · ${app.shortcut.toUpperCase()}]`}
            </Label>}
          </box>
        );
      })}
    </Window>
  );
}
