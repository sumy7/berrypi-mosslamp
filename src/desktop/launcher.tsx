import { useState } from "react";
import { tr } from "../i18n/index.ts";
import { ChoiceMenu } from "../ui/choice-menu.tsx";
import { isBackKey, isSelectKey, useAppKeys, useTheme } from "../ui/hooks.ts";
import { Label, position, press } from "../ui/primitives.tsx";
import { EnlargeTerminal, Window } from "../ui/window.tsx";
import { useDesktop } from "./store.ts";

function launcherApps() {
  return [
    {
      id: "system", shortcut: "d",
      title: tr("系统监控", "System Dashboard", "系統監控", "システム監視"),
      description: tr("CPU、内存、存储和网络", "CPU, memory, disk and network", "CPU、記憶體、儲存與網路", "CPU・メモリ・ストレージ・ネットワーク"),
    },
    {
      id: "touch", shortcut: "t", title: tr("触控测试", "Touch Test", "觸控測試", "タッチテスト"),
      description: tr("五点落点检测", "Five-point touch test", "五點觸控檢測", "5か所のタッチ位置を測定"),
    },
    {
      id: "colors", shortcut: "c", title: tr("颜色测试", "Color Test", "色彩測試", "色表示テスト"),
      description: tr("调色盘和全屏纯色", "Palette and full-screen swatches", "調色盤和全螢幕純色", "カラーパレットと全画面の単色表示"),
    },
    {
      id: "settings", shortcut: "s", title: tr("设置", "Settings", "設定", "設定"),
      description: tr("主题、时钟和天气", "Language, themes and preferences", "主題、時鐘和天氣", "テーマ・時計・天気"),
    },
    {
      id: "calendar", shortcut: "m", title: tr("日历", "Calendar", "日曆", "カレンダー"),
      description: tr("农历、节假日和年度进度", "Lunar dates and holidays", "農曆、節假日和年度進度", "旧暦・休日・年の経過"),
    },
    {
      id: "desktop", shortcut: "q", title: tr("回到桌面", "Exit to Desktop", "回到桌面", "デスクトップに戻る"),
      description: tr("关闭苔灯全屏", "Close Mosslamp", "關閉苔燈全螢幕", "Mosslampを終了"),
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
  const colors = useTheme();
  const show = useDesktop((state) => state.show);
  const openCalendar = useDesktop((state) => state.openCalendar);
  const selected = useDesktop((state) => state.launcherSelection);
  const selectLauncher = useDesktop((state) => state.selectLauncher);
  const [confirmExit, setConfirmExit] = useState(false);
  const apps = launcherApps();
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
    <Window width={width} height={height} title={tr("启动器", "Launcher", "啟動器", "ランチャー")} back={back}
      overlay={confirmExit && <ChoiceMenu width={width} height={height}
        title={tr("关闭苔灯并回到桌面？", "Close Mosslamp and exit?", "關閉苔燈並回到桌面？", "デスクトップに戻りますか？")}
        items={[{ label: tr("取消", "Cancel", "取消", "キャンセル") }, { label: apps[5].title }]}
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
