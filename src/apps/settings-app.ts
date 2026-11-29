import { BoxRenderable, TextRenderable, type CliRenderer, type MouseEvent } from "@opentui/core";
import { tr } from "../i18n/index.ts";
import { weatherCities, type Preferences, type WeatherCity } from "../preferences.ts";
import { createChoiceMenu, type ChoiceItem } from "../ui/choice-menu.ts";
import { colors, themes } from "../ui/theme.ts";
import { clipText, createWindow } from "../ui/window.ts";

type Actions = {
  back: () => void;
  preferences: () => Preferences;
  update: (patch: Partial<Preferences>) => void;
  status: () => string;
};

type Choice = ChoiceItem & { patch: Partial<Preferences> };
type Setting =
  | { label: string; kind: "choice"; choices: readonly Choice[]; selected: (preferences: Preferences) => number }
  | { label: string; kind: "toggle"; field: "showSeconds" | "showWeather" };

const tabCount = 3;
const englishCityNames: Record<WeatherCity, string> = {
  system: "System location", beijing: "Beijing", shanghai: "Shanghai", guangzhou: "Guangzhou", chengdu: "Chengdu",
};

function choice<K extends keyof Preferences>(field: K, label: string,
  values: readonly (ChoiceItem & { value: Preferences[K] })[]): Setting {
  return {
    kind: "choice",
    label,
    choices: values.map(({ value, ...item }) => ({ ...item, patch: { [field]: value } })),
    selected: (preferences) => values.findIndex(({ value }) => value === preferences[field]),
  };
}

function settingsFor(tab: number): Setting[] {
  if (tab === 0) return [
    choice("locale", tr("语言", "Language"), [
      { value: "zh-CN", label: "简体中文" }, { value: "en", label: "English" },
    ]),
    choice("theme", tr("主题", "Theme"), themes.map(({ id, name, palette }) => ({
      value: id,
      label: tr(name, id === "paper" ? "Paper white" : id === "moss" ? "Moss green" : name),
      swatches: [palette.paper, palette.forest, palette.button, palette.accent, palette.active],
    }))),
  ];
  if (tab === 1) return [
    choice("clockFormat", tr("时制", "Clock format"), [
      { value: "24h", label: tr("24 小时", "24-hour") }, { value: "12h", label: tr("12 小时", "12-hour") },
    ]),
    { kind: "toggle", field: "showSeconds", label: tr("显示秒数", "Show seconds") },
    choice("weekStart", tr("一周起始日", "Week starts on"), [
      { value: "sunday", label: tr("星期日", "Sunday") }, { value: "monday", label: tr("星期一", "Monday") },
    ]),
  ];
  return [
    { kind: "toggle", field: "showWeather", label: tr("显示天气", "Show weather") },
    choice("weatherCity", tr("天气城市", "Weather city"), weatherCities.map(({ id, label }) => ({
      value: id, label: tr(label, englishCityNames[id]),
    }))),
  ];
}

