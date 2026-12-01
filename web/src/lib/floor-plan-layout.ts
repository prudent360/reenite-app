import type { SeatMap } from "./types";

/**
 * The workspace's 22 seats, as on the printed seating plan. Shared by the 2D plan, the 3D model,
 * and server pages that need to know whether a space can be drawn as the room.
 */
export const ZONE_A = ["A08", "A07", "A06", "A05", "A04", "A03", "A02", "A01"];
export const ZONE_B_TABLES: [string, string, string][] = [
  ["Table 4", "B07", "B08"],
  ["Table 3", "B05", "B06"],
  ["Table 2", "B03", "B04"],
  ["Table 1", "B01", "B02"],
];
export const ZONE_C = ["C01", "C02", "C03", "C04", "C05", "C06"];
export const PLAN_LABELS = [...ZONE_A, ...ZONE_B_TABLES.flatMap(([, left, right]) => [left, right]), ...ZONE_C];

/** True when the space's seats are named like the seating plan (A01 to C06), so it can be drawn as the room. */
export function usesFloorPlan(seats: SeatMap["seats"]): boolean {
  const labels = new Set(seats.map((seat) => seat.label.toUpperCase()));
  return PLAN_LABELS.filter((label) => labels.has(label)).length >= PLAN_LABELS.length / 2;
}
