import { describe, expect, it } from "vitest";
import type { HoursSeason } from "@/lib/domain/types";
import { addDays, intervalsOn, nearestSlot, timeSlots } from "./hours";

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
