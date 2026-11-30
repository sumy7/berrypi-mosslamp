export const petIds = ["mosslamp", "raspberrypi", "raspberrypi-fruit"] as const;
export type PetId = (typeof petIds)[number];

export function petSpeedMultiplier(cpuPercent: number | null): number {
  if (cpuPercent === null || !Number.isFinite(cpuPercent)) return 1;
  const load = Math.min(100, Math.max(0, cpuPercent)) / 100;
  return 1 - load * 0.75;
}

export function bouncePosition(distance: number, limit: number): number {
  if (limit <= 0) return 0;
  const phase = distance % (2 * limit);
  return Math.round(limit - Math.abs(phase - limit));
}
