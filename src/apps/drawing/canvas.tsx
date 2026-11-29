import { FrameBufferRenderable, RGBA, type MouseEvent } from "@opentui/core";
import { extend, useBlur } from "@opentui/react";
import { useLayoutEffect, useRef } from "react";
import { position } from "../../ui/primitives.tsx";
import type { Drawing, Point } from "./drawing.ts";
import { palette, paper, type Brush, type Ink } from "./tools.ts";

declare module "@opentui/react" {
  interface OpenTUIComponents {
    "drawing-surface": typeof FrameBufferRenderable;
  }
}

extend({ "drawing-surface": FrameBufferRenderable });

const background = RGBA.fromHex(paper);
const inks = new Map<Ink, RGBA>(palette.map(({ fill }) => [fill, RGBA.fromHex(fill)]));

type CanvasProps = { x: number; y: number; width: number; height: number; drawing: Drawing; brush: Brush };

function drawCell(surface: FrameBufferRenderable, drawing: Drawing, x: number, y: number) {
  const top = drawing.pixel(x, 2 * y);
  const bottom = drawing.pixel(x, 2 * y + 1);
  const topColor = top ? inks.get(top)! : background;
  const bottomColor = bottom ? inks.get(bottom)! : background;
  surface.frameBuffer.setCell(x, y, top === bottom ? " " : "▀", topColor, bottomColor);
}

export function Canvas({ x, y, width, height, drawing, brush }: CanvasProps) {
  const renderable = useRef<FrameBufferRenderable>(null);
  const stroke = useRef<{ last: Point; brush: Brush } | null>(null);

  function endStroke() {
    stroke.current = null;
  }

  function repaint(surface = renderable.current) {
    if (!surface) return;
    endStroke();
    const { width, height } = surface.frameBuffer;
    surface.frameBuffer.clear(background);
    for (let row = 0; row < height; row++) {
      for (let column = 0; column < width; column++) {
        if (drawing.pixel(column, 2 * row) || drawing.pixel(column, 2 * row + 1)) {
          drawCell(surface, drawing, column, row);
        }
      }
    }
    surface.requestRender();
  }

  useLayoutEffect(() => {
    repaint();
  }, [drawing]);
  useBlur(endStroke);

  function paint(event: MouseEvent, start: boolean) {
    const surface = renderable.current;
    if (!surface || event.button !== 0) return;
    const point = { x: event.x - surface.screenX, y: 2 * (event.y - surface.screenY) + 1 };
    const active = start ? { last: point, brush } : stroke.current;
    if (!active) return;
    event.stopPropagation();
    event.preventDefault();
    const bounds = surface.frameBuffer;
    const changed = drawing.stroke(active.last, point, active.brush, bounds);
    active.last = point;
    stroke.current = active;

    for (const cell of changed) {
      drawCell(surface, drawing, cell % bounds.width, Math.floor(cell / bounds.width));
    }
    if (changed.size) surface.requestRender();
  }

  return (
    <drawing-surface id="drawing-canvas" ref={renderable} {...position(x, y, width, height)}
      onSizeChange={function () { repaint(this); }}
      onMouseDown={(event) => paint(event, true)}
      onMouseDrag={(event) => paint(event, false)}
      onMouseDragEnd={endStroke}
      onMouseUp={endStroke}
    />
  );
}
