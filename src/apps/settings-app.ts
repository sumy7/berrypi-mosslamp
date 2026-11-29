import { BoxRenderable, ScrollBoxRenderable, TextRenderable, type CliRenderer, type MouseEvent } from "@opentui/core";
import { tr } from "../i18n/index.ts";
import { weatherCities, type Preferences, type WeatherCity } from "../preferences.ts";
import { colors, themes } from "../ui/theme.ts";
import { clipText, createWindow } from "../ui/window.ts";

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
type OptionNode = { box: BoxRenderable; label: TextRenderable; option: Option; value?: TextRenderable; caption: string };

const tabCount = 3;
const englishCityNames: Record<WeatherCity, string> = {
  system: "System location", beijing: "Beijing", shanghai: "Shanghai", guangzhou: "Guangzhou", chengdu: "Chengdu",
};

function tabLabels() {
  return [tr("1 外观", "1 Appearance"), tr("2 时钟", "2 Clock"), tr("3 天气", "3 Weather")];
}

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
    value: (preferences) => preferences[field] ? tr("开启", "On") : tr("关闭", "Off"),
  };
}

function entriesFor(tab: number): Entry[] {
  if (tab === 0) {
    return [
      { heading: tr("语言", "Language") },
      choice("locale", "zh-CN", "简体中文"),
      choice("locale", "en", "English"),
      { heading: tr("主题", "Theme") },
      ...themes.map(({ id, name, palette }) => ({
        ...choice("theme", id, tr(name, id === "paper" ? "Paper white" : id === "moss" ? "Moss green" : name)),
        swatches: [palette.paper, palette.forest, palette.button, palette.accent, palette.active],
      })),
    ];
  }
  if (tab === 1) {
    return [
      { heading: tr("时制", "Clock format") },
      choice("clockFormat", "24h", tr("24 小时", "24-hour")),
      choice("clockFormat", "12h", tr("12 小时", "12-hour")),
      toggle("showSeconds", tr("显示秒数", "Show seconds")),
      { heading: tr("一周起始日", "First day of week") },
      choice("weekStart", "sunday", tr("星期日", "Sunday")),
      choice("weekStart", "monday", tr("星期一", "Monday")),
    ];
  }
  return [
    toggle("showWeather", tr("显示天气", "Show weather")),
    { heading: tr("天气城市", "Weather city") },
    ...weatherCities.map(({ id, label }) => choice("weatherCity", id, tr(label, englishCityNames[id]))),
  ];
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
  const offsets = new Array<number>(tabCount).fill(0);
  const focused = new Array<number>(tabCount).fill(0);
  let tab = 0;
  let frame: ReturnType<typeof createWindow> | null = null;
  let scroll: ScrollBoxRenderable | null = null;
  let options: OptionNode[] = [];

  function text(parent: BoxRenderable, left: number, top: number, width: number, content: string,
    fg: string, textAlign: "left" | "center" | "right" = "left") {
    const node = new TextRenderable(renderer, {
      ...position(left, top, width, 1),
      content: clipText(content, width),
      fg,
      textAlign,
      selectable: false,
      wrapMode: "none",
    });
    parent.add(node);
    return node;
  }

  function update() {
    if (!frame) return;
    frame.setStatus(actions.status());
    const preferences = actions.preferences();
    for (const [index, node] of options.entries()) {
      const isFocused = index === focused[tab];
      const checked = node.option.checked(preferences);
      const swatchCells = node.option.swatches ? node.option.swatches.length * 2 + 1 : 0;
      const captionWidth = bodyWidth() - 2 - (node.value ? 7 : swatchCells);
      const caption = clipText(`${isFocused ? "›" : " "} [${checked ? "x" : " "}] ${node.option.label}`, captionWidth);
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

  const barWidth = () => frame!.bodyWidth >= 52 ? 3 : 2;
  const bodyWidth = () => frame!.bodyWidth - barWidth() - 2;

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
    options.push({ box, label, option, value, caption: "" });
  }

  function mountScroll() {
    if (!frame || frame.bodyWidth < 28 || frame.bodyHeight < 5) return;
    if (scroll) {
      frame.body.remove(scroll);
      scroll.destroyRecursively();
    }
    options = [];
    scroll = new ScrollBoxRenderable(renderer, {
      ...position(0, 0, frame.bodyWidth, frame.bodyHeight),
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
    frame.body.add(scroll);
    for (const entry of entriesFor(tab)) {
      if ("heading" in entry) {
        const heading = new TextRenderable(renderer, {
          width: "100%", height: 1, flexShrink: 0,
          content: " " + clipText(entry.heading, bodyWidth() - 1),
          fg: colors.accent, wrapMode: "none", selectable: false,
        });
        scroll.add(heading);
      } else addOption(entry);
    }
    focused[tab] = Math.min(focused[tab], Math.max(0, options.length - 1));
    scroll.scrollTo(offsets[tab]);
  }

  function rememberScroll() {
    if (scroll) offsets[tab] = scroll.scrollTop;
  }

  function changeTab(index: number) {
    const next = (index + tabCount) % tabCount;
    if (next === tab) return;
    rememberScroll();
    tab = next;
    frame?.setActiveTab(tab);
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
    if (!frame) return;
    rememberScroll();
    frame.root.parent?.remove(frame.root);
    frame.root.destroyRecursively();
    frame = null;
    scroll = null;
    options = [];
  }

  function mount(parent: BoxRenderable, columns: number, rows: number) {
    unmount();
    if (columns <= 0 || rows <= 0) return;
    const compact = columns < 28 || rows < 9;
    frame = createWindow(renderer, parent, columns, rows, {
      title: tr("设置", "Settings"),
      status: actions.status(),
      tabs: compact ? [] : tabLabels().map((label, index) => ({ label, action: () => changeTab(index) })),
      activeTab: tab,
      back: actions.back,
    });
    if (compact) {
      if (frame.bodyHeight && frame.bodyWidth > 2) {
        text(frame.body, 1, 0, frame.bodyWidth - 2, tr("请放大终端", "Enlarge the terminal"), colors.ink);
      }
      return;
    }
    mountScroll();
    update();
  }

  function reset() {
    tab = 0;
    offsets.fill(0);
    focused.fill(0);
    frame?.setActiveTab(tab);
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
