/** Acronyms that stay in capitals: taxes and rental products seen in TSD descriptions. */
const ACRONYMS = new Set([
  "IVA", "ITBIS", "IGV", "GST", "HST", "PST", "QST", "VAT",
  "CFC", "SLI", "CDW", "LDW", "PAI", "PEC", "RLP", "TPL", "VLF", "GPS",
  "US", "USA", "MX", "FL", "PR",
]);

/**
 * TSD sends descriptions in capitals ("FLORIDA SURCHARGE"). Sentence case reads better;
 * known acronyms (IVA, CFC, SLI...) keep their capitals. Mixed-case text is left alone.
 */
export function sentenceCase(s: string): string {
  const text = s.trim();
  if (!text || text !== text.toUpperCase()) return text;
  return text
    .split(/\s+/)
    .map((w, i) => {
      const bare = w.replace(/[^A-Z]/g, "");
      if (ACRONYMS.has(bare)) return w;
      const lower = w.toLowerCase();
      return i === 0 ? lower.charAt(0).toUpperCase() + lower.slice(1) : lower;
    })
    .join(" ");
}

const ISO3_TO_2: Record<string, string> = {
  USA: "US", MEX: "MX", CRI: "CR", DOM: "DO", JAM: "JM", CYM: "KY", GTM: "GT",
  CYP: "CY", ROU: "RO", ALB: "AL", CAN: "CA", AUS: "AU", PRI: "PR",
};

/**
 * A country name in the reader's language from TSD's code ("US" or "USA"); TSD's own name
 * ("UNITED STATES") is only a fallback, in title case.
 */
export function countryLabel(code: string | undefined, fallback: string | undefined, lang: "en" | "es"): string {
  const upper = code?.trim().toUpperCase();
  const iso2 = upper && upper.length === 3 ? ISO3_TO_2[upper] : upper;
  if (iso2 && /^[A-Z]{2}$/.test(iso2)) {
    try {
      const name = new Intl.DisplayNames([lang === "es" ? "es-MX" : "en-US"], { type: "region" }).of(iso2);
      if (name && name !== iso2) return name;
    } catch {
      /* unknown region code: use TSD's name */
    }
  }
  return (fallback ?? "")
    .toLowerCase()
    .replace(/\b\p{L}/gu, (c) => c.toUpperCase());
}
