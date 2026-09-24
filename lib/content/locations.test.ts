import { describe, expect, it } from "vitest";
import { confirmationPrefixes, counterChargesFor, locationContent, locationContentSchema } from "./locations";

const mock = { includeSample: true };
const live = { includeSample: false };

describe("location content", () => {
  it("loads and validates the content file", () => {
    const mco = locationContent("mco", mock);
    expect(mco).toMatchObject({ id: "MCO", sample: true, minAge: 21, deposit: { credit: 50000 } });
    expect(mco?.localRenter).toMatchObject({ creditOnly: true, deposit: 100000, milesPerDay: 150 });
    expect(locationContent("ZZZ", mock)).toBeUndefined();
  });

  it("keeps placeholder (sample) entries out of live mode", () => {
    expect(locationContent("MCO", live)).toBeUndefined();
    expect(counterChargesFor("MCO", live)).toBeUndefined();
    expect(confirmationPrefixes(live)).toEqual({});
    expect(confirmationPrefixes(mock)).toEqual({ WMC: "MCO", WCU: "CUN" });
  });

  it("exposes counter charges in the estimate's shape", () => {
    expect(counterChargesFor("CUN", mock)).toEqual([
      {
        name: "Mexico third-party liability (required by law)",
        basis: "per-day",
        amount: 1200,
        percent: undefined,
        always: true,
        appliesWhen: undefined,
        tsdCode: "TPL",
      },
    ]);
    expect(counterChargesFor("ZZZ", mock)).toBeUndefined();
  });

  it("rejects entries that would produce wrong prices", () => {
    const base = { id: "XXX", deposit: { credit: 50000, debitAccepted: "yes" }, minAge: 21 };
    const charge = { name: "X", basis: "per-day", amount: 100, always: true, tsdCode: null };
    expect(locationContentSchema.safeParse({ ...base, counterCharges: [charge] }).success).toBe(true);
    // Dollars instead of cents, percent charge without a percent, negative amount.
    expect(locationContentSchema.safeParse({ ...base, deposit: { credit: 500.5, debitAccepted: "yes" } }).success).toBe(false);
    expect(
      locationContentSchema.safeParse({ ...base, counterCharges: [{ ...charge, basis: "percent-of-rate", amount: undefined }] }).success,
    ).toBe(false);
    expect(locationContentSchema.safeParse({ ...base, counterCharges: [{ ...charge, amount: -1 }] }).success).toBe(false);
    // The TSD match must be stated explicitly (a code, or null).
    const { tsdCode: _omit, ...unstated } = charge;
    void _omit;
    expect(locationContentSchema.safeParse({ ...base, counterCharges: [unstated] }).success).toBe(false);
  });
});
