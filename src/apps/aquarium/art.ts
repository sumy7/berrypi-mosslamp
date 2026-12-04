import { RGBA, type OptimizedBuffer } from "@opentui/core";
import type { ThemePalette } from "../../ui/theme.ts";
import type { Aquarium } from "./aquarium.ts";
import { fishArt } from "./fish.ts";

const reed = [
  "  /",
  "\\ | /",
  " \\|/",
  "  | /",
  " \\|/",
  "  |",
];
const sprout = ["\\|/", " |"];
const gravel = "--.,-...---,.-...";

export class AquariumArt {
  private readonly background: RGBA;
  private readonly ink: RGBA;
  private readonly muted: RGBA;
  private readonly accent: RGBA;

  constructor(theme: ThemePalette) {
    this.background = RGBA.fromHex(theme.paper);
    this.ink = RGBA.fromHex(theme.ink);
    this.muted = RGBA.fromHex(theme.muted);
    this.accent = RGBA.fromHex(theme.accent);
  }

  draw(buffer: OptimizedBuffer, tank: Aquarium) {
    const { width, height, floor, time } = tank;
    const { background, ink, muted, accent } = this;
    buffer.clear(background);

    function write(text: string, x: number, y: number, color: RGBA) {
      x = Math.round(x);
      y = Math.round(y);
      if (y < 0 || y >= height || x >= width || x + text.length <= 0) return;
      buffer.drawText(text.slice(Math.max(0, -x), width - x), Math.max(0, x), y, color, background);
    }

    write(gravel.repeat(Math.ceil(width / gravel.length)), 0, height - 1, muted);
    for (const [x, plant] of [
      [width * 0.08, reed], [width * 0.20, sprout], [width * 0.78, sprout], [width * 0.90, reed],
    ] as const) {
      const rows = plant.slice(-Math.min(plant.length, Math.max(2, Math.floor(height / 3))));
      for (const [row, line] of rows.entries()) write(line, x, floor - rows.length + 1 + row, muted);
    }

    for (let index = 0; index < 6; index++) {
      const depth = 1 - (time * (0.12 + index % 2 * 0.05) + index * 0.28) % 1;
      const x = width * (0.15 + (index * 37 % 72) / 100) + Math.sin(time + index);
      write(index % 2 ? "." : "O", x, depth * (floor - 1), muted);
    }

    for (const [index, { x, y, facing, length }] of tank.fish.entries()) {
      const rows = fishArt(length, facing, Math.sin(time * 7 + index) > 0.5);
      const left = x - (length - 1) / 2;
      const top = y - Math.floor(rows.length / 2);
      for (const [row, line] of rows.entries()) {
        for (const run of line.matchAll(/\S+/g)) write(run[0], left + run.index, top + row, ink);
      }
    }

    for (const { x, y, age } of tank.ripples) {
      const radius = 1 + age * 9;
      write("~", x - radius, y, muted);
      write("~", x + radius, y, muted);
    }
    for (const { x, y } of tank.bites) write("+", x, y - 1, accent);
    for (const { x, y } of tank.pellets) write("*", x, y, accent);
  }
}
