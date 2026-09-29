import type { Interval, LocalDateTime } from "./time";

/** All money is integer cents in the location's currency. */
export type Cents = number;

export type Weekday = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

export interface HoursSeason {
  /** MMDD, inclusive */
  from: string;
  /** MMDD, inclusive */
  to: string;
  days: Record<Weekday, Interval[]>;
}

export type AirportPosition = "in" | "on" | "off" | "north" | "south" | "east" | "west" | "city" | "none";

export interface Location {
  /** TSD's ID: internal (URLs, TSD calls), never shown. */
  id: string;
  /** The Advantage name in English ("Advantage Miami"); see names for Spanish. */
  name: string;
  /** "Advantage Miami" / "Advantage Ciudad de México" (lib/locations/identity). */
  names: { en: string; es: string };
  /** The IATA code shown for an airport location; none for a city or resort office. */
  code?: string;
  /** URL segment: "mia", "east-end" (lib/locations/identity slugOf). */
  slug: string;
  type: "corporate" | "affiliate";
  status: "active" | "inactive" | "no-book";
  address: {
    line1?: string;
    line2?: string;
    city?: string;
    state?: string;
    stateName?: string;
    postalCode?: string;
    country?: string;
    countryName?: string;
  };
  geo?: { lat: number; lng: number };
  /** TSD's TimeZoneDiff (minutes from GMT, no daylight saving): fallback for the time zone. */
  utcOffsetMinutes?: number;
  phone?: string;
  altPhone?: string;
  currency: string;
  airport: AirportPosition;
  shuttle?: { minutes?: number; distance?: number };
  pickup24h: boolean;
  dropoff24h: boolean;
  mileageUnit: "mi" | "km";
  confirmMessage?: string;
  hours: HoursSeason[];
  /** Driver fields this location requires on a booking (from REQLOC MandatoryFields). */
  requiredFields: string[];
  /** Minimum hours between booking and pickup, per class code. */
  advanceBookingHours: Record<string, number>;
}

export interface TaxLine {
  description: string;
  type?: "percent" | "daily";
  rate?: number;
  taxable?: Cents;
  amount: Cents;
}

export interface ExtraLine {
  code: string;
  description: string;
  amount: Cents;
  autoApplied: boolean;
  type?: "per-day" | "one-time";
}

/** TSD's estimated bill (<TotalPricing>). */
export interface TsdPricing {
  rentalDays: number;
  rateCharge: Cents;
  ratePlusLate: Cents;
  mileageCharge: Cents;
  lateCharge: Cents;
  rateDiscount: Cents;
  surcharge: Cents;
  totalTaxes: Cents;
  totalExtras: Cents;
  totalCharges: Cents;
  taxes: TaxLine[];
  extras: ExtraLine[];
}

export interface VehicleOffer {
  rateId: string;
  locationId: string;
  returnLocationId?: string;
  classCode: string;
  className?: string;
  /** "Nissan Versa" — the model the class is sold as. */
  model?: string;
  rateCode?: string;
  ratePlan?: string;
  currency: string;
  rateAmount?: Cents;
  /** Rate before a corporate/discount adjustment. */
  wasRateAmount?: Cents;
  minAge?: number;
  maxAge?: number;
  passengers?: number;
  luggage?: number;
  /** Relative or absolute image URLs as TSD sends them. */
  images: string[];
  cardRequired: boolean;
  freeMiles?: number;
  perMile?: Cents;
  pricing?: TsdPricing;
  prepaid?: { discount: number; pricing?: TsdPricing };
}

export interface VehicleClass {
  code: string;
  description?: string;
  similar?: string;
  passengers?: number;
  luggage?: number;
  mpgCity?: number;
  mpgHighway?: number;
  images: string[];
  notes?: string;
  cardRequired: boolean;
  advanceBookingHours?: number;
  showOnWebsite: boolean;
}

export type ExtraCategory =
  | "damage-waiver"
  | "liability"
  | "personal-accident"
  | "additional-driver"
  | "underage"
  | "other";

export interface OptionalService {
  code: string;
  description: string;
  amount: Cents;
  calc: "daily" | "one-time" | "percent" | "rate-tier" | "other";
  category: ExtraCategory;
  /** Class codes it applies to; empty = all classes. */
  classes: string[];
  notes?: string;
}

export interface Policy {
  language: string;
  type: string;
  text: string;
  from?: string;
  to?: string;
}

export interface RateQuery {
  locationId: string;
  returnLocationId?: string;
  pickup: LocalDateTime;
  dropoff: LocalDateTime;
  classCodes?: string[];
  discountCode?: string;
  companyNumber?: string;
  extraCodes?: string[];
}

/** A reservation as we are willing to show it: built field by field from RSPREZ, so card,
 * date of birth, license, insurance and address data can never pass through. */
export interface SafeReservation {
  confirmation: string;
  /** "other": a status we don't recognize (e.g. opened into an agreement). Treated as not changeable online. */
  status: "active" | "cancelled" | "other";
  noShow: boolean;
  /**
   * A card, card authorisation or prepayment is on the booking (call-centre, counter or prepaid
   * bookings). Only the fact, never the data. Online cancel doesn't handle those.
   */
  paymentOnFile: boolean;
  pickup?: LocalDateTime;
  dropoff?: LocalDateTime;
  locationId?: string;
  returnLocationId?: string;
  operator: { phone?: string; city?: string; country?: string };
  classCode?: string;
  className?: string;
  model?: string;
  images: string[];
  renter: { firstName?: string; lastInitial?: string };
  flight?: { airline?: string; number?: string };
  extras: ExtraLine[];
  currency?: string;
  pricing?: TsdPricing;
  bookedThroughThirdParty: boolean;
}
