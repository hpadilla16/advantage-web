import type {
  AirportPosition,
  ExtraCategory,
  ExtraLine,
  HoursSeason,
  Location,
  OptionalService,
  Policy,
  SafeReservation,
  TaxLine,
  TsdPricing,
  VehicleClass,
  VehicleOffer,
  Weekday,
} from "@/lib/domain/types";
import { toIso2 } from "@/lib/geo";
import { advantageName, identityOf, isKnownLocation, slugOf } from "@/lib/locations/identity";
import { placeName } from "@/lib/text";
import { fromTsdDateTime, parseHours } from "./dates";
import { asArray, asRecord, bool, cents, int, num, str } from "./xml";

type Node = Record<string, unknown>;

const AIRPORT: Record<string, AirportPosition> = {
  "0": "none",
  "1": "in",
  "2": "on",
  "3": "off",
  "4": "north",
  "5": "south",
  "6": "east",
  "7": "west",
  "8": "city",
};

const DAYS: [Weekday, string][] = [
  ["mon", "OpenCloseMon"],
  ["tue", "OpenCloseTue"],
  ["wed", "OpenCloseWed"],
  ["thu", "OpenCloseThu"],
  ["fri", "OpenCloseFri"],
  ["sat", "OpenCloseSat"],
  ["sun", "OpenCloseSun"],
];

function hoursSeason(n: Node): HoursSeason {
  const days = {} as HoursSeason["days"];
  for (const [day, tag] of DAYS) {
    // A day can appear twice (split shifts); the parser then gives an array.
    const raw = n[tag];
    const parts = (Array.isArray(raw) ? raw : [raw]).map(str).filter((s): s is string => !!s);
    days[day] = parts.flatMap(parseHours);
  }
  return { from: str(n.FromDate) ?? "0101", to: str(n.ToDate) ?? "1231", days };
}

function locationStatus(v: string | undefined): Location["status"] {
  const s = (v ?? "").toLowerCase();
  if (s === "0" || s === "inactive") return "inactive";
  if (s.startsWith("no")) return "no-book";
  return "active";
}

/**
 * Where the counter is, for the pickup line: the identity table corrects TSD where it's wrong, and
 * an airport in the table (it has an IATA code) is never shown as a city office. A location TSD
 * adds later keeps TSD's flag: its ID looking like an IATA code doesn't make it an airport.
 */
export function pickupPosition(id: string, tsd: AirportPosition, city?: string): AirportPosition {
  const identity = identityOf(id, city);
  if (identity.pickup === "terminal") return "in";
  if (identity.pickup === "city") return "city";
  if (identity.pickup === "shuttle") return "off";
  if (isKnownLocation(id) && identity.code && (tsd === "city" || tsd === "none")) return "off";
  return tsd;
}

