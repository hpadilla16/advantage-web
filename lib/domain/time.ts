/**
 * Rental times are wall-clock times at the location, with no time zone. We keep them that
 * way end to end ({ date: "2026-10-17", time: "10:00" }) instead of using Date, which
 * would silently shift them by the server's or browser's zone.
 */
export interface LocalDateTime {
  /** YYYY-MM-DD */
  date: string;
  /** HH:mm, 24-hour */
  time: string;
}

/** Minutes since midnight. */
export type Interval = { open: number; close: number };
