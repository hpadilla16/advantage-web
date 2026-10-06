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

/**
 * Cents → "$43.93". The amount is in the location's currency (whatever TSD prices in), but it
 * is always shown with a plain "$", as advantage.com does today: Advantage's choice
 * (2026-09-25), knowing Toronto/Vancouver (CAD), Australia (AUD) and Tirana/Zakynthos (EUR)
 * will read as dollars. `currency` is kept so that choice can be reversed in one place.
 */
export function formatMoney(cents: number, currency: string, locale: Locale, whole = false): string {
  void currency;
  return new Intl.NumberFormat(tag(locale), {
    style: "currency",
    currency: "USD",
    // es-MX would print "USD 57.43"; "$57.43" is what customers expect.
    currencyDisplay: "narrowSymbol",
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
  // A "2400" close is the day's last minute: 11:59 PM, so a whole day reads "12:00 AM – 11:59 PM"
  // (Advantage, 2026-10-06), not "12:00 AM – 12:00 AM".
  if (minutes > 1439) minutes = 1439;
  const h = Math.floor(minutes / 60);
  const m = String(minutes % 60).padStart(2, "0");
  if (locale === "es") return `${String(h).padStart(2, "0")}:${m}`;
  return `${h % 12 === 0 ? 12 : h % 12}:${m} ${h < 12 ? "AM" : "PM"}`;
}
