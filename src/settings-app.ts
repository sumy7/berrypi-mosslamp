import { BoxRenderable, ScrollBoxRenderable, TextRenderable, type CliRenderer, type MouseEvent } from "@opentui/core";
import { weatherCities, type Preferences } from "./preferences.ts";
import { colors, themes } from "./theme.ts";

type Actions = {
  back: () => void;
  preferences: () => Preferences;
  update: (patch: Partial<Preferences>) => void;
  status: () => string;
};
type Option = {
  label: string;
  checked: (preferences: Preferences) => boolean;
  patch: (preferences: Preferences) => Partial<Preferences>;
  value?: (preferences: Preferences) => string;
  swatches?: readonly string[];
};
type Entry = { heading: string } | Option;
type Button = { box: BoxRenderable; label: TextRenderable };
type OptionNode = Button & { option: Option; value?: TextRenderable; index: number; caption: string };

const tabs = ["1 外观", "2 时钟", "3 天气"];

function choice<K extends keyof Preferences>(field: K, value: Preferences[K], label: string): Option {
  return {
    label,
    checked: (preferences) => preferences[field] === value,
    patch: () => ({ [field]: value }),
  };
}

function toggle(field: "showSeconds" | "showWeather", label: string): Option {
  return {
    label,
    checked: (preferences) => preferences[field],
    patch: (preferences) => ({ [field]: !preferences[field] }),
    value: (preferences) => preferences[field] ? "开启" : "关闭",
  };
}

function entriesFor(tab: number): Entry[] {
  if (tab === 0) {
    return themes.map(({ id, name, palette }) => ({
      ...choice("theme", id, name),
      swatches: [palette.paper, palette.forest, palette.button, palette.accent, palette.active],
    }));
  }
  if (tab === 1) {
    return [
      { heading: "时制" },
      choice("clockFormat", "24h", "24 小时"),
      choice("clockFormat", "12h", "12 小时"),
      toggle("showSeconds", "显示秒数"),
      { heading: "一周起始日" },
      choice("weekStart", "sunday", "星期日"),
      choice("weekStart", "monday", "星期一"),
    ];
  }
  return [
    toggle("showWeather", "显示天气"),
    { heading: "天气城市" },
    ...weatherCities.map(({ id, label }) => choice("weatherCity", id, label)),
  ];
}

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

function position(left: number, top: number, width: number, height: number) {
  return { position: "absolute" as const, left, top, width, height };
}

function onPress(action: () => void) {
  return (event: MouseEvent) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    action();
  };
}

