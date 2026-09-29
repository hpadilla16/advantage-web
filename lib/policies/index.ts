import type { Policy } from "@/lib/domain/types";

// Most-read terms first; everything else keeps TSD's order after these.
const ORDER = [
  "CANCELLATION", "AGE", "DEPOSIT RULES", "DEPOSIT", "PAYMENT", "DEBIT CARDS", "INSURANCE", "CDW",
  "OPTIONAL PROTECTION PRODUCTS", "ADDITIONAL DRIVERS", "DRIVERS LICENSE", "LOCAL RENTERS",
  "FUEL", "GAS", "MILEAGE", "KILOMETERS", "TOLL ROADS AND FEES", "AFTER HOURS", "NO-SHOWS",
  "HONOR RESERVATIONS", "GEOGRAPHIC", "CROSS BORDER", "ONE WAY", "SHUTTLE", "AIRPORT PICKUP",
];

/**
 * A location's policies as the renter reads them: in their language (English when TSD has none),
 * one per category, most-read first. Every page that shows the terms uses this, so the summary at
 * booking and the terms page the renter agrees to always match.
 */
export function policiesFor(all: Policy[], lang: string, phone?: string): Policy[] {
  const wanted = lang === "es" ? "SPANISH" : "ENGLISH";
  const shown = all.some((p) => p.language === wanted) ? all.filter((p) => p.language === wanted) : all.filter((p) => p.language === "ENGLISH");
  const seen = new Set<string>();
  const rank = (type: string) => {
    const i = ORDER.indexOf(type.toUpperCase());
    return i === -1 ? ORDER.length : i;
  };
  return shown
    .filter((p) => {
      const k = p.type.toUpperCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .sort((a, b) => rank(a.type) - rank(b.type))
    .map((p) => ({ ...p, text: withoutEmails(p.text, p.language === "SPANISH" ? "es" : "en", phone) }));
}

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

/**
 * Operators sometimes type an address into their policy text, often a personal one ("contact us on
 * someone@gmail.com"). Advantage asked that none be shown (2026-09-29): give the location's phone
 * number instead.
 */
export function withoutEmails(text: string, lang: string, phone = "1-800-777-5500"): string {
  // Just the number: it reads after "on", "at", "en" or "a" alike.
  void lang;
  return text.replace(EMAIL, phone);
}
