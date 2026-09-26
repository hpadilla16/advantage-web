import { XMLParser } from "fast-xml-parser";
import { fromTsdDateTime, toTsdDateTime } from "../dates";
import type { TsdTransport } from "../transport";
import { toXml, type XmlNode } from "../xml";
import {
  MOCK_CARDS,
  MOCK_CHAIN_CODE,
  MOCK_CLASSES,
  MOCK_EXTRAS,
  MOCK_COMPANIES,
  MOCK_LOCATIONS,
  MOCK_MASTER,
  MOCK_POLICIES,
  MOCK_TAXES,
  type MockLocation,
} from "./data";

/**
 * An in-memory stand-in for REZ Central that speaks the same XML. It enforces the parts of
 * the contract our code depends on: per-location accounts, business hours, one-way rules,
 * TotalPricing arithmetic, and RSPERR rejections.
 */

const requestParser = new XMLParser({
  ignoreAttributes: true,
  parseTagValue: false,
  trimValues: true,
  transformTagName: (n) => (n.toLowerCase() === "payload" ? "Payload" : n),
  isArray: (name) => name === "ExtraCode",
});

type Payload = Record<string, unknown>;
const s = (v: unknown) => (v === undefined || v === null ? "" : String(v));
const money = (c: number) => (c / 100).toFixed(2);

interface StoredReservation {
  confirmation: string;
  locationId: string;
  returnLocationId: string;
  pickup: string;
  dropoff: string;
  classCode: string;
  first: string;
  last: string;
  email: string;
  phone: string;
  airline: string;
  flight: string;
  extras: string[];
  status: "ACTIVE" | "CANCELLED" | "OPEN";
  openedIntoAgreement?: boolean;
  /** A card on file (call-centre or counter booking). Website bookings carry none. */
  card?: boolean;
}

const MAX_STORED = 500;

export const MOCK_PREFIXES: Record<string, string> = Object.fromEntries(MOCK_LOCATIONS.map((l) => [l.prefix, l.id]));

function envelope(messageId: string, description: string, payload: XmlNode = {}, messageExtra: XmlNode = {}): string {
  return (
    '<TRNXML Version="1.0.0">' +
    toXml({ Message: { MessageID: messageId, MessageDescription: description, ...messageExtra } }) +
    `<Payload>${toXml(payload)}</Payload></TRNXML>`
  );
}

const reject = (reason: string) => envelope("RSPERR", reason);

