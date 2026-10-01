/**
 * The locations Advantage has active (their master list, sent by Hector 2026-10-01): the only TSD
 * IDs the live site may offer. TSD's chain has more accounts (closed affiliates, other brands'
 * offices); one of these still also needs opening hours in TSD to show (lib/tsd offeredLocations).
 * A new location goes live by adding its ID here.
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
