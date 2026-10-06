import { ALWAYS_HIDDEN } from "./identity";

/**
 * The locations Advantage has active (their master list, sent by Hector 2026-10-01): the only TSD
 * IDs the live site may offer. TSD's chain has more accounts (closed affiliates, other brands'
 * offices), and each of these must also have opening hours in TSD to show (lib/tsd
 * offeredLocations). A new location goes live by adding its ID here (and to identity.ts).
 */
export const ADVANTAGE_ACTIVE: ReadonlySet<string> = new Set([
  "SJU",
  "CUN",
  "GDL",
  "MEX",
  "PVR",
  "SJD",
  "TQO",
  "MIAADV",
  "MBJ",
  "LCA",
  "LCAC01",
  "TPAADV",
  "YYZ",
  "LIR",
  "SJO",
  "GUA",
  "OTP",
  "MCO",
  "DT1",
  "YVR",
  "GCM",
  "LAX",
  "CED",
  "KTA",
  "OLP",
  "PHE",
  "ZNE",
  "TIA",
  "TIA2",
  "ZTH",
  "FLL",
]);

/**
 * Offices taken off the site that were bookable online before (the Cayman resort offices): their
 * customers can still look up and cancel a booking in Manage booking, which lists them alongside
 * the offered locations. (Nicosia Downtown was off 2026-10-01 to 10-06 and is active again.)
 */
export const OFF_SITE_WITH_BOOKINGS: readonly string[] = [...new Set([...ALWAYS_HIDDEN, "IAH"])];

/**
 * Shown in the location picker as "Coming soon", but not bookable (Hector, 2026-10-01: Houston).
 * The country places it in the picker's group. Its bookings made earlier can still be found in
 * Manage booking (OFF_SITE_WITH_BOOKINGS). To open it, move its ID back to ADVANTAGE_ACTIVE.
 */
export const COMING_SOON: readonly { id: string; country: string }[] = [{ id: "IAH", country: "US" }];
