import { describe, expect, it } from "vitest";
import { counterChargesFor, locationContent, locationContentSchema } from "./locations";

describe("location content", () => {
  it("loads and validates the content file", () => {
    const mco = locationContent("mco");
    expect(mco).toMatchObject({ id: "MCO", sample: true, minAge: 21, deposit: { credit: 50000 } });
    expect(mco?.localRenter).toMatchObject({ creditOnly: true, deposit: 100000, milesPerDay: 150 });
    expect(locationContent("ZZZ")).toBeUndefined();
  });

  it("exposes counter charges in the estimate's shape", () => {
    expect(counterChargesFor("CUN")).toEqual([
      { name: "Mexico third-party liability (required by law)", basis: "per-day", amount: 1200, percent: undefined, always: true, tsdCode: "TPL" },
    ]);
    expect(counterChargesFor("ZZZ")).toEqual([]);
  });

  it("rejects entries that would produce wrong prices", () => {
    const base = { id: "XXX", deposit: { credit: 50000, debitAccepted: "yes" }, minAge: 21 };
    expect(locationContentSchema.safeParse(base).success).toBe(true);
    // Dollars instead of cents, percent charge without a percent, negative amount.
    expect(locationContentSchema.safeParse({ ...base, deposit: { credit: 500.5, debitAccepted: "yes" } }).success).toBe(false);
    expect(
      locationContentSchema.safeParse({ ...base, counterCharges: [{ name: "X", basis: "percent-of-rate", always: true }] }).success,
    ).toBe(false);
    expect(
      locationContentSchema.safeParse({ ...base, counterCharges: [{ name: "X", basis: "per-day", amount: -1, always: true }] }).success,
    ).toBe(false);
  });
});