export function mapLocation(n: Node): Location {
  const type = (str(n.RentalLocationType) ?? "").toLowerCase();
  const lat = num(n.Latitude);
  const lng = num(n.Longitude);
  const mandatory = asRecord(n.MandatoryFields);
  const advance: Record<string, number> = {};
  for (const c of asArray(n.AdvancedBooking)) {
    const code = str(c.ClassCode);
    const hours = int(c.Hours ?? c.ADVBookingHours);
    if (code && hours !== undefined) advance[code] = hours;
  }
  const shuttleMinutes = int(n.ShuttleTime);
  const shuttleDistance = num(n.ShuttleDistance);
  const id = str(n.RentalLocationID) ?? "";
  // Keep the location's code and its state/province code ("HOUSTON TX" -> "Houston TX").
  const keep = [id, str(n.AddressState)?.toUpperCase()].filter((k): k is string => !!k);
  const city = placeName(str(n.AddressCity), keep) || undefined;
  // TSD's name is often the affiliate's company: the site shows the Advantage name instead.
  const identity = identityOf(id, city);
  return {
    id,
    name: advantageName(identity, "en"),
    names: { en: advantageName(identity, "en"), es: advantageName(identity, "es") },
    code: identity.code,
    slug: slugOf(id, city),
    type: type === "1" || type.startsWith("affil") ? "affiliate" : "corporate",
    status: locationStatus(str(n.RentalLocationStatus)),
    address: {
      line1: str(n.AddressLine1),
      line2: str(n.AddressLine2),
      city,
      state: identity.state ?? str(n.AddressState)?.toUpperCase(),
      stateName: str(n.AddressStateName),
      postalCode: str(n.AddressZipCode),
      country: identity.country ?? toIso2(str(n.AddressCountry)),
      // A corrected country is named from its code (lib/text countryLabel), not TSD's name.
      countryName: identity.country ? undefined : str(n.AddressCountryName),
    },
    geo: lat !== undefined && lng !== undefined ? { lat, lng } : undefined,
    // Every location sends customers to Advantage's 1-800 line, never the affiliate's own number
    // (Advantage, 2026-09-30): the site falls back to 1-800-777-5500 wherever a phone shows.
    phone: undefined,
    altPhone: str(n.AltPhoneNumber),
    // RentalLocationEmail is not read: for many locations it is a person's own address, and
    // Advantage asked that none be shown (2026-09-29). Nothing that isn't read can leak.
    currency: str(n.RentalLocationCurrency) ?? "USD",
    utcOffsetMinutes: num(n.TimeZoneDiff),
    airport: pickupPosition(id, AIRPORT[str(n.AirportIndicator) ?? "0"] ?? "none", city),
    shuttle:
      shuttleMinutes || shuttleDistance ? { minutes: shuttleMinutes || undefined, distance: shuttleDistance || undefined } : undefined,
    pickup24h: bool(n.Pickup24Hour) ?? false,
    dropoff24h: bool(n.Drop24Hour) ?? false,
    mileageUnit: (str(n.MileageUnit) ?? "").toUpperCase().startsWith("K") || str(n.MileageUnit) === "1" ? "km" : "mi",
    // Up to four <ConfirmMessage> lines, often empty.
    confirmMessage:
      (Array.isArray(n.ConfirmMessage) ? n.ConfirmMessage : [n.ConfirmMessage])
        .map(str)
        .filter(Boolean)
        .join(" ") || undefined,
    hours: asArray(n.BusinessHours).map(hoursSeason),
    // A field is required when its element holds a truthy flag, e.g. <EmailAddress>Y</EmailAddress>.
    requiredFields: Object.entries(mandatory)
      .filter(([, v]) => bool(v) === true)
      .map(([k]) => k),
    advanceBookingHours: advance,
  };
}

export function mapPricing(n: unknown): TsdPricing | undefined {
  const p = asRecord(n);
  const total = cents(p.TotalCharges);
  if (total === undefined) return undefined;
  const taxes: TaxLine[] = [];
  const taxNode = asRecord(p.Taxes);
  for (let i = 1; i <= 15; i++) {
    const amount = cents(taxNode[`Tax${i}Charge`]);
    if (amount === undefined) continue;
    const type = str(taxNode[`Tax${i}Type`])?.toLowerCase();
    taxes.push({
      description: str(taxNode[`Tax${i}Desc`]) ?? `Tax ${i}`,
      type: type === "percent" || type === "daily" ? type : undefined,
      rate: num(taxNode[`Tax${i}Rate`]),
      taxable: cents(taxNode[`Tax${i}Amount`]),
      amount,
    });
  }
  // Extras appear directly under <TotalPricing> or inside a <DailyExtras> wrapper.
  const extras = [...asArray(p.DailyExtra), ...asArray(asRecord(p.DailyExtras).DailyExtra)].map(mapExtraLine);
  return {
    rentalDays: int(p.RentalDays) ?? 0,
    rateCharge: cents(p.RateCharge) ?? 0,
    ratePlusLate: cents(p.RatePlusLate) ?? cents(p.RateCharge) ?? 0,
    mileageCharge: cents(p.MileageCharge) ?? 0,
    lateCharge: cents(p.LateCharge) ?? 0,
    rateDiscount: cents(p.RateDiscount) ?? 0,
    surcharge: cents(p.Surcharge) ?? 0,
    totalTaxes: cents(p.TotalTaxes) ?? taxes.reduce((s, t) => s + t.amount, 0),
    totalExtras: cents(p.TotalExtras) ?? extras.reduce((s, e) => s + e.amount, 0),
    totalCharges: total,
    taxes,
    extras,
  };
}

