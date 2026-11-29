import { BoxRenderable, TextRenderable, type CliRenderer } from "@opentui/core";
import { colors } from "./theme.ts";

type Actions = { back: () => void };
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
    const top = 1 + Math.floor(row * height / rowCount);
    const bottom = 1 + Math.floor((row + 1) * height / rowCount);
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

export function createColorTest(renderer: CliRenderer, actions: Actions) {
  let parent: BoxRenderable | null = null;
  let screen: BoxRenderable | null = null;
  let width = 0;
  let height = 0;
  let footerHeight = 0;
  let tiles: Tile[] = [];
  let selected = 0;
  let keyboardFocus = false;
  let fullScreen = false;

  function removeScreen() {
    if (!screen) return;
    screen.parent?.remove(screen);
    screen.destroyRecursively();
    screen = null;
  }

  function box(owner: BoxRenderable, { left, top, width, height }: Bounds, backgroundColor: string, tap?: () => void) {
    const node = new BoxRenderable(renderer, {
      position: "absolute",
      left, top, width, height,
      backgroundColor,
      ...(tap && { onMouseDown: (event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        tap();
      } }),
    });
    owner.add(node);
    return node;
  }

  function text(owner: BoxRenderable, left: number, top: number, width: number, content: string,
    fg = colors.chromeText, textAlign: "left" | "center" | "right" = "center") {
    owner.add(new TextRenderable(renderer, {
      position: "absolute", left, top, width, height: 1, content, fg, textAlign,
      wrapMode: "none", selectable: false,
    }));
  }

  function back() {
    if (!fullScreen) {
      actions.back();
      return;
    }
    fullScreen = false;
    draw();
  }

  function showColor(index: number) {
    selected = index;
    fullScreen = true;
    draw();
  }

  function draw() {
    if (!parent) return;
    removeScreen();
    const canvas = box(parent, { left: 0, top: 0, width, height }, fullScreen ? swatches[selected] : colors.paper,
      fullScreen ? back : undefined);
    screen = canvas;
    if (fullScreen) {
      renderer.requestRender();
      return;
    }

    const header = box(canvas, { left: 0, top: 0, width, height: 1 }, colors.forest);
    text(header, 1, 0, Math.max(0, width - 1), "颜色测试", colors.chromeText, "left");
    if (!tiles.length) {
      if (height > 1) text(canvas, 0, 1, width, "请放大终端", colors.ink);
      renderer.requestRender();
      return;
    }
    const hint = width >= 32 ? "点色块全屏 · 再点返回" : "点色块全屏";
    text(header, 10, 0, width - 11, keyboardFocus ? swatches[selected] : hint, colors.chromeText, "right");

    for (const tile of tiles) {
      const hex = swatches[tile.index];
      const swatch = box(canvas, tile, hex, () => {
        keyboardFocus = false;
        showColor(tile.index);
      });
      if (keyboardFocus && tile.index === selected) {
        text(swatch, 0, Math.floor(tile.height / 2), tile.width, "+", markerColor(hex));
      }
    }

    const backButton = box(canvas, { left: 0, top: height - footerHeight, width, height: footerHeight }, colors.active, back);
    text(backButton, 0, Math.floor(footerHeight / 2), width, "[B 返回主页]", colors.onActive);
    renderer.requestRender();
  }

  function move(name: string): boolean {
    if (name === "left" || name === "right") {
      selected = Math.max(0, Math.min(swatches.length - 1, selected + (name === "left" ? -1 : 1)));
    } else if (name === "up" || name === "down") {
      const current = tiles[selected];
      const nextRow = current.row + (name === "up" ? -1 : 1);
      const center = current.left + current.width / 2;
      let distance = Infinity;
      for (const tile of tiles) {
        const offset = Math.abs(tile.left + tile.width / 2 - center);
        if (tile.row === nextRow && offset < distance) {
          distance = offset;
          selected = tile.index;
        }
      }
    } else return false;
    keyboardFocus = true;
    draw();
    return true;
  }

  function unmount() {
    removeScreen();
    parent = null;
  }

  function mount(owner: BoxRenderable, columns: number, rows: number) {
    unmount();
    parent = owner;
    width = columns;
    height = rows;
    footerHeight = height >= 16 ? 4 : 3;
    tiles = width >= 24 && height >= 8 ? paletteTiles(width, height - footerHeight - 1) : [];
    draw();
  }

  function reset() {
    selected = 0;
    keyboardFocus = false;
    fullScreen = false;
    draw();
  }

  function handleKey(name: string): boolean {
    const select = name === "return" || name === "enter" || name === "space";
    if (name === "escape" || name === "b" || (fullScreen && select)) {
      back();
      return true;
    }
    if (fullScreen || !tiles.length) return false;
    if (select) {
      showColor(selected);
      return true;
    }
    return move(name);
  }

  return { mount, unmount, reset, handleKey };
}
