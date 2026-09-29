import type { AirportPosition, HoursSeason, Location } from "@/lib/domain/types";
import { timeZoneOf } from "@/lib/geo";
import { addDays } from "@/lib/hours";
import { countryLabel } from "@/lib/text";
import type { SearchDefaults } from "./params";

export type { SearchDefaults } from "./params";
export { isFlorida } from "@/lib/geo";

/** What the search widget needs about a location: nothing more crosses to the browser. */
export interface WidgetLocation {
  id: string;
  name: string;
  /** IATA code shown for an airport; none for a city office. */
  code?: string;
  city?: string;
  state?: string;
  country?: string;
  countryName?: string;
  type: Location["type"];
  airport: AirportPosition;
  shuttleMinutes?: number;
  hours: HoursSeason[];
  pickup24h: boolean;
  dropoff24h: boolean;
  /** IANA zone: "today" and "now" at the location. */
  timeZone: string;
  /** Shortest notice TSD accepts for a booking here, in minutes. */
  leadMinutes: number;
}

/** Without a TSD advance-booking rule, don't offer pickups in the next hour. */
const DEFAULT_LEAD_MINUTES = 60;

export function toWidgetLocation(l: Location, lang: "en" | "es"): WidgetLocation {
  const advance = Object.values(l.advanceBookingHours);
  return {
    id: l.id,
    name: l.names[lang],
    code: l.code,
    city: l.address.city,
    state: l.address.state,
    country: l.address.country,
    countryName: countryLabel(l.address.country, l.address.countryName, lang),
    type: l.type,
    airport: l.airport,
    shuttleMinutes: l.shuttle?.minutes,
    hours: l.hours,
    pickup24h: l.pickup24h,
    dropoff24h: l.dropoff24h,
    timeZone: timeZoneOf({ ...l.address, utcOffsetMinutes: l.utcOffsetMinutes }),
    leadMinutes: advance.length ? Math.max(DEFAULT_LEAD_MINUTES, Math.min(...advance) * 60) : DEFAULT_LEAD_MINUTES,
  };
}

/** A week out, three days, 10:00: a sensible first search. */
export function defaultSearch(today: string, location: string): SearchDefaults {
  return {
    location,
    pickupDate: addDays(today, 7),
    pickupTime: "10:00",
    dropoffDate: addDays(today, 10),
    dropoffTime: "10:00",
    age: "30",
    residence: "US",
    floridaLocal: "0",
  };
}

/** Today's date where Advantage's head office is (Orlando), as YYYY-MM-DD. */
export function todayInOrlando(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(now);
}
