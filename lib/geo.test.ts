import { describe, expect, it } from "vitest";
import { isFlorida, nowIn, regionOf, sellsTollPackagesAtCounter, timeZoneOf, toIso2 } from "./geo";

describe("geo", () => {
  it("normalizes TSD country codes to ISO-2", () => {
    expect(toIso2("USA")).toBe("US");
    expect(toIso2("mex")).toBe("MX");
    expect(toIso2("US")).toBe("US");
    expect(toIso2("")).toBeUndefined();
  });

  it("decides the region once, the same way everywhere", () => {
    expect(regionOf({ country: "US", state: "FL" })).toBe("FL");
    expect(regionOf({ country: "US", state: "CA" })).toBe("other");
    expect(regionOf({ country: "MX" })).toBe("MX");
    expect(isFlorida({ country: toIso2("USA"), state: "FL" })).toBe(true);
  });

  it("picks each location's time zone", () => {
    expect(timeZoneOf({ country: "US", state: "FL" })).toBe("America/New_York");
    expect(timeZoneOf({ country: "MX", state: "QR" })).toBe("America/Cancun");
    expect(timeZoneOf({ country: "CR" })).toBe("America/Costa_Rica");
    expect(timeZoneOf({ country: "AU", state: "WA" })).toBe("Australia/Perth");
    expect(timeZoneOf({ country: "ZZ", utcOffsetMinutes: -360 })).toBe("Etc/GMT+6");
  });

  it("reads the local date and time in a zone", () => {
    // 2026-10-17 03:30 UTC is still Oct 16 in Orlando (23:30) and in Costa Rica (21:30).
    const t = new Date(Date.UTC(2026, 9, 17, 3, 30));
    expect(nowIn("America/New_York", t)).toEqual({ date: "2026-10-16", minutes: 23 * 60 + 30 });
    expect(nowIn("America/Costa_Rica", t)).toEqual({ date: "2026-10-16", minutes: 21 * 60 + 30 });
    expect(nowIn("Asia/Nicosia", t).date).toBe("2026-10-17");
  });

  it("says toll packages are sold at the counter in the US and Puerto Rico only (2026-10-03)", () => {
    expect(sellsTollPackagesAtCounter({ country: "US", state: "FL" })).toBe(true);
    expect(sellsTollPackagesAtCounter({ country: "PR" })).toBe(true);
    for (const country of ["MX", "CA", "KY", "CR", "AU", "AL"]) expect(sellsTollPackagesAtCounter({ country }), country).toBe(false);
  });
});
