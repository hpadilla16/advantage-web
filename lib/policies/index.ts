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
    .map((p) => ({ ...p, text: reflow(withoutEmails(p.text, p.language === "SPANISH" ? "es" : "en", phone)) }));
}

/**
 * Some operators paste policy text with a hard break at the end of every line, so a paragraph
 * shows as one short line each (Advantage, 2026-10-06: "Cleaning – needs to be single paragraph").
 * A break, or a run of blank lines, is joined into a space only mid-sentence: the line before
 * doesn't end a sentence and the next one starts in lower case. Live policies break on purpose
 * before capitals ("CANCELLATION POLICY", "20EUR per day / 75-85 Years", price lists): those stay.
 * On the 28 live locations (2026-10-06, EN and ES) this joins only MCO's Cleaning and YVR's Age,
 * Deposit and Additional drivers, all wrapped mid-sentence.
 */
export function reflow(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    // The line before is at least 30 characters, as a wrapped line is: short list items stay apart.
    // The \n comes first so the lookbehind only runs at line breaks (linear, not per character).
    .replace(/\n(?<=^.{29,}[^\s.!?:;]\n)\s*(?=\p{Ll})/gmu, " ")
    .trim();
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
