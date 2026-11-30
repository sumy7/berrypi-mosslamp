export const petIds = ["mosslamp", "raspberrypi", "raspberrypi-fruit"] as const;
export type PetId = (typeof petIds)[number];

export function bouncePosition(distance: number, limit: number): number {
  if (limit <= 0) return 0;
  const phase = distance % (2 * limit);
  return Math.round(limit - Math.abs(phase - limit));
}
