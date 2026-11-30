import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useDesktop } from "../../desktop/store.ts";
import { isBackKey, useAppKeys, useTheme } from "../../ui/hooks.ts";
import { Button, position } from "../../ui/primitives.tsx";
import { EnlargeTerminal, Window } from "../../ui/window.tsx";
import type { ScreenProps } from "../types.ts";
import { Canvas } from "./canvas.tsx";
import { Drawing } from "./drawing.ts";
import { brushSizes, palette, type BrushSize } from "./tools.ts";

// Keep the sketch available when the user returns to the desktop and reopens Drawing.
const drawing = new Drawing();
type Swatch = (typeof palette)[number];

function pixelIcon(pixels: readonly string[]): string {
  const blocks = [" ", "▀", "▄", "█"];
  const rows: string[] = [];
  for (let y = 0; y < pixels.length; y += 2) {
    rows.push(Array.from(pixels[y], (pixel, x) =>
      blocks[Number(pixel === "#") + 2 * Number(pixels[y + 1]?.[x] === "#")],
    ).join(""));
  }
  return rows.join("\n");
}

const tools = [
  { id: "brush", icon: pixelIcon(["....##", "...##.", ".###..", "###..."]) },
  { id: "eraser", icon: pixelIcon(["..####.", ".###.##", "##.###.", ".####.."]) },
] as const;

const sizeIcons = brushSizes.map(({ diameter }) => {
  const radius = (diameter - 1) / 2;
  return pixelIcon(Array.from({ length: 6 }, (_, y) =>
    Array.from({ length: 5 }, (_, x) => (x - 2) ** 2 + (y - 2) ** 2 <= radius ** 2 ? "#" : ".").join(""),
  ));
});

export function DrawingApp({ width, height }: ScreenProps): ReactNode {
  const { t } = useTranslation("drawing");
  const colors = useTheme();
  const show = useDesktop((state) => state.show);
  const [swatch, setSwatch] = useState<Swatch>(palette[0]);
  const [tool, setTool] = useState<(typeof tools)[number]["id"]>("brush");
  const [size, setSize] = useState<BrushSize>(brushSizes[0]);
  const back = () => show("home");

  useAppKeys(({ name }) => {
    if (!isBackKey(name)) return false;
    back();
    return true;
  });

  return (
    <Window width={width} height={height} title={t("launcher.title")} back={back}>
      {({ width, height }) => {
        if (width < 26 || height < 8) return <EnlargeTerminal width={width} />;

        const inset = height >= 13 ? 1 : 0;
        const canvasHeight = height - 2 * inset;
        const toolbarWidth = Math.max(17, Math.min(24, Math.floor(width / 4)));
        const toolbarLeft = width - toolbarWidth - 1;
        const leftWidth = Math.floor((toolbarWidth - 1) / 2);
        const columnStarts = [0, leftWidth + 1];
        const columnWidths = [leftWidth, toolbarWidth - leftWidth - 1];
        const swatchHeight = height >= 16 ? 2 : 1;
        const toolHeight = 2 + inset;
        const toolsTop = Math.ceil(palette.length / 2) * swatchHeight + inset;
        const sizesTop = toolsTop + toolHeight + inset;
        const sizeWidth = toolbarWidth - (brushSizes.length - 1);

        return (
          <>
            <Canvas x={1} y={inset} width={toolbarLeft - 2} height={canvasHeight}
              drawing={drawing} brush={{ ink: tool === "brush" ? swatch.fill : null, size }} />
            <box {...position(toolbarLeft, inset, toolbarWidth, canvasHeight)} backgroundColor={colors.panel}>
              {palette.map((item, index) => (
                <Button key={item.id} x={columnStarts[index % 2]} y={Math.floor(index / 2) * swatchHeight}
                  width={columnWidths[index % 2]} height={swatchHeight} fill={item.fill} fg={item.check}
                  action={() => { setSwatch(item); setTool("brush"); }}>
                  {swatch === item ? "✓" : ""}
                </Button>
              ))}
              {tools.map(({ id, icon }, index) => (
                <Button key={id} x={columnStarts[index]} y={toolsTop} width={columnWidths[index]} height={toolHeight}
                  fill={tool === id ? colors.active : colors.marker} fg={tool === id ? colors.onActive : colors.ink}
                  action={() => setTool(id)}>
                  {icon}
                </Button>
              ))}
              {brushSizes.map((item, index) => {
                const left = Math.floor(index * sizeWidth / brushSizes.length);
                const right = Math.floor((index + 1) * sizeWidth / brushSizes.length);
                return (
                  <Button key={item.id} x={left + index} y={sizesTop} width={right - left} height={3}
                    fill={size === item ? colors.active : colors.marker} fg={size === item ? colors.onActive : colors.ink}
                    action={() => setSize(item)}>
                    {sizeIcons[index]}
                  </Button>
                );
              })}
            </box>
          </>
        );
      }}
    </Window>
  );
}
