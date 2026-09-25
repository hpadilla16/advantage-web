import en from "./en.json";
import es from "./es.json";
import faq from "./faq.json";

export const LOCALES = ["en", "es"] as const;
export type Locale = (typeof LOCALES)[number];

export function isLocale(v: string): v is Locale {
  return (LOCALES as readonly string[]).includes(v);
}

type Dict = Record<string, string>;
const DICTS: Record<Locale, Dict> = { en, es };

export type Translate = (key: string, vars?: Record<string, string | number>) => string;

/** Looks up a key in the locale, falls back to English, then to the key itself. */
export function translator(locale: Locale): Translate {
  const d = DICTS[locale];
  return (key, vars) => {
    let s = d[key] ?? DICTS.en[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
    return s;
  };
}

export interface FaqEntry {
  k: string;
  question: string;
  answer: string;
}

export function faqFor(locale: Locale): FaqEntry[] {
  return (faq as { k: string; en: [string, string]; es: [string, string] }[]).map((f) => ({
    k: f.k,
    question: f[locale][0],
    answer: f[locale][1],
  }));
}

const tag = (l: Locale) => (l === "es" ? "es-MX" : "en-US");

/** Cents → "$43.93" in the location's currency. */
export function formatMoney(cents: number, currency: string, locale: Locale, whole = false): string {
  return new Intl.NumberFormat(tag(locale), {
    style: "currency",
    currency,
    // es-MX would print "USD 57.43"; "$57.43" is what customers expect for dollars.
    currencyDisplay: currency === "USD" ? "narrowSymbol" : "symbol",
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(cents / 100);
}

/** "2026-10-17" → "Sat, Oct 17" (no time-zone shift: built from the parts). */
export function formatDate(date: string, locale: Locale): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Intl.DateTimeFormat(tag(locale), { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(y, m - 1, d)),
  );
}

/** Minutes since midnight or "HH:mm" → "10:00 AM" (en) / "10:00" (es). */
export function formatTime(value: number | string, locale: Locale): string {
  const minutes = typeof value === "number" ? value : Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
  const h = Math.floor(minutes / 60);
  const m = String(minutes % 60).padStart(2, "0");
  if (locale === "es") return `${String(h).padStart(2, "0")}:${m}`;
  return `${h % 12 === 0 ? 12 : h % 12}:${m} ${h < 12 ? "AM" : "PM"}`;
}
