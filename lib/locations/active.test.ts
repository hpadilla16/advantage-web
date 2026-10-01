import { describe, expect, it } from "vitest";
import { ADVANTAGE_ACTIVE, OFF_SITE_WITH_BOOKINGS } from "./active";
import { ALWAYS_HIDDEN, isKnownLocation } from "./identity";

describe("Advantage's active locations (2026-10-01)", () => {
  it("is their 31 locations, each with its Advantage name and code in the identity table", () => {
    expect(ADVANTAGE_ACTIVE.size).toBe(31);
    for (const id of ADVANTAGE_ACTIVE) expect(isKnownLocation(id), id).toBe(true);
  });

  it("leaves out Nicosia Downtown and the Cayman resort offices", () => {
    for (const id of ["LCAC01", "EEO", "SMB"]) expect(ADVANTAGE_ACTIVE.has(id), id).toBe(false);
    for (const id of ALWAYS_HIDDEN) expect(ADVANTAGE_ACTIVE.has(id), id).toBe(false);
  });

  it("keeps the offices taken off the site in Manage booking, so their bookings can be found", () => {
    expect([...OFF_SITE_WITH_BOOKINGS].sort()).toEqual(["EEO", "LCAC01", "SMB"]);
    for (const id of OFF_SITE_WITH_BOOKINGS) {
      expect(ADVANTAGE_ACTIVE.has(id), id).toBe(false);
      expect(isKnownLocation(id), id).toBe(true);
    }
  });
});
