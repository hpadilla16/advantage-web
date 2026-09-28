import { toIso2 } from "@/lib/geo";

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


/** Short words that stay lower case inside a place name ("Isla de Margarita", "Isle of Man"). */
const PLACE_SMALL = new Set(["de", "del", "la", "las", "los", "el", "y", "of", "the", "and", "on", "at", "a"]);
/** Words that begin place names and can also be location codes (SAN = San Diego). */
const PLACE_START = new Set(["SAN", "SANTA", "SAO", "PORT", "ST", "FORT", "NEW"]);
/** Acronyms in live location names that have vowels, so the no-vowel rule can't catch them. */
const PLACE_ACRONYMS = new Set(["AICM", "AIFA", "USA", "UK", "EU", "UAE", "OTP"]);
/** Abbreviations without vowels that are still words: "St Lucia", "Mt Hood". */
const PLACE_ABBR = new Set(["ST", "FT", "MT", "DR", "PT"]);

/**
 * One part of a capitalised name. Left exactly as TSD sent it: anything with a digit or a
 * symbol ("3B", "A+C", "24SEVEN"), a kept code, a known acronym, or a letters-only token with no
 * vowel ("CDMX", "SRL", "PC"). Otherwise capitalised: "Orlando", "O'Hare", "McAllen", "Advantage's".
 */
function placePart(part: string, kept: Set<string>): string {
  if (!part) return part;
  if (/[^\p{L}'’.()]/u.test(part)) return part;
  const bare = part.replace(/[^\p{L}]/gu, "");
  if (kept.has(bare) || PLACE_ACRONYMS.has(bare)) return part;
  if (bare.length > 1 && !/[AEIOUYÁÉÍÓÚÜ]/u.test(bare) && !PLACE_ABBR.has(bare)) return part;
  return part
    .toLowerCase()
    .replace(/(^|[.(])(\p{L})/gu, (_, sep: string, c: string) => sep + c.toUpperCase())
    .replace(/(['’])(\p{L}{2,})/gu, (_, q: string, rest: string) => q + rest.charAt(0).toUpperCase() + rest.slice(1))
    .replace(/^Mc(\p{L})/u, (_, c: string) => `Mc${c.toUpperCase()}`); // McAllen (not "Mac": Macon)
}

/**
 * A place name as people write it. TSD sends some names in capitals ("ADVANTAGE ORLANDO",
 * "OLYMPIC DAM"): those become title case, keeping airport-style codes and acronyms (the
 * `keep` words, e.g. the location's own code). Mixed-case names are left as they are.
 */
export function placeName(s: string | undefined, keep: string[] = []): string {
  const text = (s ?? "").trim().replace(/\s+/g, " ");
  if (!text || text !== text.toUpperCase() || !/\p{Lu}/u.test(text)) return text;
  const kept = new Set([...keep.map((k) => k.toUpperCase()), ...ACRONYMS]);
  const words = text.split(" ");
  return words
    .map((w, i) => {
      const bare = w.replace(/[^\p{L}\d]/gu, "");
      // A code that is also a word (LAS, SAN, LA) is only a code at the end: "NEW ORLEANS LA",
      // but "Las Vegas", "San Diego".
      const wordy = PLACE_SMALL.has(bare.toLowerCase()) || PLACE_START.has(bare);
      if (kept.has(bare) && (!wordy || i === words.length - 1)) return w;
      const lower = w.toLowerCase();
      if (i > 0 && PLACE_SMALL.has(lower)) return lower;
      // Each side of "WINSTON-SALEM" / "CDMX-AICM" on its own; a code that is also a word
      // doesn't count as kept here (handled above).
      const partKept = new Set([...kept].filter((k) => !(PLACE_SMALL.has(k.toLowerCase()) || PLACE_START.has(k))));
      return w
        .split(/([-/])/)
        .map((part) => (part === "-" || part === "/" ? part : placePart(part, partKept)))
        .join("");
    })
    .join(" ");
}

/**
 * A country name in the reader's language from TSD's code ("US" or "USA"); TSD's own name
 * ("UNITED STATES") is only a fallback, in title case.
 */
export function countryLabel(code: string | undefined, fallback: string | undefined, lang: "en" | "es"): string {
  const iso2 = toIso2(code);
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

/**
 * TSD model texts often end in their own "or similar" (live MCO data: "Nissan Versa or similar",
 * "Nissan Altima or simliar"). The site adds its own translated label, so strip TSD's.
 */
export function modelName(s: string | undefined): string | undefined {
  // English and Spanish ("o similar"), with typos ("simliar") and brackets ("(or similar)").
  const m = s?.replace(/\s*[,(\-\u2013]?\s*\b(?:or|o|ou)\s+sim[il]{1,3}ar\b\.?\)?\s*$/i, "").trim();
  return m || undefined;
}
