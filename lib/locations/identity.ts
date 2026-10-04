/**
 * How each location is presented: "Advantage <city>" and, at an airport, its IATA code.
 *
 * TSD can't be used for this. Its location name is often the affiliate's company ("Capital Rent a
 * Car", "Getgo SRL"), its ID isn't a public code (MIAADV, LCAC01), its city is the municipality
 * rather than the place travellers know (Carolina for San Juan, Otopeni for Bucharest), and its
 * airport flag is wrong for several airports. Advantage asked (2026-09-29) for Advantage names and
 * IATA codes; Hector approved this table the same day. TSD IDs stay internal (URLs, TSD calls).
 */

type Names = { en: string; es: string };

export interface LocationIdentity {
  /** IATA code for an airport location; none for a city or resort office. */
  code?: string;
  city: Names;
  /**
   * How the car is picked up, where TSD's airport flag is wrong (Advantage, 2026-09-30: every
   * airport reads "Counter in terminal" or "Shuttle from terminal"). An airport location TSD calls
   * a city office defaults to the shuttle.
   */
  pickup?: "terminal" | "shuttle" | "city";
  /** The country (ISO-2) and state/province where TSD has them wrong. */
  country?: string;
  state?: string;
  /** Kept off the site whatever TSD says (Advantage couldn't place it). */
  hidden?: boolean;
}

const same = (s: string): Names => ({ en: s, es: s });

const IDENTITY: Record<string, LocationIdentity> = {
  // United States and Puerto Rico
  MIAADV: { code: "MIA", city: same("Miami") },
  MIA: { code: "MIA", city: same("Miami") },
  FLL: { code: "FLL", city: same("Fort Lauderdale") },
  MCO: { code: "MCO", city: same("Orlando"), pickup: "shuttle" },
  TPA: { code: "TPA", city: same("Tampa") },
  TPAADV: { code: "TPA", city: same("Tampa") },
  IAH: { code: "IAH", city: same("Houston") },
  HOU: { code: "HOU", city: { en: "Houston Hobby", es: "Houston Hobby" } },
  DFW: { code: "DFW", city: same("Dallas") },
  LAX: { code: "LAX", city: { en: "Los Angeles", es: "Los Ángeles" } },
  SJU: { code: "SJU", city: same("San Juan") },
  // Advantage (2026-09-30): DT1 is Downtown Vancouver, a city office (TSD's name for it is wrong).
  // TSD has DT1's country as the US; it's in Canada (it showed under "United States").
  DT1: { city: { en: "Vancouver Downtown", es: "Vancouver Centro" }, pickup: "city", country: "CA", state: "BC" },
  // Mexico
  MEX: { code: "MEX", city: { en: "Mexico City", es: "Ciudad de México" } },
  CUN: { code: "CUN", city: same("Cancún") },
  GDL: { code: "GDL", city: same("Guadalajara") },
  SJD: { code: "SJD", city: same("Los Cabos") },
  PVR: { code: "PVR", city: same("Puerto Vallarta") },
  TQO: { code: "TQO", city: same("Tulum"), pickup: "terminal" },
  MTY: { code: "MTY", city: same("Monterrey") },
  OAX: { code: "OAX", city: same("Oaxaca") },
  HMO: { code: "HMO", city: same("Hermosillo") },
  MID: { code: "MID", city: same("Mérida") },
  LAP: { code: "LAP", city: same("La Paz") },
  // Central America and the Caribbean
  LIR: { code: "LIR", city: same("Liberia, Guanacaste") },
  SJO: { code: "SJO", city: same("San José") },
  GUA: { code: "GUA", city: { en: "Guatemala City", es: "Ciudad de Guatemala" } },
  MBJ: { code: "MBJ", city: same("Montego Bay") },
  GCM: { code: "GCM", city: { en: "Grand Cayman", es: "Gran Caimán" }, pickup: "terminal" },
  // Advantage (2026-09-30): Grand Cayman is GCM only.
  EEO: { city: same("East End"), hidden: true },
  SMB: { city: same("Seven Mile Beach"), hidden: true },
  PLS: { code: "PLS", city: same("Providenciales") },
  SDQ: { code: "SDQ", city: same("Santo Domingo") },
  PUJ: { code: "PUJ", city: same("Punta Cana") },
  // Canada
  YYZ: { code: "YYZ", city: same("Toronto") },
  YVR: { code: "YVR", city: same("Vancouver") },
  // Europe
  OTP: { code: "OTP", city: { en: "Bucharest", es: "Bucarest" } },
  LCA: { code: "LCA", city: { en: "Larnaca", es: "Lárnaca" } },
  LCAC01: { city: { en: "Nicosia Downtown", es: "Nicosia Centro" }, pickup: "city" },
  // Advantage (2026-09-30): at the airport, not a city office.
  ZTH: { code: "ZTH", city: same("Zakynthos"), pickup: "terminal" },
  TIA: { code: "TIA", city: same("Tirana") },
  TIA2: { city: { en: "Tirana City", es: "Tirana Ciudad" }, pickup: "city" },
  // Australia
  CED: { code: "CED", city: same("Ceduna") },
  OLP: { code: "OLP", city: same("Olympic Dam") },
  PHE: { code: "PHE", city: same("Port Hedland") },
  ZNE: { code: "ZNE", city: same("Newman") },
  KTA: { code: "KTA", city: same("Karratha") },
  // South America
  LIM: { code: "LIM", city: same("Lima") },
};

/**
 * A location's identity: from the table, or for one TSD adds later, its city (as the site already
 * formats it) and its ID as the code when that looks like an airport code.
 */
export function identityOf(id: string, city?: string): LocationIdentity {
  const known = IDENTITY[id.toUpperCase()];
  if (known) return known;
  // Never show a TSD ID as a city: with no city, the name is just "Advantage".
  return { code: /^[A-Z]{3}$/.test(id) ? id : undefined, city: same(city ?? "") };
}

/** "Advantage Miami" / "Advantage Ciudad de México". */
export function advantageName(identity: LocationIdentity, lang: "en" | "es"): string {
  return identity.city[lang] ? `Advantage ${identity.city[lang]}` : "Advantage";
}

/** TSD IDs kept off the site regardless of TSD_HIDDEN_LOCATIONS. */
export const ALWAYS_HIDDEN = Object.entries(IDENTITY)
  .filter(([, v]) => v.hidden)
  .map(([k]) => k);

/** The short form of a location in a trip line: its code ("MIA"), or the Advantage name. */
export function shortLabel(id: string, lang: "en" | "es", city?: string): string {
  const identity = identityOf(id, city);
  return identity.code ?? advantageName(identity, lang);
}

/** The one long form, everywhere a location is named with its code: "MIA · Advantage Miami". */
export function fullLabel(l: { code?: string; name: string }): string {
  return l.code ? `${l.code} · ${l.name}` : l.name;
}

/** Whether a TSD ID is in the table (a missing one has no reliable Advantage name). */
export function isKnownLocation(id: string): boolean {
  return id.toUpperCase() in IDENTITY;
}

/**
 * The location's URL segment: its IATA code in lower case ("mia"), else its city ("east-end").
 * TSD IDs (MIAADV) stay out of URLs; old ID URLs redirect here.
 */
export function slugOf(id: string, city?: string): string {
  const identity = identityOf(id, city);
  if (identity.code) return identity.code.toLowerCase();
  const fromCity = identity.city.en
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return fromCity || id.toLowerCase();
}
