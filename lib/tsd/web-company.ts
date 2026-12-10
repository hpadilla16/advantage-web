import type { Location, RateQuery } from "@/lib/domain/types";
import { nowIn, timeZoneOf } from "@/lib/geo";
import { addDays, intervalsOn, nearestSlot, timeSlots } from "@/lib/hours";
import { TsdError } from "./errors";

type CompanyQuery = Pick<RateQuery, "locationId" | "pickup" | "dropoff">;

/** Choose local opening hours so a closed counter doesn't mask TSD's company response. */
function companyQuery(location: Location): CompanyQuery {
  const today = nowIn(timeZoneOf({ ...location.address, utcOffsetMinutes: location.utcOffsetMinutes })).date;
  function nextOpen(start: string) {
    for (let day = 0; day < 60; day++) {
      const date = addDays(start, day);
      const time = nearestSlot(timeSlots(intervalsOn(location, date)), "10:00");
      if (time) return { date, time };
    }
    return { date: start, time: "10:00" };
  }
  const pickup = nextOpen(addDays(today, 7));
  return { locationId: location.id, pickup, dropoff: nextOpen(addDays(pickup.date, 3)) };
}

interface Entry {
  allowed?: boolean;
  expires: number;
  pending?: Promise<boolean>;
}

/** Cache each office independently. A rejection from a real search also takes effect here. */
export function webCompanyDirectory(probe: (query: CompanyQuery) => Promise<boolean>, ttlMs: number) {
  const entries = new Map<string, Entry>();
  function rejected(id: string) {
    entries.set(id.toUpperCase(), { allowed: false, expires: Date.now() + ttlMs });
  }
  async function allows(location: Location, fresh = false): Promise<boolean> {
    const id = location.id.toUpperCase();
    const old = entries.get(id);
    if (old?.pending) return old.pending;
    if (!fresh && old && Date.now() < old.expires) return old.allowed ?? false;

    const entry: Entry = { allowed: old?.allowed, expires: 0 };
    entries.set(id, entry);
    entry.pending = probe(companyQuery(location)).then((allowed) => {
      // A rejection received during this probe supersedes its result.
      if (entries.get(id) !== entry) return false;
      entry.allowed = allowed;
      entry.expires = Date.now() + ttlMs;
      return allowed;
    }).catch((error: unknown) => {
      if (entry.allowed === undefined && error instanceof TsdError &&
          ["closed", "min_max_days", "lead_time", "too_far"].includes(error.kind)) {
        // A date restriction by itself is no reason to take an office off the website.
        entry.allowed = true;
      }
      entry.expires = Date.now() + 30_000;
      console.warn(JSON.stringify({ at: "tsd", warning: "web_company_check_failed", locationId: id }));
      throw error;
    }).finally(() => { entry.pending = undefined; });
    return entry.pending;
  }

  async function listed(locations: Location[]): Promise<Location[]> {
    const visible: Location[] = [];
    // Bound simultaneous rate requests on a cold start or refresh.
    for (let start = 0; start < locations.length; start += 5) {
      const batch = locations.slice(start, start + 5);
      const flags = await Promise.all(batch.map(async (l) => {
        try {
          return await allows(l);
        } catch {
          return entries.get(l.id.toUpperCase())?.allowed ?? false;
        }
      }));
      visible.push(...batch.filter((_, i) => flags[i]));
    }
    return visible;
  }
  return { allows, listed, rejected };
}
