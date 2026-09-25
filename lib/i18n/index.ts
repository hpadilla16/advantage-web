import "server-only";
import en from "./en.json";
import es from "./es.json";
import faq from "./faq.json";
import { interpolate, type Locale, type Messages, type Translate } from "./format";

export * from "./format";

const DICTS: Record<Locale, Messages> = { en, es };

/** Server-side translator: the locale, falling back to English, then to the key itself. */
export function translator(locale: Locale): Translate {
  const d = DICTS[locale];
  return (key, vars) => interpolate(d[key] ?? DICTS.en[key] ?? key, vars);
}

export function hasMessage(key: string): boolean {
  return key in DICTS.en;
}

/** The subset of texts a client component needs (keys starting with any prefix). */
export function messagesFor(locale: Locale, prefixes: string[]): Messages {
  const out: Messages = {};
  const d = DICTS[locale];
  for (const key of Object.keys(DICTS.en)) {
    if (prefixes.some((p) => key.startsWith(p))) out[key] = d[key] ?? DICTS.en[key];
  }
  return out;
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
