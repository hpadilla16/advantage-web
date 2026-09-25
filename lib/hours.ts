import type { Interval } from "@/lib/domain/time";
import type { HoursSeason, Weekday } from "@/lib/domain/types";

const WEEKDAYS: Weekday[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

export interface HoursSource {
  hours: HoursSeason[];
  /** Pickup (or drop-off) allowed around the clock. */
  allDay?: boolean;
}

function inSeason(s: HoursSeason, mmdd: string): boolean {
  // Seasons can wrap the year end (e.g. 1101–0228).
  return s.from <= s.to ? mmdd >= s.from && mmdd <= s.to : mmdd >= s.from || mmdd <= s.to;
}

/** True when TSD sent no business hours: we can't know, so we don't block any time. */
export const hoursUnknown = (src: HoursSource): boolean => !src.allDay && src.hours.length === 0;

/** Opening intervals on a date ("YYYY-MM-DD"). Unknown hours allow the whole day. */
export function intervalsOn(src: HoursSource, date: string): Interval[] {
  if (src.allDay || src.hours.length === 0) return [{ open: 0, close: 24 * 60 - 1 }];
  const [y, m, d] = date.split("-").map(Number);
  const weekday = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  const mmdd = date.slice(5, 7) + date.slice(8, 10);
  const season = src.hours.find((s) => inSeason(s, mmdd)) ?? src.hours[0];
  return season?.days[weekday] ?? [];
}

/** Half-hour slots ("HH:mm") inside the intervals, inclusive of opening and closing time. */
export function timeSlots(intervals: Interval[], step = 30): string[] {
  const out: string[] = [];
  for (const { open, close } of intervals) {
    for (let m = Math.ceil(open / step) * step; m <= close; m += step) {
      out.push(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
    }
  }
  return out;
}

/** The slot closest to `time`, so a location change keeps the customer's intent. */
export function nearestSlot(slots: string[], time: string): string | undefined {
  if (!slots.length) return undefined;
  const t = Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
  const m = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
  return slots.reduce((best, s) => (Math.abs(m(s) - t) < Math.abs(m(best) - t) ? s : best));
}

/** "YYYY-MM-DD" + n days. */
export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}