function minutes(time: string) {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

function withinHours(loc: MockLocation, dt: string) {
  const v = fromTsdDateTime(dt);
  if (!v || !loc.hours) return false;
  const [o, c] = loc.hours.split("-");
  const t = minutes(v.time);
  return t >= Number(o.slice(0, 2)) * 60 + Number(o.slice(2)) && t <= Number(c.slice(0, 2)) * 60 + Number(c.slice(2));
}

function rentalDays(pickup: string, dropoff: string): number | undefined {
  const a = fromTsdDateTime(pickup);
  const b = fromTsdDateTime(dropoff);
  if (!a || !b) return undefined;
  const ms = Date.parse(`${b.date}T${b.time}:00Z`) - Date.parse(`${a.date}T${a.time}:00Z`);
  if (ms <= 0) return undefined;
  // A grace hour before an extra day is charged.
  return Math.max(1, Math.ceil((ms - 59 * 60 * 1000) / 86_400_000));
}

function rateId(loc: MockLocation, classCode: string, oneWay: boolean) {
  const id = 100_000 + MOCK_LOCATIONS.indexOf(loc) * 100 + MOCK_CLASSES.findIndex((c) => c.code === classCode);
  return oneWay ? -id : id;
}

function pricing(loc: MockLocation, dailyCents: number, days: number, requested: string[]): XmlNode {
  const rateCharge = dailyCents * days;
  const extras = MOCK_EXTRAS[loc.region].filter((e) => e.auto || requested.includes(e.code));
  const extraRows = extras.map((e) => ({ code: e.code, desc: e.desc, amount: e.oneTime ? e.amount : e.amount * days, auto: e.auto }));
  const totalExtras = extraRows.reduce((t, e) => t + e.amount, 0);
  let subtotal = rateCharge + totalExtras;
  const taxes: XmlNode = {};
  let totalTaxes = 0;
  MOCK_TAXES[loc.region].forEach((t, i) => {
    const base = t.base === "rate" ? rateCharge : subtotal;
    const charge = Math.round(base * t.rate);
    Object.assign(taxes, {
      [`Tax${i + 1}Amount`]: money(base),
      [`Tax${i + 1}Rate`]: String(t.rate),
      [`Tax${i + 1}Desc`]: t.desc,
      [`Tax${i + 1}Charge`]: money(charge),
      [`Tax${i + 1}Type`]: "PERCENT",
    });
    totalTaxes += charge;
    subtotal += charge;
  });
  return {
    RentalDays: days,
    RateCharge: money(rateCharge),
    RatePlusLate: money(rateCharge),
    TotalCharges: money(rateCharge + totalExtras + totalTaxes),
    TotalTaxes: money(totalTaxes),
    TotalExtras: money(totalExtras),
    TotalFreeMiles: 0,
    PerMileAmount: "0.00",
    LateCharge: "0.00",
    Surcharge: "0.0000",
    Taxes: taxes,
    DailyExtra: extraRows.map((e) => ({
      ExtraCode: e.code,
      ExtraDesc: e.desc,
      ExtraAmount: money(e.amount),
      ExtraAutoApply: e.auto ? "TRUE" : "FALSE",
    })),
  };
}

export interface MockTsd extends TsdTransport {
  /** Requests received, for tests. */
  readonly requests: { messageId: string; customerNumber: string; payload: Payload }[];
}

/**
 * The demo bookings' dates, relative to today: pick-up in three weeks at 10:00, return three days
 * later. Fixed dates would pass, and tests and the preview demo would break by themselves.
 */
export function mockSeedTrip(now = new Date()) {
  const day = (offset: number) => new Date(now.getTime() + offset * 86_400_000).toISOString().slice(0, 10);
  return { pickup: { date: day(21), time: "10:00" }, dropoff: { date: day(24), time: "10:00" } };
}

export function createMockTsd(opts: { record?: boolean } = {}): MockTsd {
  const reservations = new Map<string, StoredReservation>();
  const seq: Record<string, number> = {};
  const requests: MockTsd["requests"] = [];

  // Demo bookings for the manage-booking screens: active, already picked up, unknown status.
  const seeds: { confirmation: string; openedIntoAgreement: boolean; status?: StoredReservation["status"]; locationId?: string; card?: boolean }[] = [
    { confirmation: "WMC0000001", openedIntoAgreement: false },
    { confirmation: "WMC0000002", openedIntoAgreement: true },
    { confirmation: "WMC0000003", openedIntoAgreement: false, status: "OPEN" },
    // Made by phone with a card held: can't be cancelled online.
    { confirmation: "WMC0000004", openedIntoAgreement: false, card: true },
    // Booked before Tampa closed: must stay reachable.
    { confirmation: "WTP0000001", openedIntoAgreement: false, locationId: "TPA" },
  ];
  const trip = mockSeedTrip();
  for (const r of seeds) {
    reservations.set(r.confirmation, {
      confirmation: r.confirmation,
      locationId: r.locationId ?? "MCO",
      returnLocationId: r.locationId ?? "MCO",
      pickup: toTsdDateTime(trip.pickup),
      dropoff: toTsdDateTime(trip.dropoff),
      classCode: "CFAR",
      first: "Ana",
      last: "Rivera",
      email: "ana.rivera@example.com",
      phone: "407-555-0100",
      airline: "AA",
      flight: "1234",
      extras: [],
      status: r.status ?? "ACTIVE",
      openedIntoAgreement: r.openedIntoAgreement,
      card: r.card,
    });
  }

  function customerOk(customerNumber: string, passcode: string, loc?: MockLocation) {
    if (customerNumber === MOCK_MASTER.customerNumber && passcode === MOCK_MASTER.passcode) return true;
    return !!loc && loc.customerNumber === customerNumber && loc.passcode === passcode;
  }

  function handle(messageId: string, customer: { number: string; pass: string }, p: Payload): string {
    const locId = s(p.RentalLocationID).toUpperCase();
    const loc = MOCK_LOCATIONS.find((l) => l.id === locId);
    const owning = (conf: string) => MOCK_LOCATIONS.find((l) => conf.startsWith(l.prefix));

    // Chain-wide calls use the master account; everything else the location's own account.
    // An existing reservation is only reachable through the account that created it.
    const existingConf = s(p.ConfirmNum);
    const authLoc = existingConf ? (owning(existingConf) ?? loc) : loc;
    if (!customerOk(customer.number, customer.pass, authLoc)) return reject("INVALID CUSTOMER NUMBER OR PASSCODE");

    switch (messageId) {
      case "REQLOC": {
        const list = locId ? MOCK_LOCATIONS.filter((l) => l.id === locId) : MOCK_LOCATIONS;
        const chain = s(p.ChainCode) === MOCK_CHAIN_CODE;
        return envelope("RSPLOC", "Respond With Locations", {
          RentalLocation: list.map((l) => ({
            RentalLocationTSD: chain ? l.customerNumber : undefined,
            RentalLocationPasscode: chain ? l.passcode : undefined,
            RentalLocationID: l.id,
            RentalLocationType: l.type === 1 ? "Affiliate" : "Corporate",
            RentalLocationName: l.name,
            RentalLocationStatus: "Active",
            Latitude: l.lat,
            Longitude: l.lng,
            AddressCity: l.city,
            AddressState: l.state,
            AddressStateName: l.stateName,
            AddressZipCode: l.zip,
            AddressCountry: l.country,
            AddressCountryName: l.countryName,
            PhoneNumber: l.phone,
            RentalLocationEmail: l.email,
            RentalLocationCurrency: l.currency,
            Drop24Hour: "NO",
            Pickup24Hour: "NO",
            MileageUnit: "MI",
            AirportIndicator: l.airport,
            ShuttleDistance: l.shuttleDistance,
            ShuttleTime: l.shuttleMinutes,
            MandatoryFields: chain ? undefined : { LastName: "Y", FirstName: "Y", EmailAddress: "Y", HomePhone: "N", FlightInfo: "N" },
            BusinessHours:
              s(p.BusinessHours) === "1" && l.hours
                ? {
                    FromDate: "0101",
                    ToDate: "1231",
                    OpenCloseMon: l.hours,
                    OpenCloseTue: l.hours,
                    OpenCloseWed: l.hours,
                    OpenCloseThu: l.hours,
                    OpenCloseFri: l.hours,
                    OpenCloseSat: l.hours,
                    OpenCloseSun: l.hours,
                  }
                : undefined,
          })),
        });
      }

      case "REQRAT":
      case "REQBIL": {
        if (!loc) return reject("CAR COMPANY NOT AT LOCATION");
        const ret = MOCK_LOCATIONS.find((l) => l.id === (s(p.ReturnLocationID).toUpperCase() || loc.id));
        if (!ret) return reject("CAR COMPANY NOT AT LOCATION");
        if (ret.region !== loc.region) return reject("ONE WAY NOT ALLOWED");
        const days = rentalDays(s(p.PickupDateTime), s(p.ReturnDateTime));
        if (!days) return reject("INVALID DATES OR TIMES RECEIVED");
        const company = s(p.CompanyNumber).toUpperCase();
        if (company && !(MOCK_COMPANIES[loc.id] ?? []).includes(company)) return reject("Company Not Found");
        // Live TSD's wording (2026-09-25).
        if (!withinHours(loc, s(p.PickupDateTime))) return reject("ERROR: PICKUP DATE HOURS: CLOSED.");
        if (!withinHours(ret, s(p.ReturnDateTime))) return reject("ERROR: RETURN DATE HOURS: CLOSED.");
        const requested = (p.ExtraCode as string[] | undefined) ?? [];
        const oneWay = ret.id !== loc.id;

        if (messageId === "REQBIL") {
          const id = Math.abs(Number(s(p.RateID)));
          const cls = MOCK_CLASSES[id % 100];
          if (!cls || cls.daily[loc.id] === undefined || Math.floor((id - 100_000) / 100) !== MOCK_LOCATIONS.indexOf(loc)) {
            return reject("RATE CODE INVALID");
          }
          return envelope("RSPBIL", "Respond With Charges", {
            CurrencyCode: loc.currency,
            RatePlan: "DAILY",
            SimilarText: cls.model,
            ...pricing(loc, cls.daily[loc.id], days, requested),
          });
        }

        const filter = s(p.ClassCode).split("|").filter(Boolean);
        const offers = MOCK_CLASSES.filter((c) => c.daily[loc.id] !== undefined && (!filter.length || filter.includes(c.code)));
        if (!offers.length) return reject("NO RATES FOUND");
        return envelope(
          "RSPRAT",
          "Respond With Rates",
          {
            RateProduct: offers.map((c) => ({
              RateVendor: loc.customerNumber,
              RateID: rateId(loc, c.code, oneWay),
              RentalLocationID: loc.id,
              ReturnLocationID: oneWay ? ret.id : undefined,
              ClassCode: c.code,
              ClassDesc: c.desc,
              ModelDesc: c.model,
              RateCode: "WEB",
              RatePlan: "DAILY",
              CurrencyCode: loc.currency,
              RateAmount: money(c.daily[loc.id]),
              FreeMiles: 0,
              PerMileAmount: "0.00",
              CardRequired: "False",
              MinimumAge: 21,
              Passengers: c.passengers,
              Luggage: c.luggage,
              ClassImageURL: `carimages/${c.code}.jpg`,
              TotalPricing: s(p.TotalPricing) === "1" ? pricing(loc, c.daily[loc.id], days, requested) : undefined,
            })),
          },
          { PickupBusinessHours: loc.hours, ReturnBusinessHours: ret.hours },
        );
      }

      case "REQCLS":
        if (!loc) return reject("CAR COMPANY NOT AT LOCATION");
        return envelope("RSPCLS", "Respond With Vehicle Classes", {
          RentalLocationType: loc.type === 1 ? "AFFILIATE" : "CORPORATE",
          RentalLocationName: loc.name,
          VehicleClass: MOCK_CLASSES.filter((c) => c.daily[loc.id] !== undefined).map((c) => ({
            ClassCode: c.code,
            ClassDescription: c.desc.slice(0, 20),
            CardRequired: "False",
            SimilarText: c.model,
            ADVBookingHours: 2,
            PassengerCount: c.passengers,
            LuggageCount: c.luggage,
            ClassImageURL: `carimages/${c.code}.jpg`,
            MPGCity: c.mpgCity,
            MPGHighway: c.mpgHighway,
            VehiclesPage: "Y",
            WebsiteDisplay: "Y",
          })),
        });

      case "REQEXT":
        if (!loc) return reject("CAR COMPANY NOT AT LOCATION");
        return envelope("RSPEXT", "Respond With Daily Extras", {
          DailyExtra: MOCK_EXTRAS[loc.region]
            .filter((e) => !e.auto)
            .map((e) => ({
              Branch: loc.id,
              ExtraCode: e.code,
              ExtraDesc: e.desc,
              ExtraAmount: money(e.amount),
              ExtraCalcType: e.oneTime ? "ONE TIME" : "DAILY",
              ExtraChargeType: e.chargeType,
              ExtraOnRequest: "Y",
              Classes: "",
            })),
        });

      case "REQPOL":
        if (!loc) return reject("CAR COMPANY NOT AT LOCATION");
        return envelope("RSPPOL", "Respond With Policy Information", {
          RentalLocationID: loc.id,
          Policy: MOCK_POLICIES.map((x) => ({
            PolicyLanguage: x.lang,
            Description: x.type,
            StartDate: "0101",
            EndDate: "1231",
            PolicyText: x.text,
          })),
        });

      case "REQCRD":
        if (!loc) return reject("CAR COMPANY NOT AT LOCATION");
        return envelope("RSPCRD", "Respond With Branch Credit Cards", {
          CreditCard: MOCK_CARDS.map(([code, desc]) => ({ Branch: loc.id, CardCode: code, CardDesc: desc })),
        });

      case "ADDREZ": {
        if (!loc) return reject("CAR COMPANY NOT AT LOCATION");
        if (!s(p.RenterLast)) return reject("RENTER LAST NAME REQUIRED");
        const existing = s(p.ConfirmNum);
        if (existing && !reservations.has(existing)) return reject("RESERVATION NOT FOUND");
        const days = rentalDays(s(p.PickupDateTime), s(p.ReturnDateTime));
        if (!days) return reject("INVALID DATES OR TIMES RECEIVED");
        if (!withinHours(loc, s(p.PickupDateTime))) return reject("CLOSED ON PICKUP DATE OR TIME");
        // Same driver, same trip: TSD refuses a second new booking.
        const same = (r: StoredReservation) =>
          r.status !== "CANCELLED" &&
          r.locationId === loc.id &&
          r.pickup === s(p.PickupDateTime) &&
          r.last.toUpperCase() === s(p.RenterLast).toUpperCase() &&
          r.email.toUpperCase() === s(p.EmailAddress).toUpperCase();
        if (!existing && [...reservations.values()].some(same)) return reject("DUPLICATE BOOKING FOUND");
        // A deployed mock takes test bookings from anyone: keep only the most recent ones.
        if (!existing && reservations.size >= MAX_STORED) {
          const oldest = [...reservations.keys()].find((k) => !seeds.some((x) => x.confirmation === k));
          if (oldest) reservations.delete(oldest);
        }
        const confirmation =
          existing || `${loc.prefix}${String((seq[loc.id] = (seq[loc.id] ?? 100) + 1)).padStart(7, "0")}`;
        const prev = reservations.get(confirmation);
        reservations.set(confirmation, {
          confirmation,
          locationId: loc.id,
          returnLocationId: s(p.ReturnLocationID) || loc.id,
          pickup: s(p.PickupDateTime),
          dropoff: s(p.ReturnDateTime),
          classCode: s(p.ClassCode),
          first: s(p.RenterFirst) || prev?.first || "",
          last: s(p.RenterLast),
          email: s(p.EmailAddress) || prev?.email || "",
          phone: s(p.RenterCellPhone) || prev?.phone || "",
          airline: s(p.Airline) || prev?.airline || "",
          flight: s(p.Flight) || prev?.flight || "",
          // Extras are replaced wholesale, as the spec describes for a modify.
          extras: (p.ExtraCode as string[] | undefined) ?? [],
          status: "ACTIVE",
        });
        return envelope("RSPREZ", "Respond With Confirmation", { ConfirmNum: confirmation });
      }

      case "REQREZ": {
        const r = reservations.get(s(p.ConfirmNum).toUpperCase());
        if (!r) return reject("RESERVATION NOT FOUND");
        const l = MOCK_LOCATIONS.find((x) => x.id === r.locationId)!;
        const cls = MOCK_CLASSES.find((c) => c.code === r.classCode);
        const days = rentalDays(r.pickup, r.dropoff) ?? 1;
        return envelope("RSPREZ", `Confirmation# ${r.confirmation}`, {
          ReservationStatus: r.status,
          TourOperator: "NO",
          NoShow: "NO",
          TSDNumber: l.customerNumber,
          PickupDateTime: r.pickup,
          ReturnDateTime: r.dropoff,
          RentalLocationID: r.locationId,
          RentalVendorDetails: {
            VendorName: `Advantage Rent A Car ${l.city}`,
            AddressCity: l.city,
            AddressCountry: l.country,
            PhoneNumber: l.phone,
            VendorEmailAddress: l.email,
            CurrencyCode: l.currency,
          },
          ReturnLocationID: r.returnLocationId,
          RateID: rateId(l, r.classCode, false),
          // Sensitive fields REQREZ really returns; our mapper must drop them.
          ...(r.card ? { CardType: "VI", CardNumber: "4111111111111111", CardExp: "1228" } : {}),
          ClassCode: r.classCode,
          ClassDesc: cls?.desc,
          ModelDesc: cls?.model,
          ClassImageURL: `carimages/${r.classCode}.jpg`,
          EmailAddress: r.email,
          Airline: r.airline,
          Flight: r.flight,
          RenterFirst: r.first,
          RenterLast: r.last,
          RenterAddress1: "1 Main St",
          RenterDOB: "01/01/1980",
          RenterLicenseNumber: "R123-456-78-900",
          RenterCellPhone: r.phone,
          InsurancePolicyNumber: "POL-998877",
          PaymentDetail: r.card ? { CardNumber: "4111111111111111", CardAuthNumber: "000000" } : undefined,
          DailyExtras: {
            DailyExtra: r.extras.map((code) => {
              const e = MOCK_EXTRAS[l.region].find((x) => x.code === code);
              return { ExtraCode: code, ExtraDesc: e?.desc, ExtraAmount: money(e?.amount ?? 0), ExtraType: "Per Day", ExtraAutoApply: "FALSE" };
            }),
          },
          TotalPricing: cls ? pricing(l, cls.daily[l.id], days, r.extras) : undefined,
        });
      }

      case "REQCAN": {
        const r = reservations.get(s(p.ConfirmNum).toUpperCase());
        if (!r) return reject("RESERVATION NOT FOUND");
        if (r.status === "CANCELLED") return reject("THE RESERVATION IS ALREADY CANCELLED");
        if (r.openedIntoAgreement) return reject("THE RESERVATION HAS BEEN OPENED INTO AN AGREEMENT AND CANNOT BE CANCELLED");
        r.status = "CANCELLED";
        return envelope("RSPCAN", `Confirmation# ${r.confirmation} canceled`);
      }

      default:
        return reject(`UNSUPPORTED MESSAGE ${messageId}`);
    }
  }

  return {
    requests,
    async send(xml) {
      const doc = requestParser.parse(xml) as Record<string, Record<string, Record<string, unknown>>>;
      const root = doc.TRNXML ?? {};
      const messageId = s(root.Message?.MessageID);
      const customer = { number: s(root.Customer?.CustomerNumber), pass: s(root.Customer?.Passcode) };
      const payload = (root.Payload ?? {}) as Payload;
      // Only tests record requests; a deployed mock must not grow without bound.
      if (opts.record) requests.push({ messageId, customerNumber: customer.number, payload });
      return handle(messageId, customer, payload);
    },
  };
}
