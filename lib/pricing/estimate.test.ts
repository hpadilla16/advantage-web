import { describe, expect, it } from "vitest";
import type { TsdPricing } from "@/lib/domain/types";
import { buildEstimate } from "./estimate";

/** The spec's REQRAT sample (MIA, 9 days), in cents. */
const MIA: TsdPricing = {
  rentalDays: 9,
  rateCharge: 9565,
  ratePlusLate: 9565,
  mileageCharge: 0,
  lateCharge: 0,
  rateDiscount: 0,
  surcharge: 0,
  totalTaxes: 2276,
  totalExtras: 6070,
  totalCharges: 17911,
  taxes: [
    { description: "CONCESSION FEE", amount: 969 },
    { description: "VEHICLE LICENSING", amount: 135 },
    { description: "STATE TAX", amount: 1172 },
  ],
  extras: [
    { code: "CFC", description: "CUSTOMER FACILITY CHARGE", amount: 4140, autoApplied: true },
    { code: "ENERGYSCH", description: "ENERGY SURCHARGE", amount: 103, autoApplied: true },
    { code: "FLSCHG", description: "FLORIDA SURCHARGE", amount: 1827, autoApplied: true },
  ],
};

describe("buildEstimate", () => {
  it("itemizes TSD's bill and matches its total", () => {
    const e = buildEstimate({ pricing: MIA, currency: "USD", counterCharges: [] });
    expect(e.total).toBe(17911);
    expect(e.reconciled).toBe(true);
    expect(e.payAt).toBe("pickup");
    expect(e.lines.map((l) => l.label)).toEqual([
      "Base rate",
      "CUSTOMER FACILITY CHARGE",
      "ENERGY SURCHARGE",
      "FLORIDA SURCHARGE",
      "CONCESSION FEE",
      "VEHICLE LICENSING",
      "STATE TAX",
    ]);
  });

  it("handles discounts and surcharges the way the spec's totals do", () => {
    // Spec case 7: 55.00 rate, -5.50 discount, 12.25 tax, 10.39 extras, 5.89 surcharge = 78.03
    const e = buildEstimate({
      currency: "USD",
      counterCharges: [],
      pricing: {
        ...MIA,
        rentalDays: 1,
        rateCharge: 5500,
        ratePlusLate: 5500,
        rateDiscount: -550,
        surcharge: 589,
        totalCharges: 7803,
        taxes: [{ description: "TAX", amount: 1225 }],
        extras: [{ code: "AF", description: "AIRPORT FEE", amount: 1039, autoApplied: true }],
      },
    });
    expect(e.reconciled).toBe(true);
    expect(e.total).toBe(7803);
  });

  it("covers a gap in TSD's lines with an explicit 'Other charges' line", () => {
    const e = buildEstimate({ pricing: { ...MIA, totalCharges: 18011 }, currency: "USD", counterCharges: [] });
    expect(e.reconciled).toBe(false);
    expect(e.lines.at(-1)).toMatchObject({ kind: "adjustment", amount: 100 });
    expect(e.total).toBe(18011);
  });

  it("adds counter charges that TSD doesn't carry, matched explicitly, without double counting", () => {
    const e = buildEstimate({
      pricing: MIA,
      currency: "USD",
      counterCharges: [
        { name: "Customer facility charge", basis: "per-day", amount: 460, always: true, tsdCode: "CFC" }, // TSD extra
        { name: "Concession Fee", basis: "percent-of-rate", percent: 10, always: true, tsdCode: "Concession fee" }, // TSD tax
        { name: "Mexico liability insurance", basis: "per-day", amount: 1200, always: true, tsdCode: "TPL" }, // code not in this bill
        { name: "Airport access fee", basis: "percent-of-rate", percent: 10, always: true, tsdCode: null },
      ],
    });
    const location = e.lines.filter((l) => l.source === "location");
    expect(location.map((l) => [l.label, l.amount])).toEqual([
      ["Mexico liability insurance", 10800],
      ["Airport access fee", 957],
    ]);
    expect(e.total).toBe(17911 + 10800 + 957);
    expect(e.locationFeesExcludeTax).toBe(true);
    expect(buildEstimate({ pricing: MIA, currency: "USD", counterCharges: [] }).locationFeesExcludeTax).toBe(false);
  });

  it("never matches by name alone: a similar-looking charge without a TSD code is added", () => {
    const e = buildEstimate({
      pricing: MIA,
      currency: "USD",
      counterCharges: [{ name: "CUSTOMER FACILITY CHARGE", basis: "per-rental", amount: 100, always: true, tsdCode: null }],
    });
    expect(e.lines.filter((l) => l.source === "location")).toHaveLength(1);
  });

  it("lists conditional charges as 'may apply' instead of dropping them", () => {
    const e = buildEstimate({
      pricing: MIA,
      currency: "USD",
      counterCharges: [
        { name: "Toll service fee", basis: "per-rental", amount: 1500, always: false, appliesWhen: "Tolls without a pass", tsdCode: null },
      ],
    });
    expect(e.total).toBe(17911);
    expect(e.conditional).toEqual([{ name: "Toll service fee", amount: 1500, appliesWhen: "Tolls without a pass" }]);
  });

  it("adds what the customer chose to see, per day or per rental", () => {
    const e = buildEstimate({
      pricing: MIA,
      currency: "USD",
      counterCharges: [],
      optional: [
        { name: "Collision damage waiver", basis: "per-day", amount: 2499 },
        { name: "Child seat", basis: "per-rental", amount: 3000 },
      ],
    });
    expect(e.lines.filter((l) => l.source === "choice").map((l) => l.amount)).toEqual([2499 * 9, 3000]);
  });

  it("says when TSD's bill alone is the estimate (no charge sheet), not just an empty sheet", () => {
    expect(buildEstimate({ pricing: MIA, currency: "USD", counterCharges: undefined }).locationCharges).toBe("tsd");
    expect(buildEstimate({ pricing: MIA, currency: "USD", counterCharges: [] }).locationCharges).toBe("known");
  });

  it("marks the estimate incomplete instead of dropping per-day charges when TSD sends no day count", () => {
    const e = buildEstimate({
      pricing: { ...MIA, rentalDays: 0 },
      currency: "USD",
      counterCharges: [{ name: "Mexico liability", basis: "per-day", amount: 1200, always: true, tsdCode: null }],
      optional: [{ name: "CDW", basis: "per-day", amount: 2499 }],
    });
    expect(e.complete).toBe(false);
    expect(buildEstimate({ pricing: MIA, currency: "USD", counterCharges: [] }).complete).toBe(true);
  });

  it("doesn't count a chosen product twice when TSD already bills it", () => {
    const e = buildEstimate({
      pricing: MIA,
      currency: "USD",
      counterCharges: [],
      optional: [
        { name: "Customer facility charge", basis: "per-day", amount: 460, tsdCode: "CFC" },
        { name: "Child seat", basis: "per-rental", amount: 3000, tsdCode: "BABY" },
      ],
    });
    expect(e.lines.filter((l) => l.source === "choice").map((l) => l.label)).toEqual(["Child seat"]);
  });
});
