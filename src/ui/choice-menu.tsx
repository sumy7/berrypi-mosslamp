import { RGBA, type ScrollBoxRenderable } from "@opentui/core";
import { useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { isBackKey, isSelectKey, useAppKeys, useTheme } from "./hooks.ts";
import { Button, Label, position, press, ScrollList } from "./primitives.tsx";

export type ChoiceItem = { label: string; swatches?: readonly string[] };

type ChoiceMenuProps = {
  width: number;
  height: number;
  title: string;
  items: readonly ChoiceItem[];
  selected: number;
  select: (index: number) => void;
  cancel: () => void;
};

const shade = RGBA.fromValues(0, 0, 0, 0.48);
const rowHeight = 2;

export function ChoiceMenu({ width, height, title, items, selected, select, cancel }: ChoiceMenuProps) {
  const { t } = useTranslation();
  const colors = useTheme();
  const list = useRef<ScrollBoxRenderable>(null);
  const [focused, setFocused] = useState(Math.max(0, selected));
  const panelWidth = Math.min(width - 4, 46);
  const titleHeight = height < 16 ? 1 : 2;
  const footerHeight = 2;
  const visibleRows = Math.min(items.length, Math.max(0, Math.floor((Math.min(height - 2, 18) - titleHeight - footerHeight) / rowHeight)));
  const listHeight = visibleRows * rowHeight;
  const panelHeight = titleHeight + listHeight + footerHeight;
  const scrolling = visibleRows < items.length;
  const barWidth = scrolling ? 3 : 0;
  const rowWidth = panelWidth - barWidth;

  useLayoutEffect(() => {
    if (scrolling) list.current?.scrollChildIntoView("choice-row-" + focused);
  }, [focused, scrolling, visibleRows]);

  function focus(index: number) {
    setFocused(Math.max(0, Math.min(items.length - 1, index)));
  }

  useAppKeys(({ name }) => {
    if (isBackKey(name)) cancel();
    else if (name === "up") focus(focused - 1);
    else if (name === "down") focus(focused + 1);
    else if (name === "home") focus(0);
    else if (name === "end") focus(items.length - 1);
    else if (name === "pageup") focus(focused - visibleRows);
    else if (name === "pagedown") focus(focused + visibleRows);
    else if (isSelectKey(name) && visibleRows > 0) select(focused);
    return true;
  });

  if (panelWidth < 1 || panelHeight > height) return null;

  return (
    <box {...position(0, 0, width, height)} zIndex={1} backgroundColor={shade}
      onMouseDown={press(cancel)} onMouseScroll={(event) => event.stopPropagation()}>
      <box {...position(Math.floor((width - panelWidth) / 2), Math.floor((height - panelHeight) / 2), panelWidth, panelHeight)}
        backgroundColor={colors.panel} onMouseDown={(event) => event.stopPropagation()}>
        <box {...position(0, 0, panelWidth, titleHeight)} backgroundColor={colors.forest}>
          <Label x={1} width={panelWidth - 2} fg={colors.chromeText}>{title}</Label>
        </box>
        <ScrollList ref={list} {...position(0, titleHeight, panelWidth, listHeight)}
          scrollY={scrolling} backgroundColor={colors.panel} barWidth={barWidth} track={colors.track} thumb={colors.active}>
          {items.map(({ label, swatches }, index) => {
            const swatchWidth = swatches ? swatches.length * 2 + 1 : 0;
            const checked = index === selected;
            return (
              <box key={index} id={"choice-row-" + index} width="100%" height={rowHeight} flexShrink={0}
                backgroundColor={index === focused ? colors.subtleActive : colors.panel} onMouseDown={press(() => select(index))}>
                <Label x={1} width={rowWidth - swatchWidth - 2} fg={checked ? colors.accent : colors.ink}>
                  {`[${checked ? "x" : " "}] ${label}`}
                </Label>
                {swatches?.map((fill, swatch) => (
                  <box key={swatch} {...position(rowWidth - swatchWidth + swatch * 2, 0, 2, 1)} backgroundColor={fill} />
                ))}
              </box>
            );
          })}
        </ScrollList>
        <Button x={0} y={titleHeight + listHeight} width={panelWidth} height={footerHeight}
          fill={colors.forest} fg={colors.chromeText} action={cancel}>
          {t("common.cancelButton")}
        </Button>
      </box>
    </box>
  );
}
