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
  "IAH",
  "MIAADV",
  "MBJ",
  "LCA",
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
 * Offices taken off the site that were bookable online before (Nicosia Downtown until
 * 2026-10-01; the Cayman resort offices): their customers can still look up and cancel a booking
 * in Manage booking, which lists them alongside the offered locations.
 */
export const OFF_SITE_WITH_BOOKINGS: readonly string[] = [...new Set(["LCAC01", ...ALWAYS_HIDDEN])];
