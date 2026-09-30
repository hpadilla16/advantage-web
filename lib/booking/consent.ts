import { createHash } from "node:crypto";
import type { Policy } from "@/lib/domain/types";
import type { Tsd } from "@/lib/tsd";
import type { BookingRequest } from "./schema";

/**
 * Bump whenever what the renter sees when agreeing changes: the agreements (book.agree*,
 * book.sms*), the key-terms panel, the payment text (rev.payLaterD) or the submit button
 * (rev.bookLater) in components/BookFlow.tsx, so a logged consent matches what was on screen.
 */
export const CONSENT_VERSION = "2026-09-30";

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

/**
 * With no customer database, the reservation in TSD (TermsAndConditions/TextOK/OptInEmail) is the
 * record of consent; this line adds which terms text and which on-screen wording it was. No PII.
 * Runs after the response (next/server `after`), so the renter never waits on it.
 */
export async function logConsent(tsd: Tsd, req: BookingRequest, confirmation: string): Promise<void> {
  let terms = "unavailable";
  try {
    // Usually a cache hit; the cap bounds how long the function stays alive after responding.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("timeout")), 1500);
    });
    try {
      terms = termsFingerprint(await Promise.race([tsd.policies(req.search.location), timeout]));
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // The reference cache couldn't load the terms; still log the rest.
  }
  console.info(
    JSON.stringify({
      at: "booking.consent",
      confirmation,
      location: req.search.location,
      terms,
      consent: CONSENT_VERSION,
      textOK: req.textUpdates,
      emailOptIn: req.emailOffers,
    }),
  );
}
