import type { Cents, TsdPricing } from "@/lib/domain/types";

/** A charge a location collects at the counter, from Advantage's per-location sheet. */
export interface CounterCharge {
  name: string;
  basis: "per-day" | "per-rental" | "percent-of-rate";
  /** Cents, for per-day and per-rental. */
  amount?: Cents;
  /** Percent (e.g. 10 = 10%), for percent-of-rate. */
  percent?: number;
  /** When false the charge only applies in some cases: it is listed as "may apply", not added. */
  always: boolean;
  appliesWhen?: string;
  /**
   * Where TSD already carries this charge: its extra code (e.g. "CFC"), or the exact
   * description of the TSD tax line (e.g. "CONCESSION FEE"). null when TSD doesn't carry it.
   * Always stated explicitly: charge names differ too much between systems to guess.
   */
  tsdCode: string | null;
}

/** Something the customer chose to see in the estimate (protection, extras), priced by the location. */
export interface OptionalCharge {
  name: string;
  basis: "per-day" | "per-rental";
  amount: Cents;
  /** When TSD bills the same product, its extra code: skipped if already in TSD's bill. */
  tsdCode?: string;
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
  /** Counter charges that only apply in some cases, shown as "may apply" (not in the total). */
  conditional: { name: string; amount: Cents; appliesWhen?: string }[];
  /** True when the location's counter charges are added before tax (tax on them isn't known). */
  locationFeesExcludeTax: boolean;
  /**
   * Where the total's charges come from. "known": TSD's bill plus the location's own charge
   * sheet. "tsd": TSD's bill alone, which is what Advantage has set up in its reservation
   * system (and what advantage.com shows), so it stands as the estimate.
   */
  locationCharges: "known" | "tsd";
  /** False when something couldn't be priced (e.g. TSD sent no rental day count). */
  complete: boolean;
  /** False when TSD's own lines didn't add up to its TotalCharges (an "Other charges" line covers the gap). */
  reconciled: boolean;
  /** Everything is paid at pickup in P1. */
  payAt: "pickup";
}

const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

/**
 * Combines TSD's estimated bill with the location's counter charges, so the customer sees
 * everything the counter will collect. A counter charge whose TSD code already appears in
 * TSD's bill is not added twice.
 */
export function buildEstimate(input: {
  pricing: TsdPricing;
  currency: string;
  /** The location's counter charges; undefined when we have no confirmed sheet for it. */
  counterCharges: CounterCharge[] | undefined;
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

  // Some fees are set up in TSD as extras (with a code), others as taxes (description only).
  const inTsd = new Set([...p.extras.map((e) => norm(e.code)), ...p.taxes.map((t) => norm(t.description))]);
  const conditional: Estimate["conditional"] = [];
  let locationFees = 0;
  // A per-day charge can't be priced without TSD's day count: say so rather than drop it.
  let complete = true;
  for (const c of input.counterCharges ?? []) {
    if (c.tsdCode && inTsd.has(norm(c.tsdCode))) continue;
    if (c.basis === "per-day" && p.rentalDays <= 0) {
      complete = false;
      continue;
    }
    const amount =
      c.basis === "per-day"
        ? (c.amount ?? 0) * p.rentalDays
        : c.basis === "per-rental"
          ? (c.amount ?? 0)
          : Math.round((p.rateCharge * (c.percent ?? 0)) / 100);
    if (!amount) continue;
    if (!c.always) {
      conditional.push({ name: c.name, amount, appliesWhen: c.appliesWhen });
      continue;
    }
    locationFees++;
    lines.push({ kind: "location-fee", label: c.name, amount, source: "location" });
  }

  for (const o of input.optional ?? []) {
    if (o.tsdCode && inTsd.has(norm(o.tsdCode))) continue;
    if (o.basis === "per-day" && p.rentalDays <= 0) {
      complete = false;
      continue;
    }
    const amount = o.basis === "per-day" ? o.amount * p.rentalDays : o.amount;
    lines.push({ kind: "optional", label: o.name, amount, source: "choice" });
  }

  return {
    currency: input.currency,
    rentalDays: p.rentalDays,
    lines,
    total: lines.reduce((s, l) => s + l.amount, 0),
    conditional,
    locationFeesExcludeTax: locationFees > 0,
    locationCharges: input.counterCharges ? "known" : "tsd",
    complete,
    reconciled,
    payAt: "pickup",
  };
}
