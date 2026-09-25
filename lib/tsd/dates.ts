import type { Interval, LocalDateTime } from "@/lib/domain/time";

export type { Interval, LocalDateTime };

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isLocalDateTime(v: LocalDateTime): boolean {
  const d = DATE.exec(v.date);
  if (!d || !TIME.test(v.time)) return false;
  const [y, m, day] = [Number(d[1]), Number(d[2]), Number(d[3])];
  const probe = new Date(Date.UTC(y, m - 1, day));
  return probe.getUTCFullYear() === y && probe.getUTCMonth() === m - 1 && probe.getUTCDate() === day;
}

/** "2026-10-17" + "10:00" → "10172026 10:00 AM" (the format REQRAT/ADDREZ expect). */
export function toTsdDateTime(v: LocalDateTime): string {
  if (!isLocalDateTime(v)) throw new RangeError(`Invalid local date-time: ${v.date} ${v.time}`);
  const [y, m, d] = v.date.split("-");
  const [hh, mm] = v.time.split(":").map(Number);
  const ap = hh < 12 ? "AM" : "PM";
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${m}${d}${y} ${String(h12).padStart(2, "0")}:${String(mm).padStart(2, "0")} ${ap}`;
}

/** "08092013 12:00 PM" → { date: "2013-08-09", time: "12:00" }. Case-insensitive AM/PM. */
export function fromTsdDateTime(s: string): LocalDateTime | undefined {
  const m = /^(\d{2})(\d{2})(\d{4}) (\d{1,2}):(\d{2}) ?([AaPp][Mm])$/.exec(s.trim());
  if (!m) return undefined;
  let h = Number(m[4]) % 12;
  if (m[6].toUpperCase() === "PM") h += 12;
  const v = { date: `${m[3]}-${m[1]}-${m[2]}`, time: `${String(h).padStart(2, "0")}:${m[5]}` };
  return isLocalDateTime(v) ? v : undefined;
}

/** "0800-1730" or "0000-0100,0500-2359" → intervals in minutes. Invalid parts are dropped. */
export function parseHours(s: string | undefined): Interval[] {
  if (!s) return [];
  const out: Interval[] = [];
  for (const part of s.split(",")) {
    const m = /^(\d{2})(\d{2})-(\d{2})(\d{2})$/.exec(part.trim());
    if (!m) continue;
    const open = Number(m[1]) * 60 + Number(m[2]);
    // "2400" means midnight: keep it as the last minute of the day.
    const close = Math.min(Number(m[3]) * 60 + Number(m[4]), 24 * 60 - 1);
    if (open < 24 * 60 && Number(m[3]) * 60 + Number(m[4]) <= 24 * 60 && close > open) out.push({ open, close });
  }
  return out;
}

/**
 * The envelope's <Dategmtime>: local ET time, as in the spec samples ("6/14/2013 11:08:46 AM").
 * Assembled from parts so the output is plain ASCII: newer ICU data puts a narrow no-break
 * space (U+202F) before AM/PM in formatted strings.
 */
export function tsdTimestamp(now: Date): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("month")}/${get("day")}/${get("year")} ${get("hour")}:${get("minute")}:${get("second")} ${get("dayPeriod").toUpperCase()}`;
}