function mapExtraLine(n: Node): ExtraLine {
  const type = str(n.ExtraType)?.toLowerCase();
  return {
    code: str(n.ExtraCode) ?? "",
    description: str(n.ExtraDesc) ?? str(n.ExtraCode) ?? "",
    amount: cents(n.ExtraAmount) ?? 0,
    autoApplied: bool(n.ExtraAutoApply) ?? false,
    type: type?.startsWith("per") ? "per-day" : type?.includes("1") || type?.includes("one") ? "one-time" : undefined,
  };
}

/** Known statuses map explicitly; anything else fails closed as "other". */
function reservationStatus(v: string | undefined): SafeReservation["status"] {
  const s = (v ?? "").trim().toUpperCase();
  if (s === "ACTIVE") return "active";
  if (s.startsWith("CANCEL")) return "cancelled";
  return "other";
}

function images(n: Node): string[] {
  return [str(n.ClassImageURL), str(n.ClassImageURL2)].filter(
    (s, i, all): s is string => !!s && all.indexOf(s) === i,
  );
}

export function mapRateProduct(n: Node): VehicleOffer {
  const prepaid = asRecord(n.Prepaid);
  const hasPrepaid = Object.keys(prepaid).length > 0;
  return {
    rateId: str(n.RateID) ?? "",
    locationId: str(n.RentalLocationID) ?? "",
    returnLocationId: str(n.ReturnLocationID),
    classCode: str(n.ClassCode) ?? "",
    className: str(n.ClassDesc),
    model: str(n.ModelDesc),
    rateCode: str(n.RateCode),
    ratePlan: str(n.RatePlan),
    currency: str(n.CurrencyCode) ?? "USD",
    rateAmount: cents(n.RateAmount),
    wasRateAmount: cents(n.StrickenRateAmount),
    minAge: int(n.MinimumAge),
    maxAge: int(n.MaximumAge) || undefined,
    passengers: int(n.Passengers),
    luggage: int(n.Luggage),
    images: images(n),
    cardRequired: bool(n.CardRequired) ?? false,
    freeMiles: int(n.FreeMiles),
    perMile: cents(n.PerMileAmount),
    pricing: mapPricing(n.TotalPricing),
    prepaid: hasPrepaid
      ? { discount: num(prepaid.PrepaidBaseDiscount) ?? 0, pricing: mapPricing(prepaid.TotalPricing) }
      : undefined,
  };
}

export function mapVehicleClass(n: Node): VehicleClass {
  return {
    code: str(n.ClassCode) ?? "",
    description: str(n.ClassDescription),
    similar: str(n.SimilarText),
    passengers: int(n.PassengerCount),
    luggage: int(n.LuggageCount),
    mpgCity: int(n.MPGCity) || undefined,
    mpgHighway: int(n.MPGHighway) || undefined,
    images: images(n),
    notes: str(n.ClassNotes),
    cardRequired: bool(n.CardRequired) ?? false,
    advanceBookingHours: int(n.ADVBookingHours),
    showOnWebsite: bool(n.WebsiteDisplay) ?? true,
  };
}

function extraCategory(chargeType: string | undefined): ExtraCategory {
  const t = (chargeType ?? "").toUpperCase();
  if (t.includes("DAMAGE") || t.includes("CDW") || t.includes("LDW")) return "damage-waiver";
  if (t.includes("SLI") || t.includes("LIABIL") || t.includes("RLP")) return "liability";
  if (t.includes("PAI") || t.includes("PEC")) return "personal-accident";
  if (t.includes("ADDL") || t.includes("ADDITIONAL")) return "additional-driver";
  if (t.includes("UNDERAGE")) return "underage";
  return "other";
}

/** Live TSD often types the underage fee as a plain extra (code UAGE, "Underage", "Under Age Driver"). */
// Kept strict: a false match would hide a real extra and charge it to young drivers
// (no bare "YOUTH": "Youth seat" is a booster seat).
const UNDERAGE =
  /\bUNDER\s*-?\s*AGE|\bUNDER\s*25\b|\bYOUNG(ER)?\s+(DRIVER|RENTER)|\bYOUTHFUL\s+(DRIVER|RENTER)|\bCONDUCTOR(ES)?\s+(JOVEN|MENOR)|\bMENOR(ES)?\s+DE\s+25\b|^U-?AGE$|^U25$/i;

