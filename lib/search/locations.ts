import "server-only";
import { connection } from "next/server";
import type { Location } from "@/lib/domain/types";
import { getTsd } from "@/lib/tsd";

/**
 * Bookable locations for a page render. Marks the render as dynamic (TSD data, never at build
 * time). An outage yields an empty list; the page still renders with the help line.
 */
export async function activeLocations(): Promise<Location[]> {
  await connection();
  try {
    return (await getTsd().locations()).filter((l) => l.status === "active");
  } catch (err) {
    console.error(JSON.stringify({ at: "locations", error: err instanceof Error ? err.message : String(err) }));
    return [];
  }
}

/** The location a fresh search starts from: Orlando when present, else the first. */
export function defaultLocationId(list: Location[]): string {
  return (list.find((l) => l.id === "MCO") ?? list[0])?.id ?? "";
}
