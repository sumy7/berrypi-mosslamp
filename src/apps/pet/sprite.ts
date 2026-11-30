import { NativeImage, RGBA } from "@opentui/core";
import type { PetId } from "./model.ts";

type SpriteCell = { x: number; y: number; glyph: string; fg: RGBA; bg: RGBA };
type SpriteFrame = readonly SpriteCell[];

const transparent = RGBA.fromInts(0, 0, 0, 0);
const systemLogo = "/usr/share/raspberrypi-artwork/raspberry-pi-logo.png";

async function openSheet(pet: PetId) {
  if (pet === "raspberrypi") {
    const image = await NativeImage.load(new URL("./assets/raspberrypi-board.png", import.meta.url));
    return { image, count: 2 };
  }
  if (pet === "raspberrypi-fruit") {
    const image = await NativeImage.load(systemLogo)
      .catch(() => NativeImage.load(new URL("./assets/raspberry-fruit.png", import.meta.url)));
    return { image, count: 1 };
  }
  const image = await NativeImage.load(new URL("./assets/mosslamp.png", import.meta.url));
  return { image, count: 4 };
}

function renderFrame(source: NativeImage, columns: number, rows: number): SpriteFrame {
  const scale = Math.min(columns / source.width, rows * 2 / source.height);
  const width = Math.max(1, Math.round(source.width * scale));
  const height = Math.max(1, Math.round(source.height * scale));
  const left = Math.floor((columns - width) / 2);
  const top = Math.floor((rows * 2 - height) / 2);
  const resized = source.resize({ width, height, kernel: "area" });
  const pixels = new Uint8Array(width * height * 4);
  try {
    resized.copyTo(pixels);
  } finally {
    resized.dispose();
  }

  function colorAt(x: number, y: number) {
    if (y < 0 || y >= height) return null;
    const index = (y * width + x) * 4;
    const alpha = pixels[index + 3];
    return alpha < 24 ? null : RGBA.fromInts(pixels[index], pixels[index + 1], pixels[index + 2], alpha);
  }

  // Each cell holds two pixels. Fully transparent cells leave the desktop visible.
  const frame: SpriteCell[] = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < width; x++) {
      const upper = colorAt(x, y * 2 - top);
      const lower = colorAt(x, y * 2 + 1 - top);
      if (upper) frame.push({ x: left + x, y, glyph: "▀", fg: upper, bg: lower ?? transparent });
      else if (lower) frame.push({ x: left + x, y, glyph: "▄", fg: lower, bg: transparent });
    }
  }
  return frame;
}

export async function loadSprite(pet: PetId, columns: number, rows: number): Promise<SpriteFrame[]> {
  const { image, count } = await openSheet(pet);
  try {
    if (count === 1) return [renderFrame(image, columns, rows)];
    const width = image.width / count;
    return Array.from({ length: count }, (_, index) => {
      const frame = image.extract({ left: index * width, top: 0, width, height: image.height });
      try {
        return renderFrame(frame, columns, rows);
      } finally {
        frame.dispose();
      }
    });
  } finally {
    image.dispose();
  }
}
