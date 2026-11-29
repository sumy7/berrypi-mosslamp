import { useTranslation } from "react-i18next";
import { useState, type ReactNode } from "react";
import { useDesktop } from "../../desktop/store.ts";
import { ChoiceMenu } from "../../ui/choice-menu.tsx";
import { isBackKey, isSelectKey, useAppKeys, useTheme } from "../../ui/hooks.ts";
import { Label, position, press } from "../../ui/primitives.tsx";
import { EnlargeTerminal, Window } from "../../ui/window.tsx";
import type { ScreenProps } from "../types.ts";
import { settingsFor, tabCount } from "./config.ts";

export function SettingsApp({ width, height }: ScreenProps): ReactNode {
  const { t } = useTranslation(["settings", "weather"]);
  const preferences = useDesktop((state) => state.preferences);
  const update = useDesktop((state) => state.updatePreferences);
  const preferencesStatus = useDesktop((state) => state.preferencesStatus);
  const show = useDesktop((state) => state.show);
  const colors = useTheme();
  const [tab, setTab] = useState(0);
  const [focused, setFocused] = useState(() => Array<number>(tabCount).fill(0));
  const [modalIndex, setModalIndex] = useState<number | null>(null);
  const compact = width < 28 || height < 9;
  const options = settingsFor(t, tab);
  const settings = compact ? [] : options;
  const modal = modalIndex === null ? undefined : options[modalIndex];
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
    saving: t("status.saving"),
    saved: t("status.saved"),
    error: t("status.error"),
  }[preferencesStatus];
  const tabs = compact ? [] : [t("tabs.appearance"), t("tabs.clock"), t("tabs.weather")]
    .map((label, index) => ({ label, action: () => setTab(index) }));
  const rowHeight = height < 16 ? 2 : 3;
  const closeModal = () => setModalIndex(null);

  return (
    <Window width={width} height={height} title={t("launcher.title")}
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
          : preferences[setting.field] ? t("on") : t("off");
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
