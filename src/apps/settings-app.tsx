import { useState } from "react";
import { useDesktop } from "../desktop/store.ts";
import { localeNames, locales, tr } from "../i18n/index.ts";
import { weatherLocationLabel } from "../i18n/weather.ts";
import { weatherCities, type Preferences } from "../preferences.ts";
import { ChoiceMenu, type ChoiceItem } from "../ui/choice-menu.tsx";
import { isBackKey, isSelectKey, useAppKeys, useTheme } from "../ui/hooks.ts";
import { Label, position, press } from "../ui/primitives.tsx";
import { themes } from "../ui/theme.ts";
import { EnlargeTerminal, Window } from "../ui/window.tsx";

type Choice = ChoiceItem & { patch: Partial<Preferences> };
type Setting =
  | { label: string; kind: "choice"; choices: readonly Choice[]; selected: (preferences: Preferences) => number }
  | { label: string; kind: "toggle"; field: "showSeconds" | "showWeather" };

const tabCount = 3;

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
    choice("locale", tr("语言", "Language", "語言", "言語"),
      locales.map((value) => ({ value, label: localeNames[value] }))),
    choice("theme", tr("主题", "Theme", "主題", "テーマ"), themes.map(({ id, name, palette }) => ({
      value: id,
      label: tr(name, id === "paper" ? "Paper white" : id === "moss" ? "Moss green" : name, id === "paper" ? "紙白" : id === "moss" ? "苔綠" : name, id === "paper" ? "紙の白" : id === "moss" ? "苔の緑" : name),
      swatches: [palette.paper, palette.forest, palette.button, palette.accent, palette.active],
    }))),
  ];
  if (tab === 1) return [
    choice("clockFormat", tr("时制", "Clock format", "時間格式", "時刻形式"), [
      { value: "24h", label: tr("24 小时", "24-hour", "24 小時", "24時間") }, { value: "12h", label: tr("12 小时", "12-hour", "12 小時", "12時間") },
    ]),
    { kind: "toggle", field: "showSeconds", label: tr("显示秒数", "Show seconds", "顯示秒數", "秒を表示") },
    choice("weekStart", tr("一周起始日", "Week starts on", "每週起始日", "週の開始曜日"), [
      { value: "sunday", label: tr("星期日", "Sunday", "星期日", "日曜日") }, { value: "monday", label: tr("星期一", "Monday", "星期一", "月曜日") },
    ]),
  ];
  return [
    { kind: "toggle", field: "showWeather", label: tr("显示天气", "Show weather", "顯示天氣", "天気を表示") },
    choice("weatherCity", tr("天气城市", "Weather city", "天氣城市", "天気の表示地域"), weatherCities.map(({ id, label }) => ({
      value: id,
      label: id === "system"
        ? tr(label, "System location", "系統設定", "システム設定")
        : weatherLocationLabel(label),
    }))),
  ];
}

export function SettingsApp({ width, height }: { width: number; height: number }) {
  const preferences = useDesktop((state) => state.preferences);
  const update = useDesktop((state) => state.updatePreferences);
  const preferencesStatus = useDesktop((state) => state.preferencesStatus);
  const show = useDesktop((state) => state.show);
  const colors = useTheme();
  const [tab, setTab] = useState(0);
  const [focused, setFocused] = useState(() => Array<number>(tabCount).fill(0));
  const [modalIndex, setModalIndex] = useState<number | null>(null);
  const compact = width < 28 || height < 9;
  const settings = compact ? [] : settingsFor(tab);
  const modal = modalIndex === null ? undefined : settingsFor(tab)[modalIndex];
  const back = () => show("home");

  function moveFocus(index: number) {
    if (!settings.length) return;
    setFocused((previous) => previous.map((value, item) =>
      item === tab ? Math.max(0, Math.min(settings.length - 1, index)) : value,
    ));
  }

  function activate(index: number) {
    const setting = settings[index];
    if (!setting) return;
    moveFocus(index);
    if (setting.kind === "toggle") update({ [setting.field]: !preferences[setting.field] });
    else setModalIndex(index);
  }

  useAppKeys(({ name, shift }) => {
    if (modal) return true;
    if (/^[1-3]$/.test(name)) setTab(Number(name) - 1);
    else if (name === "left" || (name === "tab" && shift)) setTab((tab + tabCount - 1) % tabCount);
    else if (name === "right" || name === "tab") setTab((tab + 1) % tabCount);
    else if (name === "up") moveFocus(focused[tab] - 1);
    else if (name === "down") moveFocus(focused[tab] + 1);
    else if (name === "home") moveFocus(0);
    else if (name === "end") moveFocus(settings.length - 1);
    else if (isSelectKey(name)) activate(focused[tab]);
    else if (isBackKey(name)) back();
    else return false;
    return true;
  });

  const status = {
    idle: "",
    saving: tr("正在保存", "Saving", "正在保存", "保存中"),
    saved: tr("已保存", "Saved", "已保存", "保存しました"),
    error: tr("设置保存失败", "Could not save settings", "儲存設定失敗", "設定を保存できませんでした"),
  }[preferencesStatus];
  const tabs = compact ? [] : [tr("1 外观", "1 Appearance", "1 外观", "1 外観"), tr("2 时钟", "2 Clock", "2 時鐘", "2 時計"), tr("3 天气", "3 Weather", "3 天氣", "3 天気")]
    .map((label, index) => ({ label, action: () => setTab(index) }));
  const rowHeight = height < 16 ? 2 : 3;
  const closeModal = () => setModalIndex(null);

  return (
    <Window width={width} height={height} title={tr("设置", "Settings", "設定", "設定")}
      status={status} tabs={tabs} activeTab={tab} back={back}
      overlay={modal?.kind === "choice" && <ChoiceMenu width={width} height={height} title={modal.label}
        items={modal.choices} selected={modal.selected(preferences)} cancel={closeModal}
        select={(index) => {
          closeModal();
          if (index !== modal.selected(preferences)) update(modal.choices[index].patch);
        }} />}>
      {() => compact ? <EnlargeTerminal width={width} /> : settings.map((setting, index) => {
        const active = index === focused[tab];
        const y = Math.floor((rowHeight - 1) / 2);
        const longestValue = setting.kind === "choice"
          ? Math.max(...setting.choices.map(({ label }) => Bun.stringWidth(label)))
          : 4;
        const valueWidth = Math.min(longestValue, Math.floor((width - 2) / 2));
        const valueX = width - valueWidth - 5;
        const label = setting.kind === "choice"
          ? setting.choices[setting.selected(preferences)]?.label ?? ""
          : preferences[setting.field] ? tr("开启", "On", "開啟", "オン") : tr("关闭", "Off", "關閉", "オフ");
        return (
          <box key={index} {...position(1, index * rowHeight, width - 2, rowHeight)}
            backgroundColor={active ? colors.subtleActive : colors.panel} onMouseDown={press(() => activate(index))}>
            <Label x={1} y={y} width={valueX - 2} fg={colors.ink}>{(active ? "› " : "  ") + setting.label}</Label>
            <Label x={valueX} y={y} width={valueWidth} fg={colors.accent} align="right">{label}</Label>
            {setting.kind === "choice" && <Label x={width - 4} y={y} width={1} fg={colors.accent}>›</Label>}
          </box>
        );
      })}
    </Window>
  );
}
