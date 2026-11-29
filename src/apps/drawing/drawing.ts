import type { Brush, Ink } from "./tools.ts";

export type Point = { x: number; y: number };
type Bounds = { width: number; height: number };

// One terminal cell holds two independently colored pixels stacked vertically.
export class Drawing {
  private readonly rows = new Map<number, Map<number, Ink>>();

  pixel(x: number, y: number): Ink | undefined {
    return this.rows.get(y)?.get(x);
  }

  private setPixel(x: number, y: number, ink: Ink | null): boolean {
    let row = this.rows.get(y);
    if (ink === null) {
      if (!row?.delete(x)) return false;
      if (!row.size) this.rows.delete(y);
      return true;
    }
    if (!row) {
      row = new Map();
      this.rows.set(y, row);
    }
    if (row.get(x) === ink) return false;
    row.set(x, ink);
    return true;
  }

  stroke(from: Point, to: Point, brush: Brush, { width, height }: Bounds): Set<number> {
    const changedCells = new Set<number>();
    const pixelHeight = height * 2;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const steps = Math.max(1, Math.abs(dx), Math.abs(dy));
    const radius = (brush.size.diameter - 1) / 2;

    for (let step = 0; step <= steps; step++) {
      const x = Math.round(from.x + dx * step / steps);
      const y = Math.round(from.y + dy * step / steps);
      if (x < 0 || x >= width || y < 0 || y >= pixelHeight) continue;

      for (let offsetY = -radius; offsetY <= radius; offsetY++) {
        for (let offsetX = -radius; offsetX <= radius; offsetX++) {
          if (offsetX ** 2 + offsetY ** 2 > radius ** 2) continue;
          const px = x + offsetX;
          const py = y + offsetY;
          if (px >= 0 && px < width && py >= 0 && py < pixelHeight && this.setPixel(px, py, brush.ink)) {
            changedCells.add(Math.floor(py / 2) * width + px);
          }
        }
      }
    }
    return changedCells;
  }
}
