import { describe, expect, it } from "vitest";
import { fromTsdDateTime, isLocalDateTime, parseHours, toTsdDateTime, tsdTimestamp } from "./dates";

describe("TSD date-times", () => {
  it("formats the way REQRAT expects", () => {
    expect(toTsdDateTime({ date: "2026-10-17", time: "10:00" })).toBe("10172026 10:00 AM");
    expect(toTsdDateTime({ date: "2026-10-17", time: "00:30" })).toBe("10172026 12:30 AM");
    expect(toTsdDateTime({ date: "2026-10-17", time: "12:00" })).toBe("10172026 12:00 PM");
    expect(toTsdDateTime({ date: "2026-10-17", time: "23:59" })).toBe("10172026 11:59 PM");
  });

  it("round-trips", () => {
    for (const time of ["00:00", "09:05", "12:00", "13:30", "23:59"]) {
      const v = { date: "2027-02-28", time };
      expect(fromTsdDateTime(toTsdDateTime(v))).toEqual(v);
    }
    expect(fromTsdDateTime("11182013 10:00 am")).toEqual({ date: "2013-11-18", time: "10:00" });
  });

  it("rejects impossible dates", () => {
    expect(isLocalDateTime({ date: "2026-02-30", time: "10:00" })).toBe(false);
    expect(isLocalDateTime({ date: "2026-10-17", time: "24:00" })).toBe(false);
    expect(() => toTsdDateTime({ date: "2026-13-01", time: "10:00" })).toThrow(RangeError);
    expect(fromTsdDateTime("02302026 10:00 AM")).toBeUndefined();
  });

  it("parses business hours, including split shifts", () => {
    expect(parseHours("0800-1730")).toEqual([{ open: 480, close: 1050 }]);
    expect(parseHours("0000-0100,0500-2359")).toEqual([
      { open: 0, close: 60 },
      { open: 300, close: 1439 },
    ]);
    expect(parseHours("0800-2400")).toEqual([{ open: 480, close: 1439 }]);
    expect(parseHours("garbage")).toEqual([]);
    expect(parseHours(undefined)).toEqual([]);
  });

  it("stamps the envelope in Eastern time", () => {
    // 15:08:46 UTC on 2013-06-14 is 11:08:46 AM EDT, matching the spec sample.
    expect(tsdTimestamp(new Date(Date.UTC(2013, 5, 14, 15, 8, 46)))).toBe("6/14/2013 11:08:46 AM");
    expect(tsdTimestamp(new Date(Date.UTC(2026, 0, 5, 4, 0, 0)))).toBe("1/4/2026 11:00:00 PM");
    // Plain ASCII only, whatever the ICU version does with spacing.
    expect(tsdTimestamp(new Date())).toMatch(/^[ -~]+$/);
  });
});
