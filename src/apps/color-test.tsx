import { useState } from "react";
import { useDesktop } from "../desktop/store.ts";
import { tr } from "../i18n/index.ts";
import { isBackKey, isSelectKey, useAppKeys, useTheme } from "../ui/hooks.ts";
import { Label, position, press } from "../ui/primitives.tsx";
import { EnlargeTerminal, Window } from "../ui/window.tsx";

type Bounds = { left: number; top: number; width: number; height: number };
type Tile = Bounds & { index: number; row: number };

const swatches = [
  "#FF0000", "#D7005F", "#D75F87", "#FF00FF", "#FFD7FF", "#FF8000", "#FFAF00",
  "#FFD700", "#FFFF00", "#FFFFD7", "#D7AF87", "#87FF00", "#5FD700", "#00FF00",
  "#87FF87", "#005F00", "#5FFFD7", "#00FFFF", "#5FFFFF", "#AFFFFF", "#87D7FF", "#0087FF",
  "#87AFFF", "#AFAFFF", "#0000FF", "#AF87FF", "#102336", "#172635", "#261634",
  "#29212A", "#21160E", "#101A12", "#000000", "#404040", "#808080", "#BFBFBF", "#FFFFFF",
];

function paletteTiles(width: number, height: number): Tile[] {
  const columns = Math.max(5, Math.min(8, Math.floor(width / 6)));
  const rowCount = Math.min(height, Math.ceil(swatches.length / columns));
  const tiles: Tile[] = [];
  for (let row = 0; row < rowCount; row++) {
    const start = Math.floor(row * swatches.length / rowCount);
    const count = Math.floor((row + 1) * swatches.length / rowCount) - start;
    const top = Math.floor(row * height / rowCount);
    const bottom = Math.floor((row + 1) * height / rowCount);
    for (let column = 0; column < count; column++) {
      const left = Math.floor(column * width / count);
      const right = Math.floor((column + 1) * width / count);
      tiles.push({ index: start + column, row, left, top, width: right - left, height: bottom - top });
    }
  }
  return tiles;
}

function markerColor(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((index) => {
    const channel = Number.parseInt(hex.slice(index, index + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b >= 0.179 ? "#000000" : "#FFFFFF";
}

export function ColorTest({ width, height }: { width: number; height: number }) {
  const colors = useTheme();
  const show = useDesktop((state) => state.show);
  const [selected, setSelected] = useState(0);
  const [keyboardFocus, setKeyboardFocus] = useState(false);
  const [fullScreen, setFullScreen] = useState(false);
  const menuRows = height >= 16 ? 4 : 3;
  const canShowPalette = width >= 24 && height >= 8;
  const tiles = canShowPalette ? paletteTiles(width, height - menuRows - 1) : [];

  function back() {
    if (fullScreen) setFullScreen(false);
    else show("home");
  }

  function showColor(index: number) {
    setSelected(index);
    setFullScreen(true);
  }

  useAppKeys(({ name }) => {
    if (isBackKey(name) || (fullScreen && isSelectKey(name))) back();
    else if (fullScreen || !tiles.length) return false;
    else if (isSelectKey(name)) showColor(selected);
    else if (name === "left" || name === "right") {
      setSelected(Math.max(0, Math.min(swatches.length - 1, selected + (name === "left" ? -1 : 1))));
      setKeyboardFocus(true);
    } else if (name === "up" || name === "down") {
      const current = tiles[selected];
      const nextRow = current.row + (name === "up" ? -1 : 1);
      const center = current.left + current.width / 2;
      let nearest = Infinity;
      let next = selected;
      for (const tile of tiles) {
        const distance = Math.abs(tile.left + tile.width / 2 - center);
        if (tile.row === nextRow && distance < nearest) {
          nearest = distance;
          next = tile.index;
        }
      }
      setSelected(next);
      setKeyboardFocus(true);
    } else return false;
    return true;
  });

  if (fullScreen) {
    return <box {...position(0, 0, width, height)} backgroundColor={swatches[selected]} onMouseDown={press(back)} />;
  }

  const hint = width >= 40
    ? tr("点色块全屏 · 再点返回", "Tap to fill · tap to return", "點選色塊全螢幕 · 再點返回", "色をタップして全画面表示 · 再タップで戻る")
    : tr("点色块全屏", "Tap a swatch", "點選色塊全螢幕", "色をタップして全画面表示");

  return (
    <Window width={width} height={height} title={tr("颜色测试", "Color Test", "色彩測試", "色表示テスト")}
      status={keyboardFocus ? swatches[selected] : hint} back={back} menuRows={menuRows}>
      {() => !tiles.length ? <EnlargeTerminal width={width} /> : tiles.map((tile) => {
        const hex = swatches[tile.index];
        return (
          <box key={hex} {...position(tile.left, tile.top, tile.width, tile.height)} backgroundColor={hex}
            onMouseDown={press(() => { setKeyboardFocus(false); showColor(tile.index); })}>
            {keyboardFocus && tile.index === selected && (
              <Label y={Math.floor(tile.height / 2)} width={tile.width} fg={markerColor(hex)} align="center">+</Label>
            )}
          </box>
        );
      })}
    </Window>
  );
}
