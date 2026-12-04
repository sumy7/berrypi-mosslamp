export type Facing = -1 | 1;
export const minFishLength = 5;

const mirror: Record<string, string> = {
  "<": ">", ">": "<", "(": ")", ")": "(", "/": "\\", "\\": "/", "{": "}", "}": "{",
};

export function fishHalfHeight(length: number) {
  // A terminal row is taller than a column, so length grows faster than height.
  return Math.floor((length - 3) / 6);
}

export function fishArt(length: number, facing: Facing = 1, wag = false): string[] {
  const width = Math.max(minFishLength, Math.round(length));
  const halfHeight = fishHalfHeight(width);
  const tail = wag ? "}" : ">";
  const rows: string[] = [];

  if (!halfHeight) {
    rows.push(tail + "<" + "(".repeat(width - 4) + "o>");
  } else {
    const tailWidth = Math.floor(width / 4);
    const radius = (width - tailWidth - 1) / 2;
    const center = tailWidth + radius;
    for (let row = -halfHeight; row <= halfHeight; row++) {
      const depth = Math.abs(row);
      const reach = radius * Math.sqrt(1 - (depth / (halfHeight + 0.5)) ** 2);
      const left = Math.round(center - reach);
      const right = Math.round(center + reach);
      const interior = right - left - 1;
      const tipX = Math.round((tailWidth - 1) * (1 - depth / halfHeight)) + Number(wag && row !== 0);
      const fin = row < 0 ? "\\" : "/";
      let body: string;
      if (row === 0) {
        body = "<" + "=".repeat(interior - 1) + "o>";
      } else if (depth === halfHeight) {
        const edge = row < 0 ? "." : "'";
        body = edge + "-".repeat(interior) + edge;
      } else {
        body = (row < 0 ? "/" : "\\") + "=".repeat(interior) + fin;
      }
      const tailMark = row === 0 ? tail : fin;
      const gap = " ".repeat(left - tipX - 1);
      rows.push((" ".repeat(tipX) + tailMark + gap + body).padEnd(width));
    }
  }

  return facing === 1 ? rows : rows.map((row) =>
    Array.from(row, (character) => mirror[character] ?? character).reverse().join(""),
  );
}
