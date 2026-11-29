import { BoxRenderable, TextRenderable, type CliRenderer, type MouseEvent } from "@opentui/core";

type LauncherApp = {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly shortcut: string;
  readonly open: () => void;
};
type Bounds = { left: number; top: number; width: number; height: number };

const palette = {
  paper: "#F1F0E2",
  forest: "#153A2A",
  active: "#176341",
  ink: "#162D23",
  muted: "#506655",
  card: "#E0EDDC",
  pale: "#D6E8D7",
};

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
    const canvas = box(owner, { left: 0, top: 0, width: columns, height: rows }, palette.paper);
    page = canvas;
    const header = box(canvas, { left: 0, top: 0, width: columns, height: 1 }, palette.forest);
    text(header, 1, 0, columns - 2, "启动器", palette.paper, "left");

    if (rows >= 4) {
      const footer = box(canvas, { left: 0, top: rows - 2, width: columns, height: 2 }, palette.forest, back);
      text(footer, 0, 0, columns, "[B] 返回主页", palette.paper);
    }
    if (columns < 34 || rows < 10) {
      if (rows >= 3) text(canvas, 1, 1, columns - 2, "请放大终端", palette.ink);
      renderer.requestRender();
      return;
    }

    const xGap = columns >= 52 ? 2 : 1;
    const leftWidth = Math.floor((columns - 2 - xGap) / 2);
    const rightWidth = columns - 2 - xGap - leftWidth;
    const topHeight = Math.floor((rows - 5) / 2);
    const bottomHeight = rows - 5 - topHeight;
    for (const [index, app] of apps.entries()) {
      const right = index % 2 === 1;
      const bottom = index >= 2;
      const bounds = {
        left: right ? 1 + leftWidth + xGap : 1,
        top: bottom ? 3 + topHeight : 2,
        width: right ? rightWidth : leftWidth,
        height: bottom ? bottomHeight : topHeight,
      };
      const active = index === selected;
      const card = box(canvas, bounds, active ? palette.active : palette.card,
        () => { launch(index); }, "launcher-" + app.id);
      const showDescription = columns >= 52 && bounds.height >= 4 && app.description.length > 0;
      const firstLine = Math.floor((bounds.height - (showDescription ? 3 : 2)) / 2);
      const key = `[${index + 1}${app.shortcut ? " · " + app.shortcut.toUpperCase() : ""}]`;
      text(card, 0, firstLine, bounds.width, app.title, active ? palette.paper : palette.ink);
      if (showDescription) {
        text(card, 1, firstLine + 1, bounds.width - 2, app.description, active ? palette.pale : palette.muted);
      }
      text(card, 0, firstLine + (showDescription ? 2 : 1), bounds.width, key, active ? palette.pale : palette.muted);
    }
    renderer.requestRender();
  }

  function unmount() {
    clear();
    owner = null;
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
    if (/^[1-4]$/.test(key)) return launch(Number(key) - 1);
    const shortcut = apps.findIndex((app) => app.shortcut.toLowerCase() === key);
    if (shortcut !== -1) return launch(shortcut);

    let next = selected;
    if (key === "left") next = selected - selected % 2;
    else if (key === "right") next = selected + (1 - selected % 2);
    else if (key === "up") next = selected % 2;
    else if (key === "down") next = 2 + selected % 2;
    else return false;
    if (next !== selected && apps[next]) {
      selected = next;
      draw();
    }
    return true;
  }

  return { mount, unmount, handleKey };
}
