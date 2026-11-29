export const paper = "#FFFDF6";

export const palette = [
  { id: "black", fill: "#20242A", check: "#FFFFFF" },
  { id: "red", fill: "#BF3946", check: "#FFFFFF" },
  { id: "amber", fill: "#E5A128", check: "#20242A" },
  { id: "green", fill: "#247552", check: "#FFFFFF" },
  { id: "blue", fill: "#2D60B8", check: "#FFFFFF" },
  { id: "purple", fill: "#7545A5", check: "#FFFFFF" },
] as const;

export const brushSizes = [
  { id: "fine", diameter: 1 },
  { id: "medium", diameter: 3 },
  { id: "thick", diameter: 5 },
] as const;

export type Ink = (typeof palette)[number]["fill"];
export type BrushSize = (typeof brushSizes)[number];
export type Brush = { ink: Ink | null; size: BrushSize };
