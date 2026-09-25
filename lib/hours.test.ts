import { describe, expect, it } from "vitest";
import type { HoursSeason } from "@/lib/domain/types";
import { addDays, intervalsOn, nearestSlot, openWithin, timeSlots } from "./hours";

const day = (open: number, close: number) => [{ open, close }];
const week = (open: number, close: number): HoursSeason["days"] => ({
  mon: day(open, close),
  tue: day(open, close),
  wed: day(open, close),
  thu: day(open, close),
  fri: day(open, close),
  sat: day(open, close),
  sun: [],
});

describe("hours", () => {
  const src = {
    hours: [
      { from: "1101", to: "0228", days: week(9 * 60, 17 * 60) }, // winter, wraps the year
      { from: "0301", to: "1031", days: week(8 * 60, 22 * 60) },
    ],
  };

  it("picks the season and weekday for a date", () => {
    expect(intervalsOn(src, "2026-10-17")).toEqual(day(480, 1320)); // Saturday, summer season
    expect(intervalsOn(src, "2026-12-15")).toEqual(day(540, 1020)); // Tuesday, winter wraps
    expect(intervalsOn(src, "2026-10-18")).toEqual([]); // Sunday closed
    // A date no season covers is closed, not given the first season's hours.
    expect(intervalsOn({ hours: [src.hours[1]] }, "2026-12-15")).toEqual([]);
    expect(intervalsOn({ hours: [], allDay: true }, "2026-10-18")).toEqual([{ open: 0, close: 1439 }]);
    // No hours from TSD: don't block any time (TSD validates the booking).
    expect(intervalsOn({ hours: [] }, "2026-10-18")).toEqual([{ open: 0, close: 1439 }]);
  });

  it("builds half-hour slots inside opening hours", () => {
    const slots = timeSlots(day(480, 600));
    expect(slots).toEqual(["08:00", "08:30", "09:00", "09:30", "10:00"]);
    expect(timeSlots([{ open: 0, close: 60 }, { open: 300, close: 330 }])).toEqual(["00:00", "00:30", "01:00", "05:00", "05:30"]);
    expect(timeSlots(day(485, 540))).toEqual(["08:30", "09:00"]);
  });

  it("snaps to the nearest open slot", () => {
    expect(nearestSlot(["08:00", "08:30", "22:00"], "07:00")).toBe("08:00");
    expect(nearestSlot(["08:00", "08:30", "22:00"], "23:30")).toBe("22:00");
    expect(nearestSlot([], "10:00")).toBeUndefined();
  });

  it("adds days across month and year ends", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  });
});

describe("openWithin", () => {
  const every = (open: number, close: number) => ({ sun: day(open, close), mon: day(open, close), tue: day(open, close), wed: day(open, close), thu: day(open, close), fri: day(open, close), sat: day(open, close) });
  const none = { sun: [], mon: [], tue: [], wed: [], thu: [], fri: [], sat: [] };
  const season = (from: string, to: string, days: HoursSeason["days"]): HoursSeason => ({ from, to, days });

  it("treats no hours at all as closed (live TSD: TPAADV, LAX, DFW), 24-hour pickup or not", () => {
    expect(openWithin({ hours: [] }, "2026-09-25", 60)).toBe(false);
    expect(openWithin({ hours: [], allDay: true }, "2026-09-25", 60)).toBe(false);
    // Every day "none" is the other closure pattern seen live (CHA, MTY...), 24-hour pickup or not.
    expect(openWithin({ hours: [season("0101", "1231", none)], allDay: true }, "2026-09-25", 60)).toBe(false);
    expect(openWithin({ hours: [season("0101", "1231", every(480, 1320))], allDay: true }, "2026-09-25", 1)).toBe(true);
  });

  it("follows a season that ends (live TSD: Dominican Republic closed after April 3)", () => {
    const dr = { hours: [season("0101", "0402", every(480, 1200)), season("0403", "1231", none)] };
    expect(openWithin(dr, "2026-09-25", 60)).toBe(false);
    expect(openWithin(dr, "2026-03-20", 60)).toBe(true);
    // Seasons repeat every year: from Nov 3 the window reaches Jan 1 and TSD itself would quote
    // January. Deliberate: a location closed for good needs its hours removed in TSD, or
    // TSD_HIDDEN_LOCATIONS.
    expect(openWithin(dr, "2026-11-02", 60)).toBe(false);
    expect(openWithin(dr, "2026-11-03", 60)).toBe(true);
  });

  it("stays open until the last open day (live TSD: Peru closes October 15)", () => {
    const pe = { hours: [season("0101", "1015", every(420, 1380)), season("1016", "1231", none)] };
    expect(openWithin(pe, "2026-09-25", 60)).toBe(true);
    expect(openWithin(pe, "2026-10-16", 60)).toBe(false);
  });

  it("doesn't borrow another season for dates no season covers", () => {
    expect(openWithin({ hours: [season("0101", "0402", every(480, 1200))] }, "2026-09-25", 60)).toBe(false);
  });

  it("handles seasons that wrap the year end and closed weekdays", () => {
    const winter = { hours: [season("1101", "0228", { ...none, mon: day(480, 1020) })] };
    expect(openWithin(winter, "2026-12-30", 3)).toBe(false); // Wed to Fri: all closed
    expect(openWithin(winter, "2026-12-30", 7)).toBe(true); // reaches Monday Jan 4
  });
});
