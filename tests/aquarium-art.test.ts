import { expect, test } from "bun:test";
import { FrameBufferRenderable, RGBA } from "@opentui/core";
import { createTestRenderer } from "@opentui/core/testing";
import { Aquarium } from "../src/apps/aquarium/aquarium.ts";
import { AquariumArt } from "../src/apps/aquarium/art.ts";
import { themePalette } from "../src/ui/theme.ts";

test("the aquarium animates the jellyfish and plant tips and uses the active theme for fish", async () => {
  const width = 84;
  const height = 22;
  const terminal = await createTestRenderer({ width, height });
  const surface = new FrameBufferRenderable(terminal.renderer, { width, height });
  terminal.renderer.root.add(surface);
  const tank = new Aquarium(() => 0.5);
  tank.resize(width, height);

  try {
    for (const id of ["paper", "ocean"] as const) {
      const palette = themePalette(id);
      new AquariumArt(palette).draw(surface.frameBuffer, tank);
      await terminal.renderOnce();
      const spans = terminal.captureSpans().lines.flatMap(({ spans }) => spans);
      for (const [mark, color] of [
        [">==)", palette.alert], ["||", palette.accent], ["<o", palette.active], [">...", palette.muted],
      ]) {
        const foreground = RGBA.fromHex(color);
        expect(spans.some(({ text, fg }) => text.includes(mark) && fg.equals(foreground))).toBe(true);
      }
    }

    const before = terminal.captureCharFrame().split("\n");
    const openRow = before.find((line) => line.includes("(_______)"))!;
    expect(openRow).toBeDefined();
    tank.time = 1.65;
    new AquariumArt(themePalette("ocean")).draw(surface.frameBuffer, tank);
    await terminal.renderOnce();
    const after = terminal.captureCharFrame().split("\n");
    const closedRow = after.find((line) => line.includes("(___)"))!;
    expect(closedRow).toBeDefined();
    expect(closedRow.indexOf("(___)") + 2).toBeGreaterThan(openRow.indexOf("(_______)") + 4);
    expect(after[tank.floor - 5].lastIndexOf("/")).not.toBe(before[tank.floor - 5].lastIndexOf("/"));
    expect(after[tank.floor]).toBe(before[tank.floor]);
  } finally {
    await terminal.dispose();
  }
});
