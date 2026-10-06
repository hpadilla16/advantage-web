import { describe, expect, it } from "vitest";
import { ADVANTAGE_ACTIVE, COMING_SOON, OFF_SITE_WITH_BOOKINGS } from "./active";
import { ALWAYS_HIDDEN, isKnownLocation } from "./identity";

describe("Advantage's active locations (2026-10-01, Nicosia Downtown back 2026-10-06)", () => {
  it("is their 31 bookable locations, each with its Advantage name and code in the identity table", () => {
    expect(ADVANTAGE_ACTIVE.size).toBe(31);
    expect(ADVANTAGE_ACTIVE.has("LCAC01")).toBe(true);
    for (const id of ADVANTAGE_ACTIVE) expect(isKnownLocation(id), id).toBe(true);
  });

  it("leaves out the Cayman resort offices", () => {
    for (const id of ["EEO", "SMB"]) expect(ADVANTAGE_ACTIVE.has(id), id).toBe(false);
    for (const id of ALWAYS_HIDDEN) expect(ADVANTAGE_ACTIVE.has(id), id).toBe(false);
  });

  it("keeps the offices taken off the site in Manage booking, so their bookings can be found", () => {
    expect([...OFF_SITE_WITH_BOOKINGS].sort()).toEqual(["EEO", "IAH", "SMB"]);
    for (const id of OFF_SITE_WITH_BOOKINGS) {
      expect(ADVANTAGE_ACTIVE.has(id), id).toBe(false);
      expect(isKnownLocation(id), id).toBe(true);
    }
  });

  it("shows Houston as coming soon: not bookable, but its bookings can still be found", () => {
    expect(COMING_SOON.map((c) => c.id)).toEqual(["IAH"]);
    for (const { id } of COMING_SOON) {
      expect(ADVANTAGE_ACTIVE.has(id), id).toBe(false);
      expect(OFF_SITE_WITH_BOOKINGS, id).toContain(id);
      expect(isKnownLocation(id), id).toBe(true);
    }
  });
});
