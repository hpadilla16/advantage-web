import type { Region } from "@/lib/geo";

/**
 * The coverage lines shown while searching and booking (Advantage, 2026-09-30): what the law
 * requires where it requires something, then that optional coverage is sold at the counter ("También…"
 * after a legal line, from Advantage's Spanish review, 2026-10-09). The options themselves are in the
 * location's rental terms.
 */
export function coverageKeys(region: Region | undefined): string[] {
  const legal = region === "FL" ? "ins.FL" : region === "MX" ? "ins.MX" : region === "CR" ? "ins.CR" : undefined;
  return legal ? [legal, "ins.optionalAlso"] : ["ins.optional"];
}