export function mapOptionalService(n: Node): OptionalService {
  const calc = (str(n.ExtraCalcType) ?? "").toUpperCase();
  const code = str(n.ExtraCode) ?? "";
  const description = str(n.ExtraDesc) ?? "";
  const typed = extraCategory(str(n.ExtraChargeType));
  return {
    code,
    description,
    amount: cents(n.ExtraAmount) ?? 0,
    calc:
      calc === "DAILY"
        ? "daily"
        : calc === "ONE TIME"
          ? "one-time"
          : calc === "PERCENT"
            ? "percent"
            : calc === "RATE TIER"
              ? "rate-tier"
              : "other",
    category: typed === "other" && (UNDERAGE.test(description) || UNDERAGE.test(code)) ? "underage" : typed,
    classes: (str(n.Classes) ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    notes: str(n.ExtraNotes),
  };
}

export function mapPolicy(n: Node): Policy | undefined {
  const text = str(n.PolicyText);
  if (!text) return undefined;
  return {
    language: (str(n.PolicyLanguage) ?? "ENGLISH").toUpperCase(),
    type: str(n.Description) ?? "",
    text,
    from: str(n.StartDate),
    to: str(n.EndDate),
  };
}

/**
 * RSPREZ → SafeReservation. Built as an allow-list: only the fields named here are read,
 * so CardNumber, CardExp, RenterDOB, license, insurance, address, phone and PaymentDetail
 * data never leave this function. The renter's last name (the lookup's check) and email (where
 * the cancellation email goes) are returned beside it, for server code only: never in a view.
 */
export function mapReservation(confirmation: string, p: Node): { reservation: SafeReservation; renterLast?: string; renterEmail?: string } {
  const vendor = asRecord(p.RentalVendorDetails);
  const pickup = str(p.PickupDateTime);
  const dropoff = str(p.ReturnDateTime);
  const last = str(p.RenterLast);
  // Live TSD marks bookings made through its web connection (this site, advantage.com) with IATA
  // "WebLink" (2026-09-26): that's our own channel, not another site. An agency's IATA number or a
  // tour-operator flag is.
  const channel = [str(p.IATA), str(p.TourOperator)].filter((v) => v && !["NO", "WEBLINK"].includes(v.toUpperCase()));
  const reservation: SafeReservation = {
    confirmation,
    status: reservationStatus(str(p.ReservationStatus)),
    noShow: bool(p.NoShow) ?? false,
    paymentOnFile:
      !!(str(p.CardNumber) || str(p.CardType)) ||
      Object.keys(asRecord(p.PaymentDetail)).length > 0 ||
      Object.keys(asRecord(p.Prepaid)).length > 0 ||
      (num(p.PrepaidAmount) ?? 0) > 0,
    pickup: pickup ? fromTsdDateTime(pickup) : undefined,
    dropoff: dropoff ? fromTsdDateTime(dropoff) : undefined,
    locationId: str(p.RentalLocationID),
    returnLocationId: str(p.ReturnLocationID),
    operator: {
      phone: undefined, // the 1-800 line, as for locations (see mapLocation)
      city: placeName(str(vendor.AddressCity), [str(vendor.AddressState)?.toUpperCase() ?? ""]) || undefined,
      country: toIso2(str(vendor.AddressCountry)),
    },
    classCode: str(p.ClassCode),
    className: str(p.ClassDesc),
    model: str(p.ModelDesc),
    images: images(p),
    renter: { firstName: str(p.RenterFirst), lastInitial: last ? last[0].toUpperCase() : undefined },
    flight: str(p.Flight) || str(p.Airline) ? { airline: str(p.Airline), number: str(p.Flight) } : undefined,
    extras: asArray(asRecord(p.DailyExtras).DailyExtra).concat(asArray(p.DailyExtra)).map(mapExtraLine),
    currency: str(p.CurrencyCode) ?? str(vendor.CurrencyCode),
    pricing: mapPricing(p.TotalPricing),
    bookedThroughThirdParty: channel.length > 0,
  };
  return { reservation, renterLast: last, renterEmail: str(p.EmailAddress) };
}
