import "server-only";
import { locationContent, counterChargesFor } from "@/lib/content/locations";
import type { Cents, Location } from "@/lib/domain/types";
import { classInfo, debitAllowed, sizeRank, type BodyGroup } from "@/lib/fleet/acriss";
import { buildEstimate, type Estimate } from "@/lib/pricing/estimate";
import { getTsd } from "@/lib/tsd";
import type { Interval } from "@/lib/tsd/dates";
import type { RequestContext } from "@/lib/tsd/envelope";
import { TsdError, type TsdErrorKind } from "@/lib/tsd/errors";
import { dropoffOf, pickupOf, type SearchQuery } from "./query";

/** One car as the results page shows it. Built on the server; no TSD internals. */
export interface OfferView {
  rateId: string;
  classCode: string;
  group: BodyGroup;
  sizeRank: number;
  model?: string;
  special: boolean;
  passengers?: number;
  luggage?: number;
  mpg?: { city?: number; highway?: number };
  minAge?: number;
  wasRateAmount?: Cents;
  rateAmount?: Cents;
  debitAllowed: boolean;
  estimate?: Estimate;
}

export interface DriverRules {
  /** What the counter will hold on the card, given the driver's answers. */
  deposit?: Cents;
  creditCardOnly: boolean;
  /** Free miles per day for Florida locals; undefined = unlimited / not stated. */
  milesPerDay?: number;
  /** Specific rules for this driver, shown at the top of results and on review. */
  notes: ("florida-local" | "international")[];
}

export type ResultsOutcome =
  | {
      ok: true;
      location: Location;
      returnLocation?: Location;
      currency: string;
      offers: OfferView[];
      pickupHours: Interval[];
      returnHours: Interval[];
      rules: DriverRules;
      /** False when we have no confirmed counter-charge sheet for the location. */
      chargesKnown: boolean;
    }
  | { ok: false; error: TsdErrorKind | "unavailable" | "unknown-location"; location?: Location };

function driverRules(location: Location, q: SearchQuery, includeSample: boolean): DriverRules {
  const content = locationContent(location.id, { includeSample });
  const inUS = location.address.country === "US" || location.address.country === "PR";
  const florida = inUS && location.address.state === "FL";
  const local = florida && q.floridaLocal === "1";
  const international = inUS && q.residence !== "US";
  return {
    deposit: local ? (content?.localRenter?.deposit ?? content?.deposit.credit) : content?.deposit.credit,
    creditCardOnly: local ? (content?.localRenter?.creditOnly ?? true) : international,
    milesPerDay: local ? content?.localRenter?.milesPerDay : undefined,
    notes: [...(local ? (["florida-local"] as const) : []), ...(international ? (["international"] as const) : [])],
  };
}

export async function searchResults(q: SearchQuery, context?: RequestContext): Promise<ResultsOutcome> {
  const tsd = getTsd();
  const includeSample = tsd.mode === "mock";
  let locations: Location[];
  try {
    locations = await tsd.locations();
  } catch {
    return { ok: false, error: "unavailable" };
  }
  const location = locations.find((l) => l.id === q.location);
  if (!location) return { ok: false, error: "unknown-location" };
  const returnLocation = q.returnLocation ? locations.find((l) => l.id === q.returnLocation) : undefined;

  try {
    const [rates, classes] = await Promise.all([
      tsd.client.searchRates(
        {
          locationId: q.location,
          returnLocationId: q.returnLocation,
          pickup: pickupOf(q),
          dropoff: dropoffOf(q),
          discountCode: q.discountCode,
          companyNumber: q.companyNumber,
        },
        context,
      ),
      // Class details (MPG) are a nice-to-have: results still render without them.
      tsd.client.getClasses(q.location).catch(() => []),
    ]);
    const counterCharges = counterChargesFor(q.location, { includeSample });
    const byCode = new Map(classes.map((c) => [c.code, c]));
    const offers: OfferView[] = rates.offers.map((o) => {
      const cls = byCode.get(o.classCode);
      const info = classInfo(o.classCode);
      return {
        rateId: o.rateId,
        classCode: o.classCode,
        group: info.group,
        sizeRank: sizeRank(o.classCode),
        model: o.model ?? cls?.similar,
        special: info.category === "X",
        passengers: o.passengers ?? cls?.passengers,
        luggage: o.luggage ?? cls?.luggage,
        mpg: cls?.mpgCity || cls?.mpgHighway ? { city: cls?.mpgCity, highway: cls?.mpgHighway } : undefined,
        minAge: o.minAge,
        wasRateAmount: o.wasRateAmount,
        rateAmount: o.rateAmount,
        debitAllowed: debitAllowed(o.classCode),
        estimate: o.pricing ? buildEstimate({ pricing: o.pricing, currency: o.currency, counterCharges }) : undefined,
      };
    });
    return {
      ok: true,
      location,
      returnLocation,
      currency: rates.offers[0]?.currency ?? location.currency,
      offers,
      pickupHours: rates.pickupHours,
      returnHours: rates.returnHours,
      rules: driverRules(location, q, includeSample),
      chargesKnown: counterCharges !== undefined,
    };
  } catch (err) {
    if (err instanceof TsdError && err.kind !== "auth" && err.kind !== "unknown") {
      return { ok: false, error: err.kind, location };
    }
    console.error(JSON.stringify({ at: "results", error: err instanceof Error ? err.message : String(err) }));
    return { ok: false, error: "unavailable", location };
  }
}
