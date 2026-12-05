import { RGBA, type OptimizedBuffer } from "@opentui/core";
import type { ThemePalette } from "../../ui/theme.ts";
import type { Aquarium } from "./aquarium.ts";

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
const plants = [
  { position: 0.08, art: reed }, { position: 0.20, art: sprout },
  { position: 0.78, art: sprout }, { position: 0.90, art: reed },
];
const jellyfish = [
  ["  .---.", " /     \\", "(_______)", "  ) | (", " ~  ~  ~"],
  ["   .-.", "  /   \\", "  (___)", "   (|)", "   ~ ~"],
];
const smallJellyfish = [
  [" .-.", "(___)", " )|("],
  [" .-.", " (_)", " (|)"],
];

export class AquariumArt {
  private readonly background: RGBA;
  private readonly muted: RGBA;
  private readonly accent: RGBA;
  private readonly active: RGBA;
  private readonly fishColors: Record<Aquarium["fish"][number]["species"], RGBA>;

  constructor(theme: ThemePalette) {
    this.background = RGBA.fromHex(theme.paper);
    this.muted = RGBA.fromHex(theme.muted);
    this.accent = RGBA.fromHex(theme.accent);
    this.active = RGBA.fromHex(theme.active);
    this.fishColors = {
      goldfish: RGBA.fromHex(theme.alert),
      clownfish: this.accent,
      angelfish: this.active,
      guppy: this.muted,
    };
  }

  draw(buffer: OptimizedBuffer, tank: Aquarium) {
    const { width, height, floor, time } = tank;
    const { background, muted, accent, active, fishColors } = this;
    buffer.clear(background);

    function write(text: string, x: number, y: number, color: RGBA) {
      x = Math.round(x);
      y = Math.round(y);
      if (y < 0 || y >= height || x >= width || x + text.length <= 0) return;
      buffer.drawText(text.slice(Math.max(0, -x), width - x), Math.max(0, x), y, color, background);
    }

    function drawSprite(rows: readonly string[], x: number, y: number, color: RGBA) {
      for (const [row, line] of rows.entries()) {
        for (const run of line.matchAll(/\S+/g)) write(run[0], x + run.index, y + row, color);
      }
    }

    write(gravel.repeat(Math.ceil(width / gravel.length)), 0, height - 1, muted);
    for (const [index, { position, art }] of plants.entries()) {
      const rows = art.slice(-Math.min(art.length, Math.max(2, Math.floor(height / 3))));
      const current = Math.sin(time * 1.4 + index * 0.85);
      for (const [row, line] of rows.entries()) {
        const fromRoot = rows.length - 1 - row;
        const sway = current * Math.min(2, fromRoot * 0.62);
        write(line, width * position + sway, floor - fromRoot, muted);
      }
    }

    for (let index = 0; index < 6; index++) {
      const depth = 1 - (time * (0.12 + index % 2 * 0.05) + index * 0.28) % 1;
      const x = width * (0.15 + (index * 37 % 72) / 100) + Math.sin(time + index);
      write(index % 2 ? "." : "O", x, depth * (floor - 1), muted);
    }

    const compactJelly = width < 35 || height < 12;
    const pulse = Math.sin(time * 2.6);
    const jelly = (compactJelly ? smallJellyfish : jellyfish)[pulse >= 0 ? 0 : 1];
    const jellyX = width * (0.37 + (compactJelly ? 0.07 : 0.13) * Math.sin(time * 0.38));
    const jellyY = (floor + 1 - jelly.length) * (0.12 + 0.07 * Math.sin(time * 0.75)) - pulse * 0.25;
    drawSprite(jelly, jellyX - (compactJelly ? 2 : 4), height < 9 ? 0 : Math.max(0, jellyY), active);

    for (const [index, { x, y, facing, sprite, species }] of tank.fish.entries()) {
      const frames = facing === 1 ? sprite.right : sprite.left;
      const rows = frames[Math.sin(time * 7 + index) > 0.5 ? 1 : 0];
      const left = x - (sprite.width - 1) / 2;
      const top = y - sprite.halfHeight;
      drawSprite(rows, left, top, fishColors[species]);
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
