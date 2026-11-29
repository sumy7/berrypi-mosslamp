import { BoxRenderable, TextRenderable, type CliRenderer, type MouseEvent } from "@opentui/core";
import { tr } from "../i18n/index.ts";
import { colors } from "./theme.ts";

type WindowAction = { label: string; action: () => void };
type WindowOptions = {
  title: string;
  status?: string;
  tabs?: readonly WindowAction[];
  activeTab?: number;
  back?: () => void;
  menu?: readonly WindowAction[];
  menuRows?: number;
};

export function clipText(value: string, width: number): string {
  if (width <= 0) return "";
  if (Bun.stringWidth(value) <= width) return value;
  let clipped = "";
  for (const character of value) {
    if (Bun.stringWidth(clipped + character + "…") > width) break;
    clipped += character;
  }
  return clipped + "…";
}

export function createWindow(renderer: CliRenderer, parent: BoxRenderable, width: number, height: number, options: WindowOptions) {
  const tabs = options.tabs ?? [];
  const menu = [...(options.menu ?? [])];
  if (options.back) menu.unshift({ label: tr("[B 返回主页]", "[B Home]", "[B 返回首頁]", "[B ホーム]"), action: options.back });
  const barHeight = height < 16 ? 1 : 2;
  const titleHeight = Math.min(1, height);
  const menuHeight = menu.length ? Math.min(options.menuRows ?? barHeight, height - titleHeight) : 0;
  const tabHeight = tabs.length ? Math.min(barHeight, height - titleHeight - menuHeight) : 0;
  const bodyHeight = height - titleHeight - tabHeight - menuHeight;

  function box(owner: BoxRenderable, left: number, top: number, w: number, h: number, backgroundColor: string,
    action?: () => void) {
    const node = new BoxRenderable(renderer, {
      position: "absolute", left, top, width: w, height: h, backgroundColor,
      ...(action ? { onMouseDown: (event: MouseEvent) => {
        if (event.button !== 0) return;
        event.stopPropagation();
        event.preventDefault();
        action();
      } } : {}),
    });
    owner.add(node);
    return node;
  }

  function text(owner: BoxRenderable, left: number, top: number, w: number, label: string,
    fg: string, textAlign: "left" | "center" | "right" = "left") {
    const node = new TextRenderable(renderer, {
      position: "absolute", left, top, width: w, height: 1,
      content: clipText(label, w), fg, textAlign, wrapMode: "none", selectable: false,
    });
    owner.add(node);
    return node;
  }

  const root = box(parent, 0, 0, width, height, colors.paper);
  const header = box(root, 0, 0, width, titleHeight, colors.forest);
  const headerWidth = Math.max(0, width - 2);
  const statusWidth = Math.min(27, Math.floor(headerWidth * 0.62));
  const title = text(header, 1, 0, headerWidth, options.title, colors.chromeText);
  const status = text(header, width - statusWidth - 1, 0, statusWidth, "", colors.chromeText, "right");

  function setStatus(label: string) {
    const titleWidth = label ? Math.max(0, headerWidth - statusWidth - 1) : headerWidth;
    title.width = titleWidth;
    title.content = clipText(options.title, titleWidth);
    status.content = clipText(label, statusWidth);
  }

  function actionsBar(actions: readonly WindowAction[], y: number, h: number, fill: string, fg: string) {
    if (h === 0) return [];
    const bar = box(root, 0, y, width, h, fill);
    return actions.map(({ label, action }, index) => {
      const left = Math.floor(index * width / actions.length);
      const w = Math.floor((index + 1) * width / actions.length) - left;
      const hitArea = box(bar, left, 0, w, h, fill, action);
      return { hitArea, caption: text(hitArea, 0, Math.floor((h - 1) / 2), w, label, fg, "center") };
    });
  }

  const tabButtons = actionsBar(tabs, titleHeight, tabHeight, colors.marker, colors.ink);
  const body = box(root, 0, titleHeight + tabHeight, width, bodyHeight, colors.paper);
  actionsBar(menu, height - menuHeight, menuHeight, colors.forest, colors.chromeText);

  function setActiveTab(index: number) {
    for (const [tab, { hitArea, caption }] of tabButtons.entries()) {
      hitArea.backgroundColor = tab === index ? colors.active : colors.marker;
      caption.fg = tab === index ? colors.onActive : colors.ink;
    }
  }

  setStatus(options.status ?? "");
  setActiveTab(options.activeTab ?? 0);
  return { root, body, bodyWidth: width, bodyHeight, bodyTop: titleHeight + tabHeight, setStatus, setActiveTab };
}
