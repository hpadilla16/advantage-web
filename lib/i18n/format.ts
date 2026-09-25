/**
 * Locale-aware formatting that is safe to use in the browser: no dictionaries here, so client
 * components don't download every language's texts.
 */

export const LOCALES = ["en", "es"] as const;
export type Locale = (typeof LOCALES)[number];

export function isLocale(v: string): v is Locale {
  return (LOCALES as readonly string[]).includes(v);
}

export type Messages = Record<string, string>;
export type Translate = (key: string, vars?: Record<string, string | number>) => string;

export function interpolate(template: string, vars?: Record<string, string | number>): string {
  let s = template;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

/** A translator over a message subset handed to a client component. Missing keys show the key. */
export function createT(messages: Messages): Translate {
  return (key, vars) => interpolate(messages[key] ?? key, vars);
}

const tag = (l: Locale) => (l === "es" ? "es-MX" : "en-US");
export const intlLocale = tag;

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

/** Minutes since midnight or "HH:mm" → "10:00 AM" (en) / "10:00" (es). 1439 reads as midnight. */
export function formatTime(value: number | string, locale: Locale): string {
  let minutes = typeof value === "number" ? value : Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
  if (minutes >= 1439) minutes = 0; // the day's last minute (a "2400" close) is shown as midnight
  const h = Math.floor(minutes / 60);
  const m = String(minutes % 60).padStart(2, "0");
  if (locale === "es") return `${String(h).padStart(2, "0")}:${m}`;
  return `${h % 12 === 0 ? 12 : h % 12}:${m} ${h < 12 ? "AM" : "PM"}`;
}