export function createSettingsApp(renderer: CliRenderer, actions: Actions) {
  const focused = new Array<number>(tabCount).fill(0);
  let tab = 0;
  let width = 0;
  let height = 0;
  let frame: ReturnType<typeof createWindow> | null = null;
  let modal: ReturnType<typeof createChoiceMenu> | null = null;
  let rows: { setting: Setting; box: BoxRenderable; caption: TextRenderable; value: TextRenderable }[] = [];

  function text(parent: BoxRenderable, left: number, top: number, w: number, content: string, fg: string,
    textAlign: "left" | "right" = "left") {
    const node = new TextRenderable(renderer, {
      position: "absolute", left, top, width: w, height: 1, content: clipText(content, w),
      fg, textAlign, selectable: false, wrapMode: "none",
    });
    parent.add(node);
    return node;
  }

  function update() {
    if (!frame) return;
    frame.setStatus(actions.status());
    const preferences = actions.preferences();
    for (const [index, row] of rows.entries()) {
      const { setting, box, caption, value } = row;
      const active = index === focused[tab];
      box.backgroundColor = active ? colors.subtleActive : colors.panel;
      caption.content = clipText((active ? "› " : "  ") + setting.label, caption.width);
      const label = setting.kind === "choice"
        ? setting.choices[setting.selected(preferences)]?.label ?? ""
        : preferences[setting.field] ? tr("开启", "On") : tr("关闭", "Off");
      value.content = clipText(label, value.width);
    }
    renderer.requestRender();
  }

  function closeModal() {
    modal?.destroy();
    modal = null;
  }

  function activate(index: number) {
    const row = rows[index];
    if (!row || !frame) return;
    focused[tab] = index;
    const { setting } = row;
    const preferences = actions.preferences();
    if (setting.kind === "toggle") {
      actions.update({ [setting.field]: !preferences[setting.field] });
      update();
      return;
    }

    const selected = setting.selected(preferences);
    update();
    modal = createChoiceMenu(renderer, frame.root, width, height, {
      title: setting.label,
      items: setting.choices,
      selected,
      cancel: closeModal,
      select: (option) => {
        closeModal();
        if (option !== selected) actions.update(setting.choices[option].patch);
        update();
      },
    });
  }

  function drawRows() {
    if (!frame || width < 28 || height < 9) return;
    for (const row of rows) {
      frame.body.remove(row.box);
      row.box.destroyRecursively();
    }
    const rowHeight = height < 16 ? 2 : 3;
    rows = settingsFor(tab).map((setting, index) => {
      const box = new BoxRenderable(renderer, {
        position: "absolute", left: 1, top: index * rowHeight, width: width - 2, height: rowHeight,
        backgroundColor: colors.panel,
        onMouseDown: (event: MouseEvent) => {
          if (event.button !== 0) return;
          event.stopPropagation();
          event.preventDefault();
          activate(index);
        },
      });
      frame!.body.add(box);
      const y = Math.floor((rowHeight - 1) / 2);
      const longestValue = setting.kind === "choice"
        ? Math.max(...setting.choices.map(({ label }) => Bun.stringWidth(label)))
        : 4;
      const valueWidth = Math.min(longestValue, Math.floor((width - 2) / 2));
      const valueX = width - valueWidth - 5;
      const caption = text(box, 1, y, valueX - 2, "", colors.ink);
      const value = text(box, valueX, y, valueWidth, "", colors.accent, "right");
      if (setting.kind === "choice") text(box, width - 4, y, 1, "›", colors.accent);
      return { setting, box, caption, value };
    });
    update();
  }

  function changeTab(index: number) {
    const next = (index + tabCount) % tabCount;
    if (next === tab) return;
    tab = next;
    frame?.setActiveTab(tab);
    drawRows();
  }

  function moveFocus(index: number) {
    focused[tab] = Math.max(0, Math.min(rows.length - 1, index));
    update();
  }

  function unmount() {
    closeModal();
    if (!frame) return;
    frame.root.parent?.remove(frame.root);
    frame.root.destroyRecursively();
    frame = null;
    rows = [];
  }

  function mount(parent: BoxRenderable, columns: number, lines: number) {
    unmount();
    if (columns <= 0 || lines <= 0) return;
    width = columns;
    height = lines;
    const compact = width < 28 || height < 9;
    frame = createWindow(renderer, parent, width, height, {
      title: tr("设置", "Settings"),
      status: actions.status(),
      tabs: compact ? [] : [tr("1 外观", "1 Appearance"), tr("2 时钟", "2 Clock"), tr("3 天气", "3 Weather")]
        .map((label, index) => ({ label, action: () => changeTab(index) })),
      activeTab: tab,
      back: actions.back,
    });
    if (compact && frame.bodyHeight > 0 && width > 2) {
      text(frame.body, 1, 0, width - 2, tr("请放大终端", "Enlarge the terminal"), colors.ink);
    } else drawRows();
  }

  function reset() {
    closeModal();
    tab = 0;
    focused.fill(0);
    frame?.setActiveTab(tab);
    drawRows();
  }

  function handleKey(name: string, shift = false): boolean {
    if (modal) {
      modal.handleKey(name);
      return true;
    }
    if (/^[1-3]$/.test(name)) changeTab(Number(name) - 1);
    else if (name === "left" || (name === "tab" && shift)) changeTab(tab - 1);
    else if (name === "right" || name === "tab") changeTab(tab + 1);
    else if (name === "up") moveFocus(focused[tab] - 1);
    else if (name === "down") moveFocus(focused[tab] + 1);
    else if (name === "home") moveFocus(0);
    else if (name === "end") moveFocus(rows.length - 1);
    else if (name === "enter" || name === "return" || name === "space") activate(focused[tab]);
    else if (name === "escape" || name === "b") actions.back();
    else return false;
    return true;
  }

  return { mount, unmount, reset, update, handleKey };
}
