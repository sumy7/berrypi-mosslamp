import type { OptimizedBuffer } from "@opentui/core";
import { useRenderer } from "@opentui/react";
import { useLayoutEffect } from "react";
import { useDesktop } from "../../desktop/store.ts";
import type { WidgetProps } from "../types.ts";
import { bouncePosition, petSpeedMultiplier } from "./model.ts";
import { loadSprite } from "./sprite.ts";

const animationFps = 12;
const walkFrames = [0, 1, 0, 1, 0, 1, 2, 3];
const bobOffsets = [0, 0, 1, 1, 1, 0];

type PetWidgetProps = WidgetProps & { maxRows?: number; followCpuLoad?: boolean };

export function PetWidget({
  x, y, width, height, mode, maxRows = mode === "overview" ? 9 : 6, followCpuLoad = false,
}: PetWidgetProps) {
  const renderer = useRenderer();
  const pet = useDesktop((state) => state.preferences.pet);

  useLayoutEffect(() => {
    if (width < 1 || height < 1) return;
    const fittedRows = Math.max(1, Math.min(maxRows, Math.floor(height * 0.55), Math.floor(width * 0.275)));
    const rows = Math.ceil(fittedRows / 2);
    const columns = Math.ceil(Math.min(fittedRows * 2, width) / 2);
    const maxX = width - columns;
    const canBob = height > rows;
    let sprite: Awaited<ReturnType<typeof loadSprite>> = [];
    let closed = false;
    let animationTime = 0;

    function paint(buffer: OptimizedBuffer) {
      if (!sprite.length) return;
      const step = Math.floor(animationTime / 160);
      const bobbing = sprite.length === 1 && canBob;
      const bob = bobbing ? bobOffsets[step % bobOffsets.length] : 0;
      const maxY = height - rows - Number(bobbing);
      const seconds = animationTime / 1000;
      const left = x + bouncePosition(maxX / 4 + seconds * 11.4, maxX);
      const top = y + bouncePosition(maxY / 3 + seconds * 4.3, maxY) + bob;
      const index = sprite.length === 4 ? walkFrames[step % walkFrames.length] : step % sprite.length;
      for (const { x, y, glyph, fg, bg } of sprite[index]) {
        buffer.setCellWithAlphaBlending(left + x, top + y, glyph, fg, bg);
      }
    }

    // Painting after the layout keeps the existing widgets' mouse hit targets intact.
    renderer.addPostProcessFn(paint);
    const stop = renderer.onAnimationTick(animationFps, (deltaTime) => {
      const cpuPercent = followCpuLoad ? useDesktop.getState().status?.cpu.percent ?? null : null;
      animationTime += deltaTime * petSpeedMultiplier(cpuPercent);
    });
    void loadSprite(pet, columns, rows).then((frames) => {
      if (closed) return;
      sprite = frames;
      renderer.requestRender();
    }).catch((error) => {
      if (!closed) console.error("Failed to load desktop pet", error);
    });

    return () => {
      closed = true;
      stop();
      renderer.removePostProcessFn(paint);
    };
  }, [renderer, pet, x, y, width, height, maxRows, followCpuLoad]);

  return null;
}
