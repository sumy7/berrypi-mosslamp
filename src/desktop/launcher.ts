import { BoxRenderable, TextRenderable, type CliRenderer, type MouseEvent } from "@opentui/core";
import { tr } from "../i18n/index.ts";
import { createChoiceMenu } from "../ui/choice-menu.ts";
import { colors } from "../ui/theme.ts";
import { clipText, createWindow } from "../ui/window.ts";

type LauncherApp = {
  readonly id: string;
  readonly title: () => string;
  readonly description: () => string;
  readonly shortcut: string;
  readonly open: () => void;
  readonly confirm?: () => string;
};
type Bounds = { left: number; top: number; width: number; height: number };
type Card = Bounds & { row: number };

export function createLauncher(renderer: CliRenderer, apps: readonly LauncherApp[], back: () => void) {
  let owner: BoxRenderable | null = null;
  let page: BoxRenderable | null = null;
  let dialog: ReturnType<typeof createChoiceMenu> | null = null;
  let columns = 0;
  let rows = 0;
  let selected = 0;
  let cards: Card[] = [];

  function closeDialog() {
    dialog?.destroy();
    dialog = null;
  }

  function clear() {
    closeDialog();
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
      content: clipText(value, width),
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
    if (!app.confirm) {
      app.open();
    } else if (page && cards.length > 0) {
      draw();
      dialog = createChoiceMenu(renderer, page, columns, rows, {
        title: app.confirm(),
        items: [{ label: tr("取消", "Cancel", "取消", "キャンセル") }, { label: app.title() }],
        selected: 0,
        cancel: closeDialog,
        select: (choice) => {
          closeDialog();
          if (choice === 1) app.open();
        },
      });
    }
    return true;
  }

  function draw() {
    if (!owner || columns <= 0 || rows <= 0) return;
    clear();
    cards = [];
    const window = createWindow(renderer, owner, columns, rows, {
      title: tr("启动器", "Launcher", "啟動器", "ランチャー"), back,
    });
    page = window.root;
    if (columns < 34 || rows < 10) {
      if (window.bodyHeight > 0) text(window.body, 1, 0, columns - 2, tr("请放大终端", "Enlarge the terminal", "請放大終端機", "端末を拡大してください"), colors.ink);
      renderer.requestRender();
      return;
    }

    const across = columns >= 68 ? 3 : 2;
    const rowCount = Math.ceil(apps.length / across);
    const columnGap = columns >= 52 ? 2 : 1;
    const areaHeight = window.bodyHeight - 1;
    const rowGap = areaHeight >= 3 * rowCount - 1 ? 1 : 0;
    const cardHeight = areaHeight - rowGap * (rowCount - 1);
    for (const [index, app] of apps.entries()) {
      const row = Math.floor(index / across);
      const column = index % across;
      const cardsInRow = Math.min(across, apps.length - row * across);
      const cardWidth = columns - 2 - columnGap * (cardsInRow - 1);
      const left = Math.floor(column * cardWidth / cardsInRow);
      const top = Math.floor(row * cardHeight / rowCount);
      const bounds: Bounds = {
        left: 1 + left + column * columnGap,
        top: 1 + top + row * rowGap,
        width: Math.floor((column + 1) * cardWidth / cardsInRow) - left,
        height: Math.floor((row + 1) * cardHeight / rowCount) - top,
      };
      cards.push({ ...bounds, row });
      const active = index === selected;
      const card = box(window.body, bounds, active ? colors.active : colors.marker,
        () => { launch(index); }, "launcher-" + app.id);
      const description = app.description();
      const showDescription = columns >= 52 && bounds.height >= 4 && description.length > 0;
      const showKey = bounds.height >= 2;
      const firstLine = Math.floor((bounds.height - 1 - Number(showKey) - Number(showDescription)) / 2);
      const key = `[${index + 1}${app.shortcut ? " · " + app.shortcut.toUpperCase() : ""}]`;
      text(card, 0, firstLine, bounds.width, app.title(), active ? colors.onActive : colors.ink);
      const descriptionColor = active ? colors.subtleActive : colors.muted;
      if (showDescription) {
        text(card, 1, firstLine + 1, bounds.width - 2, description, descriptionColor);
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
    if (dialog) {
      dialog.handleKey(key);
      return true;
    }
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
