import "server-only";
import { counterChargesFor, locationContent } from "@/lib/content/locations";
import type { Cents, Location, OptionalService, TsdPricing } from "@/lib/domain/types";
import { classInfo, debitAllowed, sizeRank, type BodyGroup } from "@/lib/fleet/acriss";
import { classPhoto, type ClassPhoto } from "@/lib/fleet/photos";
import { isUsLocation, regionOf, type Region } from "@/lib/geo";
import { pickupKind, type PickupKind } from "@/lib/locations/pickup";
import { translator, type Locale } from "@/lib/i18n";
import { modelName } from "@/lib/text";
import { buildEstimate, type CounterCharge, type Estimate } from "@/lib/pricing/estimate";
import { appliesToClass, CODE_REJECTIONS, pickUnderageExtra } from "@/lib/pricing/underage";
import { getTsd } from "@/lib/tsd";
import type { RequestContext } from "@/lib/tsd/envelope";
import { TsdError, type TsdErrorKind } from "@/lib/tsd/errors";
import { logTsdFailure } from "@/lib/tsd/log";
import { dropoffOf, pickupOf, type SearchQuery } from "./query";

/** One car as the results page shows it. Built on the server; no TSD internals. */
export interface OfferView {
  /** Unique per offer: TSD's RateID may repeat across classes. */
  offerId: string;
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
  /** Free miles per day from the rate; undefined or 0 = unlimited. */
  freeMiles?: number;
  debitAllowed: boolean;
  /** Undefined = drawn placeholder. */
  photo?: ClassPhoto;
  estimate?: Estimate;
}

export interface DriverRules {
  /** What the counter will hold on the card, given the driver's answers. */
  deposit?: Cents;
  creditCardOnly: boolean;
  /** Free miles per day for Florida locals; undefined = unlimited / not stated. */
  milesPerDay?: number;
  /** Specific rules for this driver, shown at the top of results and on review. */
  notes: ("florida-local" | "florida-resident" | "international" | "no-debit" | "min-age" | "young-fee")[];
  /**
   * The location's rules for Florida residents, stated as a condition ("Florida residents: …"):
   * the search no longer asks (Advantage, 2026-10-07), so they're shown to everyone there.
   */
  floridaResident?: { creditOnly: boolean; deposit?: number; milesPerDay?: number };
  /** Youngest age in the driver's band, to flag cars with a higher minimum age. */
  driverMinAge: number;
  /** The location's own minimum age, when the driver's band is below it. */
  locationMinAge?: number;
}

export type ResultsOutcome =
  | {
      ok: true;
      location: Location;
      region: Region;
      pickupType: PickupKind;
      currency: string;
      offers: OfferView[];
      rules: DriverRules;
      /** API only (the pages don't read it): true when the location's charge sheet adds to TSD's bill. */
      chargesKnown: boolean;
      /** True while the site runs on sample data (mock TSD / sample content). */
      sample: boolean;
    }
  | { ok: false; error: TsdErrorKind | "unavailable" | "unknown-location"; location?: Location };

const AGE_FLOOR: Record<SearchQuery["age"], number> = { "21-24": 21, "25-29": 25, "30": 30 };

function driverRules(location: Location, q: SearchQuery, includeSample: boolean, youngFeeUnpriced = false): DriverRules {
  const content = locationContent(location.id, { includeSample });
  const local = regionOf(location.address) === "FL" && q.floridaLocal === "1";
  // The search no longer asks for the country of residence (Advantage, 2026-09-30): at a US
  // location the rule for international renters (credit card at pickup) is always stated.
  const international = isUsLocation(location.address);
  const noDebit = content?.deposit.debitAccepted === "no";
  const tooYoung = content !== undefined && AGE_FLOOR[q.age] < content.minAge;
  const notes: DriverRules["notes"] = [];
  if (local) notes.push("florida-local");
  // Not asked any more (Advantage, 2026-10-07): at a Florida location with local-renter rules,
  // they're stated as a condition, as the international-renter rule is above.
  // Without a confirmed sheet (every live Florida location today), the rule the old checkbox
  // applied still holds: Florida residents pay by credit card.
  const resident = regionOf(location.address) === "FL" && !local ? (content?.localRenter ?? ({ creditOnly: true } as { creditOnly: boolean; deposit?: number; milesPerDay?: number })) : undefined;
  if (resident) notes.push("florida-resident");
  if (international && !local) notes.push("international");
  if (noDebit && !local) notes.push("no-debit");
  if (tooYoung) notes.push("min-age");
  // Neither the sheet nor TSD prices an underage fee here (as on advantage.com, which then says
  // nothing): tell the driver one may still be charged at the counter.
  if (youngFeeUnpriced && !tooYoung) notes.push("young-fee");
  return {
    deposit: local ? (content?.localRenter?.deposit ?? content?.deposit.credit) : content?.deposit.credit,
    creditCardOnly: (local ? (content?.localRenter?.creditOnly ?? true) : false) || noDebit,
    milesPerDay: local ? content?.localRenter?.milesPerDay : undefined,
    floridaResident: resident
      ? { creditOnly: resident.creditOnly, deposit: resident.deposit, milesPerDay: resident.milesPerDay }
      : undefined,
    notes,
    driverMinAge: AGE_FLOOR[q.age],
    locationMinAge: tooYoung ? content.minAge : undefined,
  };
}

/** The location's counter charges plus the young-driver fee when it applies and is known. */
function chargesFor(location: Location, q: SearchQuery, lang: Locale, includeSample: boolean): CounterCharge[] | undefined {
  const charges = counterChargesFor(location.id, { includeSample, lang });
  if (!charges) return undefined;
  const fee = locationContent(location.id, { includeSample })?.youngDriverFeePerDay;
  if (q.age === "21-24" && fee) {
    return [...charges, { name: translator(lang)("fee.young"), basis: "per-day", amount: fee, always: true, tsdCode: null }];
  }
  return charges;
}

