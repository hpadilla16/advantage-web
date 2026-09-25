import { z } from "zod";
import raw from "@/content/locations.json";
import type { CounterCharge } from "@/lib/pricing/estimate";

/**
 * Per-location information TSD doesn't hold, one entry per location. The fields mirror the
 * "Locations", "Counter charges" and "Protection & extras" tabs of the info request sent to
 * Advantage, so their answers can be imported as-is. Money is cents in the location's currency.
 */
const cents = z.number().int().min(0);

const counterCharge = z
  .object({
    name: z.string().min(1),
    basis: z.enum(["per-day", "per-rental", "percent-of-rate"]),
    amount: cents.optional(),
    percent: z.number().min(0).max(100).optional(),
    always: z.boolean(),
    appliesWhen: z.string().optional(),
    nameEs: z.string().optional(),
    appliesWhenEs: z.string().optional(),
    /** Required: the TSD extra code for the same charge, or null if it isn't set up in TSD. */
    tsdCode: z.string().min(1).nullable(),
  })
  .refine((c) => (c.basis === "percent-of-rate" ? c.percent !== undefined : c.amount !== undefined), {
    message: "per-day/per-rental need amount; percent-of-rate needs percent",
  });

const protection = z.object({
  name: z.string().min(1),
  type: z.enum([
    "damage-waiver",
    "damage-waiver-liability",
    "liability",
    "required-liability",
    "personal-accident",
    "mandatory-by-law",
    "additional-driver",
    "child-seat",
    "toll-pass",
    "prepaid-fuel",
    "gps",
    "other",
  ]),
  amount: cents,
  per: z.enum(["day", "rental"]),
  requiredByLaw: z.boolean().default(false),
  /** What the customer pays if the car is damaged with this product. */
  deductible: cents.optional(),
  deposit: cents.optional(),
  covers: z.string().min(1),
  nameEs: z.string().optional(),
  coversEs: z.string().optional(),
  tsdCode: z.string().optional(),
});

export const locationContentSchema = z.object({
  id: z.string().min(2),
  /** True while the entry holds placeholder values, not Advantage's answers. */
  sample: z.boolean().default(false),
  operator: z.string().optional(),
  confirmationPrefix: z.string().optional(),
  directions: z.string().optional(),
  directionsEs: z.string().optional(),
  shuttleEveryMinutes: z.number().int().positive().optional(),
  afterHoursReturns: z
    .object({ allowed: z.boolean(), how: z.string().optional(), howEs: z.string().optional(), fee: cents.optional() })
    .optional(),
  deposit: z.object({
    credit: cents,
    debitAccepted: z.enum(["yes", "no", "some"]),
    debit: cents.optional(),
  }),
  localRenter: z
    .object({
      description: z.string(),
      descriptionEs: z.string().optional(),
      creditOnly: z.boolean(),
      deposit: cents.optional(),
      milesPerDay: z.number().int().optional(),
    })
    .optional(),
  minAge: z.number().int().min(16).max(30),
  youngDriverFeePerDay: cents.optional(),
  additionalDriverFeePerDay: cents.optional(),
  lateCancellationFee: z.union([cents, z.literal("none")]).optional(),
  languages: z.array(z.string()).default([]),
  owner: z.object({ name: z.string(), email: z.email() }).optional(),
  counterCharges: z.array(counterCharge).default([]),
  protection: z.array(protection).default([]),
});

export type LocationContent = z.infer<typeof locationContentSchema>;

let cache: Map<string, LocationContent> | undefined;

export interface ContentOptions {
  /** Include entries still marked `sample` (placeholder values). Only in mock mode. */
  includeSample: boolean;
  /** Language for the customer-facing texts; Spanish falls back to English where missing. */
  lang?: "en" | "es";
}

/** The entry with every customer-facing text in the requested language. */
function localize(e: LocationContent, lang: "en" | "es"): LocationContent {
  if (lang === "en") return e;
  return {
    ...e,
    directions: e.directionsEs ?? e.directions,
    afterHoursReturns: e.afterHoursReturns && { ...e.afterHoursReturns, how: e.afterHoursReturns.howEs ?? e.afterHoursReturns.how },
    localRenter: e.localRenter && { ...e.localRenter, description: e.localRenter.descriptionEs ?? e.localRenter.description },
    counterCharges: e.counterCharges.map((c) => ({ ...c, name: c.nameEs ?? c.name, appliesWhen: c.appliesWhenEs ?? c.appliesWhen })),
    protection: e.protection.map((p) => ({ ...p, name: p.nameEs ?? p.name, covers: p.coversEs ?? p.covers })),
  };
}

/** Parses once; a malformed file fails loudly at first use rather than rendering wrong prices. */
function all(): Map<string, LocationContent> {
  if (cache) return cache;
  const list = z.array(locationContentSchema).parse(raw);
  const ids = new Set<string>();
  for (const l of list) {
    if (ids.has(l.id)) throw new Error(`Duplicate location content for ${l.id}`);
    ids.add(l.id);
  }
  return (cache = new Map(list.map((l) => [l.id.toUpperCase(), l])));
}

export function locationContent(id: string, opts: ContentOptions): LocationContent | undefined {
  const entry = all().get(id.toUpperCase());
  return entry && (opts.includeSample || !entry.sample) ? localize(entry, opts.lang ?? "en") : undefined;
}

/**
 * The location's counter charges, or undefined when there is no usable entry for it. An empty
 * list means "confirmed: no counter charges"; undefined means "we don't know yet".
 */
export function counterChargesFor(id: string, opts: ContentOptions): CounterCharge[] | undefined {
  const entry = locationContent(id, opts);
  if (!entry) return undefined;
  return entry.counterCharges.map(
    ({ name, basis, amount, percent, always, appliesWhen, tsdCode }) => ({ name, basis, amount, percent, always, appliesWhen, tsdCode }),
  );
}

/** Confirmation prefix → location id. Prefixes aren't secret, so they live with the content. */
export function confirmationPrefixes(opts: ContentOptions): Record<string, string> {
  const out: Record<string, string> = {};
  for (const l of all().values()) {
    if (l.confirmationPrefix && (opts.includeSample || !l.sample)) out[l.confirmationPrefix.toUpperCase()] = l.id;
  }
  return out;
}
