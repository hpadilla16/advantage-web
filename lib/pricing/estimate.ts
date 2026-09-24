import type { Cents, TsdPricing } from "@/lib/domain/types";

/** A charge a location collects at the counter, from Advantage's per-location sheet. */
export interface CounterCharge {
  name: string;
  basis: "per-day" | "per-rental" | "percent-of-rate";
  /** Cents, for per-day and per-rental. */
  amount?: Cents;
  /** Percent (e.g. 10 = 10%), for percent-of-rate. */
  percent?: number;
  /** When false the charge only applies in some cases and is not added to the estimate. */
  always: boolean;
  /** The TSD extra code, when the charge is also set up in TSD. */
  tsdCode?: string;
}

/** Something the customer chose to see in the estimate (protection, extras), priced by the location. */
export interface OptionalCharge {
  name: string;
  basis: "per-day" | "per-rental";
  amount: Cents;
}

export type EstimateLineKind =
  | "rate"
  | "discount"
  | "mileage"
  | "late"
  | "surcharge"
  | "tax"
  | "fee"
  | "location-fee"
  | "optional"
  | "adjustment";

export interface EstimateLine {
  kind: EstimateLineKind;
  label: string;
  amount: Cents;
  /** Where the number comes from: TSD, the location's sheet, or the customer's choice. */
  source: "tsd" | "location" | "choice";
  code?: string;
}

export interface Estimate {
  currency: string;
  rentalDays: number;
  lines: EstimateLine[];
  total: Cents;
  /** False when TSD's own lines didn't add up to its TotalCharges (an "Other charges" line covers the gap). */
  reconciled: boolean;
  /** Everything is paid at pickup in P1. */
  payAt: "pickup";
}

const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

/**
 * Combines TSD's estimated bill with the location's counter charges, so the customer sees
 * everything the counter will collect. A counter charge already present in TSD (same code or
 * name) is not added twice.
 */
export function buildEstimate(input: {
  pricing: TsdPricing;
  currency: string;
  counterCharges?: CounterCharge[];
  optional?: OptionalCharge[];
}): Estimate {
  const { pricing: p } = input;
  const lines: EstimateLine[] = [{ kind: "rate", label: "Base rate", amount: p.rateCharge, source: "tsd" }];
  // RatePlusLate already contains the late charge; show it on its own line.
  const late = p.ratePlusLate - p.rateCharge;
  if (late > 0) lines.push({ kind: "late", label: "Late return", amount: late, source: "tsd" });
  if (p.rateDiscount) lines.push({ kind: "discount", label: "Discount", amount: p.rateDiscount, source: "tsd" });
  if (p.mileageCharge) lines.push({ kind: "mileage", label: "Mileage", amount: p.mileageCharge, source: "tsd" });
  if (p.surcharge) lines.push({ kind: "surcharge", label: "Surcharges", amount: p.surcharge, source: "tsd" });
  for (const e of p.extras) {
    lines.push({ kind: e.autoApplied ? "fee" : "optional", label: e.description, amount: e.amount, source: "tsd", code: e.code });
  }
  for (const t of p.taxes) lines.push({ kind: "tax", label: t.description, amount: t.amount, source: "tsd" });

  const tsdSum = lines.reduce((s, l) => s + l.amount, 0);
  const reconciled = tsdSum === p.totalCharges;
  if (!reconciled) {
    lines.push({ kind: "adjustment", label: "Other charges", amount: p.totalCharges - tsdSum, source: "tsd" });
  }

  // Some fees are set up in TSD as taxes (e.g. "CONCESSION FEE"), others as auto-applied extras.
  const inTsd = new Set([
    ...p.extras.flatMap((e) => [norm(e.code), norm(e.description)]),
    ...p.taxes.map((t) => norm(t.description)),
  ]);
  for (const c of input.counterCharges ?? []) {
    if (!c.always) continue;
    if (inTsd.has(norm(c.name)) || (c.tsdCode && inTsd.has(norm(c.tsdCode)))) continue;
    const amount =
      c.basis === "per-day"
        ? (c.amount ?? 0) * p.rentalDays
        : c.basis === "per-rental"
          ? (c.amount ?? 0)
          : Math.round((p.rateCharge * (c.percent ?? 0)) / 100);
    if (amount) lines.push({ kind: "location-fee", label: c.name, amount, source: "location" });
  }

  for (const o of input.optional ?? []) {
    const amount = o.basis === "per-day" ? o.amount * p.rentalDays : o.amount;
    lines.push({ kind: "optional", label: o.name, amount, source: "choice" });
  }

  return {
    currency: input.currency,
    rentalDays: p.rentalDays,
    lines,
    total: lines.reduce((s, l) => s + l.amount, 0),
    reconciled,
    payAt: "pickup",
  };
}
