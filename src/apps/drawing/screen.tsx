import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useDesktop } from "../../desktop/store.ts";
import { isBackKey, useAppKeys, useTheme } from "../../ui/hooks.ts";
import { Button } from "../../ui/primitives.tsx";
import { EnlargeTerminal, Window } from "../../ui/window.tsx";
import type { ScreenProps } from "../types.ts";
import { Canvas } from "./canvas.tsx";
import { Drawing } from "./drawing.ts";
import { brushSizes, palette, type BrushSize } from "./tools.ts";

// Keep the sketch available when the user returns to the desktop and reopens Drawing.
const drawing = new Drawing();
type Swatch = (typeof palette)[number];

export function DrawingApp({ width, height }: ScreenProps): ReactNode {
  const { t } = useTranslation("drawing");
  const colors = useTheme();
  const show = useDesktop((state) => state.show);
  const [swatch, setSwatch] = useState<Swatch | null>(palette[0]);
  const [size, setSize] = useState<BrushSize>(brushSizes[0]);
  const back = () => show("home");

  useAppKeys(({ name }) => {
    if (!isBackKey(name)) return false;
    back();
    return true;
  });

  const sizeLabel = t(`sizes.${size.id}`);
  const status = swatch
    ? t("brushStatus", { color: t(`colors.${swatch.id}`), size: sizeLabel })
    : t("eraserStatus", { size: sizeLabel });
  const controlHeight = height >= 14 ? 2 : 1;

  return (
    <Window width={width} height={height} title={t("launcher.title")} status={status} back={back}>
      {({ width, height }) => {
        const innerWidth = width - 2;
        const canvasTop = 2 * controlHeight + 1;
        const canvasHeight = height - canvasTop - 1;
        if (width < 26 || canvasHeight < 1) return <EnlargeTerminal width={width} />;

        const eraserWidth = Math.max(8, Math.floor(innerWidth / 5));
        const paintWidth = innerWidth - eraserWidth;
        return (
          <>
            {palette.map((item, index) => {
              const left = Math.floor(index * paintWidth / palette.length);
              const right = Math.floor((index + 1) * paintWidth / palette.length);
              return (
                <Button key={item.id} x={1 + left} y={0} width={right - left} height={controlHeight}
                  fill={item.fill} fg={item.check} action={() => setSwatch(item)}>
                  {swatch === item ? "✓" : ""}
                </Button>
              );
            })}
            <Button x={1 + paintWidth} y={0} width={eraserWidth} height={controlHeight}
              fill={swatch === null ? colors.active : colors.marker}
              fg={swatch === null ? colors.onActive : colors.ink} action={() => setSwatch(null)}>
              {t("eraser")}
            </Button>
            {brushSizes.map((item, index) => {
              const left = Math.floor(index * innerWidth / brushSizes.length);
              const right = Math.floor((index + 1) * innerWidth / brushSizes.length);
              const selected = size === item;
              return (
                <Button key={item.id} x={1 + left} y={controlHeight} width={right - left} height={controlHeight}
                  fill={selected ? colors.active : colors.marker}
                  fg={selected ? colors.onActive : colors.ink} action={() => setSize(item)}>
                  {t(`sizes.${item.id}`)}
                </Button>
              );
            })}
            <Canvas x={1} y={canvasTop} width={innerWidth} height={canvasHeight}
              drawing={drawing} brush={{ ink: swatch?.fill ?? null, size }} />
          </>
        );
      }}
    </Window>
  );
}