export function createSettingsApp(renderer: CliRenderer, actions: Actions) {
  const offsets = tabs.map(() => 0);
  const focused = tabs.map(() => 0);
  let tab = 0;
  let width = 0;
  let height = 0;
  let page: BoxRenderable | null = null;
  let scroll: ScrollBoxRenderable | null = null;
  let header: BoxRenderable | null = null;
  let title: TextRenderable | null = null;
  let statusNode: TextRenderable | null = null;
  let fallback: TextRenderable | null = null;
  let footer: Button | null = null;
  let tabButtons: Button[] = [];
  let options: OptionNode[] = [];
  let headings: TextRenderable[] = [];

  function text(parent: BoxRenderable, left: number, top: number, width: number, content: string,
    fg: string, textAlign: "left" | "center" | "right" = "left") {
    const node = new TextRenderable(renderer, {
      ...position(left, top, width, 1),
      content: clip(content, width),
      fg,
      textAlign,
      selectable: false,
      wrapMode: "none",
    });
    parent.add(node);
    return node;
  }

  function button(label: string, left: number, top: number, width: number, tap: () => void): Button {
    const box = new BoxRenderable(renderer, {
      ...position(left, top, width, 2),
      backgroundColor: colors.forest,
      onMouseDown: onPress(tap),
    });
    page!.add(box);
    return { box, label: text(box, 0, 0, width, label, colors.chromeText, "center") };
  }

  function setButtonTheme(node: Button, background: string, foreground: string) {
    node.box.backgroundColor = background;
    node.label.fg = foreground;
  }

  function update() {
    if (!page) return;
    page.backgroundColor = colors.paper;
    if (header) header.backgroundColor = colors.forest;
    if (title) title.fg = colors.chromeText;
    if (fallback) fallback.fg = colors.ink;
    if (statusNode) {
      statusNode.fg = colors.chromeText;
      statusNode.content = clip(actions.status(), Math.max(0, width - 9));
    }
    if (footer) setButtonTheme(footer, colors.forest, colors.chromeText);
    for (const [index, node] of tabButtons.entries()) {
      const active = index === tab;
      setButtonTheme(node, active ? colors.active : colors.marker, active ? colors.onActive : colors.ink);
    }
    if (scroll) {
      scroll.backgroundColor = colors.panel;
      scroll.verticalScrollBar.trackOptions = { foregroundColor: colors.active, backgroundColor: colors.track };
    }
    for (const node of headings) node.fg = colors.accent;

    const preferences = actions.preferences();
    for (const node of options) {
      const isFocused = node.index === focused[tab];
      const checked = node.option.checked(preferences);
      const swatchCells = node.option.swatches ? node.option.swatches.length * 2 + 1 : 0;
      const captionWidth = bodyWidth() - 2 - (node.value ? 7 : swatchCells);
      const caption = clip(`${isFocused ? "›" : " "} [${checked ? "x" : " "}] ${node.option.label}`, captionWidth);
      if (node.caption !== caption) node.label.content = node.caption = caption;
      node.box.backgroundColor = isFocused ? colors.subtleActive : colors.panel;
      node.label.fg = checked ? colors.accent : colors.ink;
      if (node.value) {
        node.value.content = node.option.value!(preferences);
        node.value.fg = checked ? colors.accent : colors.muted;
      }
    }
    renderer.requestRender();
  }

  function setChoice(index: number) {
    const node = options[index];
    if (!node) return;
    focused[tab] = index;
    const preferences = actions.preferences();
    const patch = node.option.patch(preferences);
    if (Object.entries(patch).some(([field, value]) => preferences[field as keyof Preferences] !== value)) {
      actions.update(patch);
    }
    update();
  }

  const barWidth = () => width >= 52 ? 3 : 2;
  const bodyWidth = () => width - barWidth() - 2;

  function addOption(option: Option) {
    const index = options.length;
    const box = new BoxRenderable(renderer, {
      width: "100%",
      height: 2,
      flexShrink: 0,
      backgroundColor: colors.panel,
      onMouseDown: onPress(() => setChoice(index)),
    });
    scroll!.add(box);
    const columns = bodyWidth();
    const swatches = option.swatches ?? [];
    const reserved = swatches.length ? swatches.length * 2 + 1 : option.value ? 7 : 0;
    const label = text(box, 1, 0, columns - 2 - reserved, "", colors.ink);
    const value = option.value ? text(box, columns - 7, 0, 6, "", colors.muted, "right") : undefined;
    for (const [offset, backgroundColor] of swatches.entries()) {
      box.add(new BoxRenderable(renderer, {
        ...position(columns - reserved + offset * 2, 0, 2, 1),
        backgroundColor,
      }));
    }
    options.push({ box, label, option, value, index, caption: "" });
  }

  function mountScroll() {
    if (!page || width < 28 || height < 9) return;
    if (scroll) {
      page.remove(scroll);
      scroll.destroyRecursively();
    }
    options = [];
    headings = [];
    scroll = new ScrollBoxRenderable(renderer, {
      ...position(0, 3, width, height - 5),
      scrollY: true,
      scrollX: false,
      focusable: false,
      contentOptions: { flexDirection: "column" },
      viewportOptions: { paddingLeft: 1, paddingRight: 1 },
      backgroundColor: colors.panel,
      verticalScrollbarOptions: {
        width: barWidth(),
        showArrows: false,
        trackOptions: { backgroundColor: colors.track, foregroundColor: colors.active },
      },
    });
    page.add(scroll);
    for (const entry of entriesFor(tab)) {
      if ("heading" in entry) {
        const heading = new TextRenderable(renderer, {
          width: "100%", height: 1, flexShrink: 0,
          content: " " + clip(entry.heading, bodyWidth() - 1),
          fg: colors.accent, wrapMode: "none", selectable: false,
        });
        scroll.add(heading);
        headings.push(heading);
      } else addOption(entry);
    }
    focused[tab] = Math.min(focused[tab], Math.max(0, options.length - 1));
    scroll.scrollTo(offsets[tab]);
  }

  function rememberScroll() {
    if (scroll) offsets[tab] = scroll.scrollTop;
  }

  function changeTab(index: number) {
    const next = (index + tabs.length) % tabs.length;
    if (next === tab) return;
    rememberScroll();
    tab = next;
    mountScroll();
    update();
  }

  function moveFocus(next: number) {
    const index = Math.max(0, Math.min(options.length - 1, next));
    const node = options[index];
    if (!node) return;
    focused[tab] = index;
    scroll?.scrollChildIntoView(node.box);
    update();
  }

  function unmount() {
    if (!page) return;
    rememberScroll();
    page.parent?.remove(page);
    page.destroyRecursively();
    page = null;
    scroll = null;
    header = null;
    title = null;
    statusNode = null;
    fallback = null;
    footer = null;
    tabButtons = [];
    options = [];
    headings = [];
  }

  function mount(parent: BoxRenderable, columns: number, rows: number) {
    unmount();
    width = columns;
    height = rows;
    page = new BoxRenderable(renderer, {
      ...position(0, 0, width, height),
      backgroundColor: colors.paper,
    });
    parent.add(page);
    header = new BoxRenderable(renderer, {
      ...position(0, 0, width, 1),
      backgroundColor: colors.forest,
    });
    page.add(header);
    title = text(header, 1, 0, Math.min(6, width - 1), "设置", colors.chromeText);
    if (width > 9) statusNode = text(header, 8, 0, width - 9, "", colors.chromeText, "right");
    if (height >= 4) footer = button("[B 返回主页]", 0, height - 2, width, actions.back);
    if (width < 28 || height < 9) {
      if (height >= 3) fallback = text(page, 1, 1, width - 2, "请放大终端", colors.ink);
      update();
      return;
    }
    for (const [index, label] of tabs.entries()) {
      const x = Math.floor(index * width / tabs.length);
      const end = Math.floor((index + 1) * width / tabs.length);
      tabButtons.push(button(label, x, 1, end - x, () => changeTab(index)));
    }
    mountScroll();
    update();
  }

  function reset() {
    tab = 0;
    offsets.fill(0);
    focused.fill(0);
    mountScroll();
    update();
  }

  function handleKey(name: string, shift = false): boolean {
    if (/^[1-3]$/.test(name)) changeTab(Number(name) - 1);
    else if (name === "left" || (name === "tab" && shift)) changeTab(tab - 1);
    else if (name === "right" || name === "tab") changeTab(tab + 1);
    else if (name === "up") moveFocus(focused[tab] - 1);
    else if (name === "down") moveFocus(focused[tab] + 1);
    else if (name === "home") moveFocus(0);
    else if (name === "end") moveFocus(options.length - 1);
    else if (name === "pageup") scroll?.scrollBy(-1, "viewport");
    else if (name === "pagedown") scroll?.scrollBy(1, "viewport");
    else if (name === "enter" || name === "return" || name === "space") setChoice(focused[tab]);
    else if (name === "escape" || name === "b") actions.back();
    else return false;
    return true;
  }

  return { mount, unmount, reset, update, handleKey };
}
