/**
 * Country and region handling in one place. TSD may send "US" or "USA"; everything downstream
 * works with ISO 3166-1 alpha-2 codes, normalized once when the location is mapped.
 */

const ISO3_TO_2: Record<string, string> = {
  USA: "US", MEX: "MX", CRI: "CR", DOM: "DO", JAM: "JM", CYM: "KY", GTM: "GT",
  CYP: "CY", ROU: "RO", ALB: "AL", CAN: "CA", AUS: "AU", PRI: "PR", GRC: "GR",
};

/** "USA" → "US", "us" → "US"; unknown values pass through upper-cased. */
export function toIso2(code: string | undefined): string | undefined {
  const c = code?.trim().toUpperCase();
  if (!c) return undefined;
  return c.length === 3 ? (ISO3_TO_2[c] ?? c) : c;
}

export interface Place {
  country?: string;
  state?: string;
}

export type Region = "FL" | "MX" | "CR" | "other";

/** Which rule set applies (insurance copy, Florida-local rules). Expects normalized codes. */
export function regionOf(p: Place): Region {
  if (p.country === "US" && p.state === "FL") return "FL";
  if (p.country === "MX") return "MX";
  if (p.country === "CR") return "CR";
  return "other";
}

export const isFlorida = (p: Place | undefined): boolean => !!p && regionOf(p) === "FL";

/** International renter rules apply at US and Puerto Rico locations. */
export const isUsLocation = (p: Place): boolean => p.country === "US" || p.country === "PR";

/** Where the booking says toll packages are sold at the counter (Advantage, 2026-10-03: US and PR). */
export const sellsTollPackagesAtCounter = (p: Place): boolean => p.country === "US" || p.country === "PR";

/** IANA time zone for "today" and "now" at a location. */
const ZONES: Record<string, string | Record<string, string>> = {
  US: { FL: "America/New_York", CA: "America/Los_Angeles", NY: "America/New_York", TX: "America/Chicago", "*": "America/New_York" },
  PR: "America/Puerto_Rico",
  MX: { QR: "America/Cancun", ROO: "America/Cancun", JAL: "America/Mexico_City", "*": "America/Mexico_City" },
  CR: "America/Costa_Rica",
  DO: "America/Santo_Domingo",
  KY: "America/Cayman",
  JM: "America/Jamaica",
  GT: "America/Guatemala",
  CY: "Asia/Nicosia",
  RO: "Europe/Bucharest",
  AL: "Europe/Tirane",
  CA: { BC: "America/Vancouver", ON: "America/Toronto", "*": "America/Toronto" },
  AU: { SA: "Australia/Adelaide", WA: "Australia/Perth", "*": "Australia/Sydney" },
};

export function timeZoneOf(p: Place & { utcOffsetMinutes?: number }): string {
  const z = p.country ? ZONES[p.country] : undefined;
  if (typeof z === "string") return z;
  if (z) return z[p.state ?? ""] ?? z["*"];
  // Fall back to TSD's fixed offset (no daylight saving): Etc/GMT signs are inverted.
  if (p.utcOffsetMinutes !== undefined && p.utcOffsetMinutes % 60 === 0) {
    const h = -p.utcOffsetMinutes / 60;
    return h === 0 ? "Etc/GMT" : `Etc/GMT${h > 0 ? "+" : ""}${h}`;
  }
  return "America/New_York";
}

/** Local date ("YYYY-MM-DD") and minutes since midnight in a time zone. */
export function nowIn(timeZone: string, now = new Date()): { date: string; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return { date: `${get("year")}-${get("month")}-${get("day")}`, minutes: Number(get("hour")) * 60 + Number(get("minute")) };
}
