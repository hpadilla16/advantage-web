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


/** Extra all-caps words kept in prose: rental products and time markers seen in TSD policy text. */
const PROSE_ACRONYMS = new Set([...ACRONYMS, "MLI", "LIS", "SLP", "AM", "PM", "ID", "USD", "MXN", "CRC", "CAD", "DUI", "DWI", "EV", "SUV", "TSA"]);

/**
 * TSD policy text arrives in capitals ("72 HOUR ADVANCE CANCELLATION REQUIRED."). Turn it into
 * sentences: lower case, a capital after each full stop or line break, and known acronyms,
 * location codes in parentheses and "I" left as they are. Mixed-case text is left alone.
 */
export function readable(s: string): string {
  const text = s.trim();
  if (!text || text !== text.toUpperCase() || !/[A-Z]/.test(text)) return text;
  let start = true;
  // Numbers are their own tokens, so "$50.00" isn't a full stop and "72 HOUR" starts the sentence.
  return text.replace(/\d[\d.,:]*\d|\d|[A-Z][A-Z'’]*|[.!?]+|\n/g, (tok) => {
    if (/^[.!?]+$/.test(tok) || tok === "\n") {
      start = true;
      return tok;
    }
    if (/^\d/.test(tok)) {
      start = false;
      return tok;
    }
    const bare = tok.replace(/['’].*$/, "");
    let out: string;
    if (PROSE_ACRONYMS.has(bare) || bare === "I") out = tok;
    else {
      const lower = tok.toLowerCase();
      out = start ? lower.charAt(0).toUpperCase() + lower.slice(1) : lower;
    }
    start = false;
    return out;
  });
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
