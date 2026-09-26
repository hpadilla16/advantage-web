import type { OptionalService } from "@/lib/domain/types";
import type { TsdErrorKind } from "@/lib/tsd/errors";

/**
 * The location's underage-driver extra for a 21–24 driver, from its TSD extras (REQEXT). The quote
 * (REQRAT) and the booking (ADDREZ) both call this, then `appliesToClass`, so they always carry
 * the same fee.
 *
 * Never an under-21-only fee ("Underage 18-20", "Under 21") for a 21–24 driver. With several, the
 * one naming this band wins, then one for every class.
 */
export function pickUnderageExtra(services: OptionalService[]): OptionalService | undefined {
  const underage = services.filter(
    (s) => s.category === "underage" && !/\b(18|19|20)\s*(-|TO|A)\s*(19|20)\b|\bUNDER\s*21\b/i.test(s.description),
  );
  return underage.find((s) => /21|24/.test(s.description)) ?? underage.find((s) => s.classes.length === 0) ?? underage[0];
}

/** An extra with no class list applies to every class. */
export const appliesToClass = (extra: OptionalService, classCode: string) =>
  extra.classes.length === 0 || extra.classes.includes(classCode);

/**
 * TSD rejections that can be about the extra code itself. The quote and the booking retry once
 * without the extra on these; dates, hours or auth would fail again anyway.
 */
export const CODE_REJECTIONS: ReadonlySet<TsdErrorKind> = new Set<TsdErrorKind>(["invalid_code", "class_unavailable", "unknown"]);
