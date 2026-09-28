import { createHash } from "node:crypto";
import type { Policy } from "@/lib/domain/types";

/**
 * Bump whenever the wording of the booking agreements changes (components/BookFlow.tsx and the
 * book.agree* / book.sms* strings), so a logged consent can be matched to what was on screen.
 */
export const CONSENT_VERSION = "2026-09-28";

/**
 * A short fingerprint of a location's rental terms as TSD had them at booking time. Order- and
 * whitespace-insensitive, so it only changes when the text itself does.
 */
export function termsFingerprint(policies: Policy[]): string {
  const canon = policies
    .map((p) => [p.language.toUpperCase(), p.type.toUpperCase(), p.text.replace(/\s+/g, " ").trim()].join("\u0001"))
    .sort()
    .join("\u0002");
  return createHash("sha256").update(canon).digest("hex").slice(0, 12);
}
