import { BoxRenderable, TextRenderable, type CliRenderer, type MouseEvent } from "@opentui/core";
import { commonColors, systemPiThemes } from "./color-palettes.ts";

type Actions = { back: () => void; quit: () => void };
type Swatch = { readonly name: string; readonly hex: string };
type Bounds = { left: number; top: number; width: number; height: number };

const palette = {
  paper: "#F1F0E2",
  forest: "#153A2A",
  accent: "#176341",
  ink: "#162D23",
  marker: "#E0EDDC",
};

function clip(value: string, width: number): string {
  if (width <= 0) return "";
  if (Bun.stringWidth(value) <= width) return value;
  let result = "";
  for (const character of value) {
    if (Bun.stringWidth(result + character + "…") > width) break;
    result += character;
  }
  return result + "…";
}

function rgb(value: string): string {
  const hex = value.replace(/^#/, "");
  if (/^[\da-f]{6}$/i.test(hex)) return "#" + hex.toUpperCase();
  if (/^[\da-f]{3}$/i.test(hex)) {
    return "#" + [...hex].map(character => character.repeat(2)).join("").toUpperCase();
  }
  return palette.paper;
}

function contrast(hex: string): string {
  const channels = [1, 3, 5].map((offset) => {
    const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  return luminance >= 0.179 ? "#000000" : "#FFFFFF";
}

function position({ left, top, width, height }: Bounds) {
  return { position: "absolute" as const, left, top, width, height };
}

export function createColorTest(renderer: CliRenderer, actions: Actions) {
  let parent: BoxRenderable | null = null;
  let screen: BoxRenderable | null = null;
  let width = 0;
  let height = 0;
  let tab: 0 | 1 = 0;
  let chosenColor = 0;
  let chosenTheme = 0;
  let themeIndex: number | null = null;
  const themeSelections = new Map<number, number>();
  let fill: string | null = null;

  function removeScreen() {
    if (!screen) return;
    screen.parent?.remove(screen);
    screen.destroyRecursively();
    screen = null;
  }

  function box(owner: BoxRenderable, bounds: Bounds, backgroundColor: string, tap?: () => void) {
    const renderable = new BoxRenderable(renderer, {
      ...position(bounds),
      backgroundColor,
      ...(tap ? { onMouseDown: (event: MouseEvent) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        tap();
      } } : {}),
    });
    owner.add(renderable);
    return renderable;
  }

  function text(owner: BoxRenderable, left: number, top: number, width: number,
    content: string, fg: string, textAlign: "left" | "center" | "right" = "center") {
    if (width <= 0) return;
    owner.add(new TextRenderable(renderer, {
      ...position({ left, top, width, height: 1 }),
      content: clip(content, width),
      fg,
      textAlign,
      wrapMode: "none",
      selectable: false,
    }));
  }

  function button(owner: BoxRenderable, bounds: Bounds, label: string, bg: string, fg: string, tap: () => void) {
    const renderable = box(owner, bounds, bg, tap);
    text(renderable, 0, Math.floor((bounds.height - 1) / 2), bounds.width, label, fg);
  }

  function themeSwatches(): Swatch[] {
    if (themeIndex == null) return [];
    const theme = systemPiThemes[themeIndex];
    const background = rgb(theme.background);
    return [
      { name: "主题背景", hex: background },
      ...theme.colors.filter(({ hex }) => rgb(hex) !== background),
    ];
  }

  function setTab(next: 0 | 1) {
    tab = next;
    themeIndex = null;
    draw();
  }

  function activate(index: number) {
    if (tab === 0) {
      if (!commonColors[index]) return;
      chosenColor = index;
      fill = rgb(commonColors[index].hex);
    } else if (themeIndex == null) {
      if (!systemPiThemes[index]) return;
      chosenTheme = index;
      themeIndex = index;
    } else {
      const swatch = themeSwatches()[index];
      if (!swatch) return;
      themeSelections.set(themeIndex, index);
      fill = rgb(swatch.hex);
    }
    draw();
  }

  function back() {
    if (fill !== null) fill = null;
    else if (themeIndex !== null) themeIndex = null;
    else {
      actions.back();
      return;
    }
    draw();
  }

  function columns(count: number) {
    return Math.min(count, count <= 6 ? 3 : 4);
  }

  function grid(count: number, drawTile: (index: number, bounds: Bounds) => void, top = 3) {
    if (count === 0) return;
    const cols = columns(count);
    const rows = Math.ceil(count / cols);
    const available = height - 2 - top;
    for (let index = 0; index < count; index++) {
      const row = Math.floor(index / cols);
      const col = index % cols;
      const left = 1 + Math.floor(col * (width - 2) / cols);
      const cellTop = top + Math.floor(row * available / rows);
      const right = 1 + Math.floor((col + 1) * (width - 2) / cols);
      const bottom = top + Math.floor((row + 1) * available / rows);
      const cellWidth = right - left - (col < cols - 1 ? 1 : 0);
      const cellHeight = bottom - cellTop - (bottom - cellTop > 3 && row < rows - 1 ? 1 : 0);
      if (cellWidth > 0 && cellHeight > 0) {
        drawTile(index, { left, top: cellTop, width: cellWidth, height: cellHeight });
      }
    }
  }

  function drawSwatches(owner: BoxRenderable, swatches: readonly Swatch[], selected: number, top = 3) {
    grid(swatches.length, (index, bounds) => {
      const { name, hex: code } = swatches[index];
      const hex = rgb(code);
      const fg = contrast(hex);
      const tile = box(owner, bounds, hex, () => activate(index));
      const showHex = bounds.width >= 7 && bounds.height >= 2;
      const row = Math.max(0, Math.floor((bounds.height - (showHex ? 2 : 1)) / 2));
      text(tile, 0, row, bounds.width, (selected === index ? "› " : "") + name, fg);
      if (showHex) text(tile, 0, row + 1, bounds.width, hex, fg);
    }, top);
  }

  function drawThemes(owner: BoxRenderable) {
    grid(systemPiThemes.length, (index, bounds) => {
      const theme = systemPiThemes[index];
      const bg = rgb(theme.background);
      const tile = box(owner, bounds, bg, () => activate(index));
      const samples = theme.colors.slice(0, 6);
      const inner = bounds.width - 2;
      const stripHeight = bounds.height >= 5 ? 2 : 1;
      const showSamples = bounds.height >= 2 && inner >= samples.length;
      const titleHeight = bounds.height - (showSamples ? stripHeight : 0);
      const split = theme.name.lastIndexOf(" ");
      const names = Bun.stringWidth(theme.name) > bounds.width && titleHeight >= 2 && split > 0
        ? [theme.name.slice(0, split), theme.name.slice(split + 1)]
        : [theme.name];
      if (index === chosenTheme) {
        const markerLine = names.findIndex((name) => Bun.stringWidth("› " + name) <= bounds.width);
        const row = Math.max(0, markerLine);
        names[row] = "› " + names[row];
      }
      for (const [row, name] of names.entries()) {
        text(tile, 0, Math.floor((titleHeight - names.length) / 2) + row, bounds.width, name, contrast(bg));
      }
      if (!showSamples) return;
      for (const [sampleIndex, swatch] of samples.entries()) {
        const left = 1 + Math.floor(sampleIndex * inner / samples.length);
        const right = 1 + Math.floor((sampleIndex + 1) * inner / samples.length);
        box(tile, { left, top: bounds.height - stripHeight, width: right - left, height: stripHeight }, rgb(swatch.hex));
      }
    });
  }

  function drawThemeDetail(owner: BoxRenderable, index: number) {
    let gridTop = 3;
    if (width >= 52 && height >= 14) {
      const theme = systemPiThemes[index];
      const bg = rgb(theme.background);
      const preview = box(owner, { left: 1, top: 3, width: width - 2, height: 2 }, bg);
      const samples = theme.colors.slice(0, 4);
      const firstSample = 11;
      const sampleWidth = Math.floor((width - 3 - firstSample) / Math.max(1, samples.length));
      text(preview, 1, 0, 9, "文字示例", contrast(bg), "left");
      for (const [position, swatch] of samples.entries()) {
        text(preview, firstSample + position * sampleWidth, 0, sampleWidth, swatch.name, rgb(swatch.hex), "left");
      }
      gridTop = 6;
    }
    drawSwatches(owner, themeSwatches(), themeSelections.get(index) ?? 0, gridTop);
  }

  function draw() {
    if (!parent) return;
    removeScreen();
    const canvas = box(parent, { left: 0, top: 0, width, height }, fill ?? palette.paper,
      fill !== null ? back : undefined);
    screen = canvas;
    if (fill !== null) {
      renderer.requestRender();
      return;
    }

    const header = box(canvas, { left: 0, top: 0, width, height: 1 }, palette.forest);
    text(header, 1, 0, width - 1, "颜色测试", palette.paper, "left");
    if (width >= 31) {
      const message = themeIndex !== null ? systemPiThemes[themeIndex].name :
        tab === 0 ? "点色块铺满 · 点屏返回" : "点主题看配色";
      text(header, 11, 0, width - 12, message, palette.paper, "right");
    }
    if (width < 24 || height < 9) {
      text(canvas, 1, 2, width - 2, "请放大终端", palette.ink, "left");
      renderer.requestRender();
      return;
    }

    const half = Math.floor(width / 2);
    button(canvas, { left: 0, top: 1, width: half, height: 2 },
      "1 常用色", tab === 0 ? palette.accent : palette.marker,
      tab === 0 ? palette.paper : palette.ink, () => setTab(0));
    button(canvas, { left: half, top: 1, width: width - half, height: 2 },
      width >= 30 ? "2 SystemPi 主题" : "2 主题",
      tab === 1 ? palette.accent : palette.marker,
      tab === 1 ? palette.paper : palette.ink, () => setTab(1));

    if (tab === 0) drawSwatches(canvas, commonColors, chosenColor);
    else if (themeIndex === null) drawThemes(canvas);
    else drawThemeDetail(canvas, themeIndex);

    button(canvas, { left: 0, top: height - 2, width: half, height: 2 },
      themeIndex !== null ? "[B 返回主题]" : "[B 返回]", palette.forest, palette.paper, back);
    button(canvas, { left: half, top: height - 2, width: width - half, height: 2 },
      "回到桌面", palette.forest, palette.paper, actions.quit);
    renderer.requestRender();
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
    draw();
  }

  function reset() {
    tab = 0;
    chosenColor = 0;
    chosenTheme = 0;
    themeIndex = null;
    themeSelections.clear();
    fill = null;
    draw();
  }

  function handleKey(name: string, _shift = false): boolean {
    if (name === "q") {
      actions.quit();
      return true;
    }
    const select = name === "return" || name === "enter" || name === "space";
    if (name === "escape" || name === "b" || (fill !== null && select)) {
      back();
      return true;
    }
    if (fill !== null) return false;
    if (name === "1" || name === "2" || name === "tab") {
      setTab(name === "1" ? 0 : name === "2" ? 1 : tab === 0 ? 1 : 0);
      return true;
    }
    const count = tab === 0 ? commonColors.length
      : themeIndex === null ? systemPiThemes.length : themeSwatches().length;
    const selected = tab === 0 ? chosenColor
      : themeIndex === null ? chosenTheme : themeSelections.get(themeIndex) ?? 0;
    if (select) {
      activate(selected);
      return true;
    }
    const stride = columns(count);
    const movements: Record<string, number> = { left: -1, right: 1, up: -stride, down: stride };
    const movement = movements[name];
    if (movement === undefined) return false;
    const next = Math.max(0, Math.min(count - 1, selected + movement));
    if (tab === 0) chosenColor = next;
    else if (themeIndex === null) chosenTheme = next;
    else themeSelections.set(themeIndex, next);
    if (next !== selected) draw();
    return true;
  }

  return { mount, unmount, reset, handleKey };
}
