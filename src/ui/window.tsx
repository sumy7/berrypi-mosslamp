import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useTheme } from "./hooks.ts";
import { Button, Label, position } from "./primitives.tsx";

type WindowAction = { label: string; action: () => void };
type Body = { width: number; height: number; top: number };
type WindowProps = {
  width: number;
  height: number;
  title: string;
  status?: string;
  tabs?: readonly WindowAction[];
  activeTab?: number;
  back?: () => void;
  menu?: readonly WindowAction[];
  menuRows?: number;
  overlay?: ReactNode;
  children: (body: Body) => ReactNode;
};

export function Window({ width, height, title, status = "", tabs = [], activeTab = 0,
  back, menu = [], menuRows, overlay, children }: WindowProps) {
  const { t } = useTranslation();
  const colors = useTheme();
  const actions = back
    ? [{ label: t("common.homeButton"), action: back }, ...menu]
    : menu;
  const barHeight = height < 16 ? 1 : 2;
  const titleHeight = Math.min(1, height);
  const menuHeight = actions.length ? Math.min(menuRows ?? barHeight, height - titleHeight) : 0;
  const tabHeight = tabs.length ? Math.min(barHeight, height - titleHeight - menuHeight) : 0;
  const top = titleHeight + tabHeight;
  const bodyHeight = height - top - menuHeight;
  const headerWidth = Math.max(0, width - 2);
  const statusWidth = Math.min(27, Math.floor(headerWidth * 0.62));
  const titleWidth = status ? Math.max(0, headerWidth - statusWidth - 1) : headerWidth;

  function bar(items: readonly WindowAction[], y: number, h: number, isTab: boolean) {
    if (!h) return null;
    const fill = isTab ? colors.marker : colors.forest;
    return (
      <box {...position(0, y, width, h)} backgroundColor={fill}>
        {items.map(({ label, action }, index) => {
          const left = Math.floor(index * width / items.length);
          const end = Math.floor((index + 1) * width / items.length);
          const active = isTab && index === activeTab;
          return (
            <Button key={index} x={left} y={0} width={end - left} height={h} action={action}
              fill={active ? colors.active : fill} fg={active ? colors.onActive : isTab ? colors.ink : colors.chromeText}>
              {label}
            </Button>
          );
        })}
      </box>
    );
  }

  return (
    <box {...position(0, 0, width, height)} backgroundColor={colors.paper}>
      <box {...position(0, 0, width, titleHeight)} backgroundColor={colors.forest}>
        <Label x={1} width={titleWidth} fg={colors.chromeText}>{title}</Label>
        {status && <Label x={width - statusWidth - 1} width={statusWidth} fg={colors.chromeText} align="right">{status}</Label>}
      </box>
      {bar(tabs, titleHeight, tabHeight, true)}
      <box {...position(0, top, width, bodyHeight)} backgroundColor={colors.paper} overflow="hidden">
        {bodyHeight > 0 && children({ width, height: bodyHeight, top })}
      </box>
      {bar(actions, height - menuHeight, menuHeight, false)}
      {overlay}
    </box>
  );
}

export function EnlargeTerminal({ width }: { width: number }) {
  const { t } = useTranslation();
  const colors = useTheme();
  return (
    <Label x={1} width={width - 2} fg={colors.ink}>
      {t("common.enlargeTerminal")}
    </Label>
  );
}
