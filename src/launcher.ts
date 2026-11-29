import { BoxRenderable, TextRenderable, type CliRenderer, type MouseEvent } from "@opentui/core";
import { colors } from "./theme.ts";

type LauncherApp = {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly shortcut: string;
  readonly open: () => void;
};
type Bounds = { left: number; top: number; width: number; height: number };
type Card = Bounds & { row: number };

function clip(value: string, width: number): string {
  if (width <= 0) return "";
  if (Bun.stringWidth(value) <= width) return value;
  let prefix = "";
  for (const character of value) {
    if (Bun.stringWidth(prefix + character + "…") > width) break;
    prefix += character;
  }
  return prefix + "…";
}

export function createLauncher(renderer: CliRenderer, apps: readonly LauncherApp[], back: () => void) {
  let owner: BoxRenderable | null = null;
  let page: BoxRenderable | null = null;
  let columns = 0;
  let rows = 0;
  let selected = 0;
  let cards: Card[] = [];

  function clear() {
    if (!page) return;
    page.parent?.remove(page);
    page.destroyRecursively();
    page = null;
  }

  function box(parent: BoxRenderable, bounds: Bounds, backgroundColor: string, tap?: () => void, id?: string) {
    const node = new BoxRenderable(renderer, {
      ...bounds,
      id,
      position: "absolute",
      backgroundColor,
      ...(tap ? { onMouseDown: (event: MouseEvent) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        tap();
      } } : {}),
    });
    parent.add(node);
    return node;
  }

  function text(parent: BoxRenderable, left: number, top: number, width: number, value: string,
    fg: string, align: "left" | "center" = "center") {
    if (width <= 0) return;
    parent.add(new TextRenderable(renderer, {
      left, top, width, height: 1,
      position: "absolute",
      content: clip(value, width),
      fg,
      textAlign: align,
      wrapMode: "none",
      selectable: false,
    }));
  }

  function launch(index: number) {
    const app = apps[index];
    if (!app) return false;
    selected = index;
    app.open();
    return true;
  }

  function draw() {
    if (!owner || columns <= 0 || rows <= 0) return;
    clear();
    cards = [];
    const canvas = box(owner, { left: 0, top: 0, width: columns, height: rows }, colors.paper);
    page = canvas;
    const header = box(canvas, { left: 0, top: 0, width: columns, height: 1 }, colors.forest);
    text(header, 1, 0, columns - 2, "启动器", colors.chromeText, "left");

    if (rows >= 4) {
      const footer = box(canvas, { left: 0, top: rows - 2, width: columns, height: 2 }, colors.forest, back);
      text(footer, 0, 0, columns, "[B] 返回主页", colors.chromeText);
    }
    if (columns < 34 || rows < 10) {
      if (rows >= 3) text(canvas, 1, 1, columns - 2, "请放大终端", colors.ink);
      renderer.requestRender();
      return;
    }

    const across = columns >= 68 ? 3 : 2;
    const rowCount = Math.ceil(apps.length / across);
    const columnGap = columns >= 52 ? 2 : 1;
    const rowGap = rows - 4 >= 3 * rowCount - 1 ? 1 : 0;
    const cardHeight = rows - 4 - rowGap * (rowCount - 1);
    for (const [index, app] of apps.entries()) {
      const row = Math.floor(index / across);
      const column = index % across;
      const cardsInRow = Math.min(across, apps.length - row * across);
      const cardWidth = columns - 2 - columnGap * (cardsInRow - 1);
      const left = Math.floor(column * cardWidth / cardsInRow);
      const top = Math.floor(row * cardHeight / rowCount);
      const bounds: Bounds = {
        left: 1 + left + column * columnGap,
        top: 2 + top + row * rowGap,
        width: Math.floor((column + 1) * cardWidth / cardsInRow) - left,
        height: Math.floor((row + 1) * cardHeight / rowCount) - top,
      };
      cards.push({ ...bounds, row });
      const active = index === selected;
      const card = box(canvas, bounds, active ? colors.active : colors.marker,
        () => { launch(index); }, "launcher-" + app.id);
      const showDescription = columns >= 52 && bounds.height >= 4 && app.description.length > 0;
      const showKey = bounds.height >= 2;
      const firstLine = Math.floor((bounds.height - 1 - Number(showKey) - Number(showDescription)) / 2);
      const key = `[${index + 1}${app.shortcut ? " · " + app.shortcut.toUpperCase() : ""}]`;
      text(card, 0, firstLine, bounds.width, app.title, active ? colors.onActive : colors.ink);
      const descriptionColor = active ? colors.subtleActive : colors.muted;
      if (showDescription) {
        text(card, 1, firstLine + 1, bounds.width - 2, app.description, descriptionColor);
      }
      if (showKey) text(card, 0, firstLine + 1 + Number(showDescription), bounds.width, key, descriptionColor);
    }
    renderer.requestRender();
  }

  function unmount() {
    clear();
    owner = null;
    cards = [];
  }

  function mount(parent: BoxRenderable, width: number, height: number) {
    unmount();
    owner = parent;
    columns = width;
    rows = height;
    draw();
  }

  function handleKey(name: string): boolean {
    const key = name.toLowerCase();
    if (key === "escape" || key === "b") {
      back();
      return true;
    }
    if (key === "enter" || key === "return" || key === "space") return launch(selected);
    if (/^[1-9]$/.test(key)) return launch(Number(key) - 1);
    const shortcut = apps.findIndex((app) => app.shortcut.toLowerCase() === key);
    if (shortcut !== -1) return launch(shortcut);

    const current = cards[selected];
    if (!current) return false;
    let next = selected;
    if (key === "left" || key === "right") {
      const candidate = selected + (key === "left" ? -1 : 1);
      if (cards[candidate]?.row === current.row) next = candidate;
    } else if (key === "up" || key === "down") {
      const row = current.row + (key === "up" ? -1 : 1);
      const center = current.left + current.width / 2;
      let nearest = Infinity;
      for (const [index, card] of cards.entries()) {
        if (card.row !== row) continue;
        const distance = Math.abs(card.left + card.width / 2 - center);
        if (distance < nearest) {
          nearest = distance;
          next = index;
        }
      }
    } else return false;
    if (next !== selected) {
      selected = next;
      draw();
    }
    return true;
  }

  return { mount, unmount, handleKey };
}