const incompleteIf = (missing: boolean, e: Estimate): Estimate => (missing ? { ...e, complete: false } : e);

interface UnderageFee {
  /** The location's TSD underage extra, sent on REQRAT so TSD prices (and taxes) it. */
  extra?: OptionalService;
  /** We couldn't tell whether the location charges one: the estimate must not claim completeness. */
  unknown: boolean;
}

/**
 * A 21–24 driver at a location whose charge sheet doesn't list a young-driver fee: TSD prices
 * the location's own underage extra into the quote. None in TSD means none is charged.
 */
async function underageFee(q: SearchQuery, location: Location, includeSample: boolean): Promise<UnderageFee> {
  if (q.age !== "21-24" || locationContent(location.id, { includeSample })?.youngDriverFeePerDay) return { unknown: false };
  let services: OptionalService[];
  try {
    services = await getTsd().extras(location.id);
  } catch (err) {
    logTsdFailure("results.extras", err);
    return { unknown: true };
  }
  return { extra: pickUnderageExtra(services), unknown: false };
}

/** TSD should have billed the extra for this class but didn't: its total is missing the fee. */
function feeMissing(fee: UnderageFee, classCode: string, pricing: TsdPricing | undefined): boolean {
  if (fee.unknown) return true;
  const x = fee.extra;
  if (!x || !pricing) return false;
  return appliesToClass(x, classCode) && !pricing.extras.some((e) => e.code.toUpperCase() === x.code.toUpperCase());
}

export async function searchResults(q: SearchQuery, lang: Locale, context?: RequestContext): Promise<ResultsOutcome> {
  const tsd = getTsd();
  const includeSample = tsd.mode === "mock";
  let locations: Location[];
  try {
    locations = await tsd.locations();
  } catch (err) {
    logTsdFailure("results", err);
    return { ok: false, error: "unavailable" };
  }
  const location = locations.find((l) => l.id === q.location && l.status === "active");
  if (!location) return { ok: false, error: "unknown-location" };
  if (q.returnLocation && !locations.some((l) => l.id === q.returnLocation && l.status === "active")) {
    return { ok: false, error: "unknown-location", location };
  }

  try {
    const fee = await underageFee(q, location, includeSample);
    const query = {
      locationId: q.location,
      returnLocationId: q.returnLocation,
      pickup: pickupOf(q),
      dropoff: dropoffOf(q),
      discountCode: q.discountCode,
      companyNumber: q.companyNumber,
    };
    const search = async () => {
      if (!fee.extra) return tsd.client.searchRates(query, context);
      try {
        return await tsd.client.searchRates({ ...query, extraCodes: [fee.extra.code] }, context);
      } catch (err) {
        // TSD refused the underage code (inactive, not for some classes...): search without it
        // rather than fail every young-driver search here, and don't claim the fee is in.
        if (!(err instanceof TsdError) || !CODE_REJECTIONS.has(err.kind)) throw err;
        logTsdFailure("results.underage", err);
        fee.extra = undefined;
        fee.unknown = true;
        return tsd.client.searchRates(query, context);
      }
    };
    const [rates, classes] = await Promise.all([
      search(),
      // Class details (MPG) are a nice-to-have: results still render without them.
      tsd.classes(q.location).catch(() => []),
    ]);
    const counterCharges = chargesFor(location, q, lang, includeSample);
    const byCode = new Map(classes.map((c) => [c.code, c]));
    const offers: OfferView[] = rates.offers.map((o) => {
      const cls = byCode.get(o.classCode);
      const info = classInfo(o.classCode);
      return {
        offerId: `${o.rateId}|${o.classCode}`,
        rateId: o.rateId,
        classCode: o.classCode,
        group: info.group,
        sizeRank: sizeRank(o.classCode),
        model: modelName(o.model) ?? modelName(cls?.similar),
        special: info.category === "X",
        passengers: o.passengers ?? cls?.passengers,
        luggage: o.luggage ?? cls?.luggage,
        mpg: cls?.mpgCity || cls?.mpgHighway ? { city: cls?.mpgCity, highway: cls?.mpgHighway } : undefined,
        minAge: o.minAge,
        freeMiles: o.freeMiles,
        debitAllowed: debitAllowed(o.classCode),
        photo: classPhoto(o.classCode, location.address.country),
        estimate: o.pricing
          ? incompleteIf(feeMissing(fee, o.classCode, o.pricing), buildEstimate({ pricing: o.pricing, currency: o.currency, counterCharges }))
          : undefined,
      };
    });
    return {
      ok: true,
      location,
      region: regionOf(location.address),
      pickupType: pickupKind(location),
      currency: rates.offers[0]?.currency ?? location.currency,
      offers,
      rules: driverRules(
        location,
        q,
        includeSample,
        q.age === "21-24" && !locationContent(location.id, { includeSample })?.youngDriverFeePerDay && !fee.extra && !fee.unknown,
      ),
      chargesKnown: counterCharges !== undefined,
      sample: includeSample,
    };
  } catch (err) {
    const cls = logTsdFailure("results", err);
    if (err instanceof TsdError && cls === "customer") return { ok: false, error: err.kind, location };
    // TSD answered, with a reason we don't recognise: it's up, so the honest answer to the
    // customer is that nothing is available for this search (Advantage, 2026-09-30: "it says the
    // system is down"). Only no answer, or our own account being refused, is "unavailable".
    if (err instanceof TsdError && err.kind === "unknown") return { ok: false, error: "no_rates", location };
    return { ok: false, error: "unavailable", location };
  }
}
