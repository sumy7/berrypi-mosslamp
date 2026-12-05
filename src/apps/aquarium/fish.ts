export type Facing = -1 | 1;

type FishFrames = readonly [resting: string[], wagging: string[]];

export type FishSprite = {
  width: number;
  halfHeight: number;
  right: FishFrames;
  left: FishFrames;
};

const mirror: Record<string, string> = {
  "<": ">", ">": "<", "(": ")", ")": "(", "/": "\\", "\\": "/", "{": "}", "}": "{",
};

function mirrorRows(rows: string[]) {
  return rows.map((row) =>
    Array.from(row, (character) => mirror[character] ?? character).reverse().join(""),
  );
}

function sprite(...rows: string[]): FishSprite {
  // The middle row spans from the tail to the mouth, including when mirrored.
  const halfHeight = Math.floor(rows.length / 2);
  const width = rows[halfHeight].length;
  const resting = rows.map((row) => row.padEnd(width));
  const wagging = resting.map((row, index) => index === halfHeight ? "}" + row.slice(1) : row);
  return { width, halfHeight, right: [resting, wagging], left: [mirrorRows(resting), mirrorRows(wagging)] };
}

// Largest first, so resizing can choose the most detailed version that fits.
export const fishSprites = {
  goldfish: [
    sprite(
      "\\__         .-\"\"\"\"-.",
      " \\ `\\_   .-' .--.   `.",
      ">==)  ><   (    )   o>",
      " /_./    `-. `--'   .'",
      "/           `-....-'",
    ),
    sprite(
      "\\_ .-\"\"-.",
      ">~<(  o )>",
      "/  '-..-'",
    ),
    sprite(">((o>"),
  ],
  clownfish: [
    sprite(
      "\\    .-^^--^^-.",
      ">==<( ||  || o)>",
      "/    '-..--..-'",
    ),
    sprite(
      "\\ .-^^-.",
      ">-(||o)>",
      "/ '-..-'",
    ),
    sprite(">-|o>"),
  ],
  angelfish: [
    sprite(
      "        /\\",
      "       /  \\",
      "\\__   / /\\ \\",
      ">==><  /  \\ o>",
      "/     \\ \\/ /",
      "       \\  /",
      "        \\/",
    ),
    sprite(
      "   /\\",
      ">< /^o>",
      "   \\/",
    ),
    sprite("><^o>"),
  ],
  guppy: [
    sprite(
      "|\\         _",
      "|.\\__   .-' `.",
      ">... ><'--- o>",
      "|./--   `'--'",
      "|/",
    ),
    sprite(
      "|\\_ .-.",
      ">..><o>",
      "|/  '-'",
    ),
    sprite(">.<o>"),
  ],
} as const;
