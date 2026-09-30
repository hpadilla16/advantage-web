import type { AirportPosition } from "@/lib/domain/types";

/**
 * How the car is picked up, the one place that decides it (location cards, the search widget,
 * the results page): a counter in the terminal, a shuttle from the terminal, or a city office.
 * Every airport reads "terminal" or "shuttle" (Advantage, 2026-09-30); lib/tsd/map.ts corrects
 * TSD's flag where it's wrong.
 */
export type PickupKind = "terminal" | "shuttle" | "city";

export function pickupKind(l: { airport: AirportPosition }): PickupKind {
  if (l.airport === "in") return "terminal";
  if (l.airport === "city" || l.airport === "none") return "city";
  return "shuttle";
}
