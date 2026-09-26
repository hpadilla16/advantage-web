import type { OptionalService } from "@/lib/domain/types";

/**
 * The location's underage-driver extra for a 21–24 driver, from its TSD extras (REQEXT). Shared by
 * the quote (REQRAT) and the booking (ADDREZ) so both carry the same fee.
 *
 * Never an under-21-only fee ("Underage 18-20", "Under 21") for a 21–24 driver. With several, the
 * one naming this band wins, then one for every class. With a class given, only a fee that
 * applies to it.
 */
export function pickUnderageExtra(services: OptionalService[], classCode?: string): OptionalService | undefined {
  const underage = services.filter(
    (s) =>
      s.category === "underage" &&
      !/\b(18|19|20)\s*(-|TO|A)\s*(19|20)\b|\bUNDER\s*21\b/i.test(s.description) &&
      (!classCode || s.classes.length === 0 || s.classes.includes(classCode)),
  );
  return underage.find((s) => /21|24/.test(s.description)) ?? underage.find((s) => s.classes.length === 0) ?? underage[0];
}
