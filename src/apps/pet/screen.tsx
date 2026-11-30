import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useDesktop } from "../../desktop/store.ts";
import { ChoiceMenu } from "../../ui/choice-menu.tsx";
import { isBackKey, isSelectKey, useAppKeys, useTheme } from "../../ui/hooks.ts";
import { Label, position, press } from "../../ui/primitives.tsx";
import { EnlargeTerminal, Window } from "../../ui/window.tsx";
import type { ScreenProps } from "../types.ts";
import { petIds } from "./model.ts";
import { PetWidget } from "./widget.tsx";

export const saverBackground = "#000000";

export function PetSaver({ width, height }: ScreenProps) {
  const show = useDesktop((state) => state.show);
  const close = () => show("pet");
  const maxRows = Math.min(16, Math.floor(height * 0.45));
  useAppKeys(() => { close(); return true; });

  return (
    <box {...position(0, 0, width, height)} backgroundColor={saverBackground} onMouseDown={press(close)}>
      <PetWidget x={0} y={0} width={width} height={height} mode="overview" maxRows={maxRows} />
    </box>
  );
}

export function PetScreen({ width, height }: ScreenProps) {
  const { t } = useTranslation(["pet", "settings"]);
  const colors = useTheme();
  const pet = useDesktop((state) => state.preferences.pet);
  const showPet = useDesktop((state) => state.preferences.showPet);
  const update = useDesktop((state) => state.updatePreferences);
  const status = useDesktop((state) => state.preferencesStatus);
  const show = useDesktop((state) => state.show);
  const [focus, setFocus] = useState(0);
  const [pickingPet, setPickingPet] = useState(false);
  const compact = width < 28 || height < 8;
  const back = () => show("home");
  const options = [
    { label: t("showOnDesktop"), value: t(showPet ? "settings:on" : "settings:off"),
      action: () => update({ showPet: !showPet }) },
    { label: t("choosePet"), value: t(`pets.${pet}`), action: () => setPickingPet(true) },
    { label: t("startSaver"), action: () => show("pet-saver") },
  ];

  function activate(index: number) {
    setFocus(index);
    options[index].action();
  }

  useAppKeys(({ name, shift }) => {
    if (pickingPet && !compact) return true;
    if (isBackKey(name)) back();
    else if (compact) return false;
    else if (name === "up" || (name === "tab" && shift)) setFocus((focus + options.length - 1) % options.length);
    else if (name === "down" || name === "tab") setFocus((focus + 1) % options.length);
    else if (isSelectKey(name)) activate(focus);
    else return false;
    return true;
  });

  return (
    <Window width={width} height={height} title={t("launcher.title")} back={back}
      status={status === "idle" ? "" : t(`settings:status.${status}`)}
      overlay={pickingPet && !compact && <ChoiceMenu width={width} height={height} title={t("choosePet")}
        items={petIds.map((id) => ({ label: t(`pets.${id}`) }))} selected={petIds.indexOf(pet)}
        cancel={() => setPickingPet(false)} select={(index) => {
          setPickingPet(false);
          if (petIds[index] !== pet) update({ pet: petIds[index] });
        }} />}>
      {({ height: bodyHeight }) => {
        if (compact) return <EnlargeTerminal width={width} />;

        const rowHeight = Math.min(3, Math.floor(bodyHeight / options.length));
        const rowWidth = width - 2;
        const y = Math.floor((rowHeight - 1) / 2);
        return options.map(({ label, value }, index) => {
          const active = focus === index;
          const valueWidth = value ? Math.min(Bun.stringWidth(value), Math.floor(rowWidth / 2)) : 0;
          return (
            <box key={label} {...position(1, index * rowHeight, rowWidth, rowHeight)}
              backgroundColor={active ? colors.subtleActive : colors.panel}
              onMouseDown={press(() => activate(index))}>
              <Label x={1} y={y} width={rowWidth - valueWidth - 4} fg={colors.ink}>{(active ? "› " : "  ") + label}</Label>
              {value && <Label x={rowWidth - valueWidth - 1} y={y} width={valueWidth} fg={colors.accent}>{value}</Label>}
            </box>
          );
        });
      }}
    </Window>
  );
}
