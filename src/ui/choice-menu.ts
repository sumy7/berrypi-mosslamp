import { BoxRenderable, RGBA, ScrollBoxRenderable, TextRenderable, type CliRenderer } from "@opentui/core";
import { tr } from "../i18n/index.ts";
import { colors } from "./theme.ts";
import { clipText } from "./window.ts";

export type ChoiceItem = { label: string; swatches?: readonly string[] };
type Options = {
  title: string;
  items: readonly ChoiceItem[];
  selected: number;
  select: (index: number) => void;
  cancel: () => void;
};

export function createChoiceMenu(renderer: CliRenderer, parent: BoxRenderable, width: number, height: number, options: Options) {
  const panelWidth = Math.min(width - 4, 46);
  const titleHeight = height < 16 ? 1 : 2;
  const footerHeight = 2;
  const rowHeight = 2;
  const visibleRows = Math.min(options.items.length,
    Math.floor((Math.min(height - 2, 18) - titleHeight - footerHeight) / rowHeight));
  const listHeight = visibleRows * rowHeight;
  const panelHeight = titleHeight + listHeight + footerHeight;
  const scrolling = visibleRows < options.items.length;
  const barWidth = scrolling ? 3 : 0;
  const rowWidth = panelWidth - barWidth;
  let focused = Math.max(0, options.selected);

  function box(owner: BoxRenderable, left: number, top: number, w: number, h: number, backgroundColor: string) {
    const node = new BoxRenderable(renderer, {
      position: "absolute", left, top, width: w, height: h, backgroundColor,
    });
    owner.add(node);
    return node;
  }

  function text(owner: BoxRenderable, left: number, top: number, w: number, content: string, fg: string,
    textAlign: "left" | "center" = "left") {
    const node = new TextRenderable(renderer, {
      position: "absolute", left, top, width: w, height: 1,
      content: clipText(content, w), fg, textAlign, wrapMode: "none", selectable: false,
    });
    owner.add(node);
    return node;
  }

  const overlay = new BoxRenderable(renderer, {
    position: "absolute", left: 0, top: 0, width, height, zIndex: 1,
    backgroundColor: RGBA.fromValues(0, 0, 0, 0.48),
    onMouseDown: (event) => {
      event.stopPropagation();
      if (event.button === 0) options.cancel();
    },
    onMouseScroll: (event) => event.stopPropagation(),
  });
  parent.add(overlay);
  const panel = box(overlay, Math.floor((width - panelWidth) / 2), Math.floor((height - panelHeight) / 2),
    panelWidth, panelHeight, colors.panel);
  panel.onMouseDown = (event) => event.stopPropagation();
  const header = box(panel, 0, 0, panelWidth, titleHeight, colors.forest);
  text(header, 1, 0, panelWidth - 2, options.title, colors.chromeText);
  const list = new ScrollBoxRenderable(renderer, {
    position: "absolute", left: 0, top: titleHeight, width: panelWidth, height: listHeight,
    scrollX: false, scrollY: scrolling, focusable: false,
    contentOptions: { flexDirection: "column" },
    backgroundColor: colors.panel,
    verticalScrollbarOptions: {
      width: barWidth,
      showArrows: false,
      trackOptions: { backgroundColor: colors.track, foregroundColor: colors.active },
    },
  });
  panel.add(list);

  const rows = options.items.map(({ label, swatches }, index) => {
    const row = new BoxRenderable(renderer, {
      width: "100%", height: rowHeight, flexShrink: 0,
      onMouseDown: (event) => {
        if (event.button !== 0) return;
        event.stopPropagation();
        event.preventDefault();
        options.select(index);
      },
    });
    list.add(row);
    const swatchWidth = swatches ? swatches.length * 2 + 1 : 0;
    const selected = index === options.selected;
    text(row, 1, 0, rowWidth - swatchWidth - 2, `[${selected ? "x" : " "}] ${label}`,
      selected ? colors.accent : colors.ink);
    swatches?.forEach((fill, swatch) => box(row, rowWidth - swatchWidth + swatch * 2, 0, 2, 1, fill));
    return row;
  });

  const footer = box(panel, 0, titleHeight + listHeight, panelWidth, footerHeight, colors.forest);
  footer.onMouseDown = (event) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    options.cancel();
  };
  text(footer, 0, 0, panelWidth, tr("[Esc 取消]", "[Esc Cancel]", "[Esc 取消]", "[Esc キャンセル]"), colors.chromeText, "center");

  function focus(index: number) {
    focused = Math.max(0, Math.min(rows.length - 1, index));
    rows.forEach((row, rowIndex) => {
      row.backgroundColor = rowIndex === focused ? colors.subtleActive : colors.panel;
    });
    if (scrolling) list.scrollChildIntoView(rows[focused]);
    renderer.requestRender();
  }
  focus(focused);

  return {
    destroy() {
      parent.remove(overlay);
      overlay.destroyRecursively();
      renderer.requestRender();
    },
    handleKey(name: string) {
      if (name === "escape" || name === "b") options.cancel();
      else if (name === "up") focus(focused - 1);
      else if (name === "down") focus(focused + 1);
      else if (name === "home") focus(0);
      else if (name === "end") focus(rows.length - 1);
      else if (name === "pageup") focus(focused - visibleRows);
      else if (name === "pagedown") focus(focused + visibleRows);
      else if (name === "enter" || name === "return" || name === "space") options.select(focused);
    },
  };
}
