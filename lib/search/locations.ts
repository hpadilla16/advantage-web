import "server-only";
import { connection } from "next/server";
import type { Location } from "@/lib/domain/types";
import { getTsd } from "@/lib/tsd";

/**
 * Bookable locations for a page render. Marks the render as dynamic (TSD data, never at build
 * time). An outage yields an empty list; the page still renders with the help line.
 */
export async function activeLocations(lang: "en" | "es" = "en", purpose: "search" | "manage" = "search"): Promise<Location[]> {
  await connection();
  try {
    // Names in the page's language ("Advantage Ciudad de México" on /es); the US, then Puerto
    // Rico, first (Advantage, 2026-09-30), the rest in TSD's order.
    const rank = (l: Location) => (l.address.country === "US" ? 0 : l.address.country === "PR" ? 1 : 2);
    const tsd = getTsd();
    const locations = purpose === "manage" ? await tsd.locationsForManage() : await tsd.locations();
    return locations
      .filter((l) => l.status === "active")
      .map((l) => ({ ...l, name: l.names[lang] }))
      .sort((a, b) => rank(a) - rank(b));
  } catch (err) {
    console.error(JSON.stringify({ at: "locations", error: err instanceof Error ? err.message : String(err) }));
    return [];
  }
}

/** The location a fresh search starts from: Orlando when present, else the first. */
export function defaultLocationId(list: Location[]): string {
  return (list.find((l) => l.id === "MCO") ?? list[0])?.id ?? "";
}
