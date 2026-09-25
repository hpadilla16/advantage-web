import { addDays } from "@/lib/hours";
import type { AirportPosition, HoursSeason, Location } from "@/lib/domain/types";
import { countryLabel } from "@/lib/text";

/** What the search widget needs about a location: nothing more crosses to the browser. */
export interface WidgetLocation {
  id: string;
  name: string;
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
}

export function toWidgetLocation(l: Location, lang: "en" | "es"): WidgetLocation {
  return {
    id: l.id,
    name: l.name,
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
  };
}

export function isFlorida(l: Pick<WidgetLocation, "country" | "state"> | undefined): boolean {
  return !!l && (l.country === "US" || l.country === "USA") && l.state === "FL";
}

export interface SearchDefaults {
  location: string;
  returnLocation?: string;
  pickupDate: string;
  pickupTime: string;
  dropoffDate: string;
  dropoffTime: string;
  age: "21-24" | "25-29" | "30";
  residence: string;
  floridaLocal: "0" | "1";
  discountCode?: string;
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
