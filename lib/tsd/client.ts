import "server-only";
import type {
  Location,
  OptionalService,
  Policy,
  RateQuery,
  SafeReservation,
  TsdPricing,
  VehicleClass,
  VehicleOffer,
} from "@/lib/domain/types";
import { parseHours, toTsdDateTime, type Interval, type LocalDateTime } from "./dates";
import type { ChainLocationCredential, CredentialDirectory } from "./directory";
import { buildEnvelope, type RequestContext, type TsdCustomer } from "./envelope";
import { rejectText, TsdError, type TsdErrorKind, TsdProtocolError, TsdTransportError } from "./errors";
import {
  mapLocation,
  mapOptionalService,
  mapPolicy,
  mapPricing,
  mapRateProduct,
  mapReservation,
  mapVehicleClass,
} from "./map";
import type { TsdTransport } from "./transport";
import { asArray, asRecord, parseResponse, str, type TsdResponse, type XmlNode } from "./xml";

/** Log record for one TSD call. Never contains request or response bodies. */
export interface TsdLogEvent {
  messageId: string;
  locationId?: string;
  ms: number;
  attempt: number;
  outcome: "ok" | "rejected" | "transport_error";
  errorKind?: TsdErrorKind;
}

export interface TsdClientOptions {
  transport: TsdTransport;
  senderId: string;
  tradingPartner: string;
  directory: CredentialDirectory;
  chainCode?: string;
  /**
   * Sent as CompanyNumber on rate searches and quotes when the caller gives none. Bookings only
   * carry a company number the caller passes: on ADDREZ it may mark a split-bill reservation.
   */
  companyNumber?: string;
  onWebCompanyRejected?: (locationId: string) => void;
  log?: (e: TsdLogEvent) => void;
}

/** A failed read is retried only if it failed within this time. */
const RETRY_WITHIN_MS = 5000;

/** Safe to repeat after a network failure. ADDREZ and REQCAN are not. */
const READ_ONLY = new Set(["REQLOC", "REQRAT", "REQCLS", "REQEXT", "REQPOL", "REQBIL", "REQREZ", "REQCRD", "REQMSG"]);

export interface ReservationInput {
  locationId: string;
  returnLocationId?: string;
  pickup: LocalDateTime;
  dropoff: LocalDateTime;
  rateId: string;
  classCode: string;
  renter: { firstName: string; lastName: string; email: string; phone: string };
  flight?: { airline?: string; number?: string };
  extraCodes?: string[];
  discountCode?: string;
  companyNumber?: string;
  termsAccepted: true;
  textUpdates?: boolean;
  emailOffers?: boolean;
  /** Tags the booking for Advantage's reporting. */
  source?: string;
}

/** A modify must list every extra to keep: TSD removes any extra left out. */
export type ModifyInput = ReservationInput & { extraCodes: string[] };

export interface RateSearchResult {
  offers: VehicleOffer[];
  pickupHours: Interval[];
  returnHours: Interval[];
}

/** Spec field lengths (ADDREZ). Inputs are validated upstream; this is the last guard. */
function fit(value: string | undefined, max: number, field: string): string | undefined {
  if (value === undefined) return undefined;
  const v = value.trim();
  if (v.length > max) throw new RangeError(`${field} exceeds ${max} characters`);
  return v || undefined;
}

export class TsdClient {
  constructor(private readonly opts: TsdClientOptions) {}

  private async call(
    messageId: string,
    customer: TsdCustomer,
    payload: XmlNode,
    meta: { locationId?: string; context?: RequestContext } = {},
  ): Promise<TsdResponse> {
    const attempts = READ_ONLY.has(messageId) ? 2 : 1;
    for (let attempt = 1; ; attempt++) {
      const started = Date.now();
      let res: TsdResponse;
      try {
        const xml = buildEnvelope({
          senderId: this.opts.senderId,
          tradingPartner: this.opts.tradingPartner,
          customer,
          messageId,
          payload,
          context: meta.context,
        });
        res = parseResponse(await this.opts.transport.send(xml, { messageId, locationId: meta.locationId }));
      } catch (err) {
        // Retry fast network failures and 5xx only: a 4xx or malformed reply won't improve,
        // and retrying after a slow timeout would double the customer's wait.
        const retry =
          err instanceof TsdTransportError &&
          !(err instanceof TsdProtocolError) &&
          (err.status === undefined || err.status >= 500) &&
          Date.now() - started < RETRY_WITHIN_MS &&
          attempt < attempts;
        this.log({ messageId, locationId: meta.locationId, ms: Date.now() - started, attempt, outcome: "transport_error" });
        if (retry) continue;
        throw err;
      }
      if (res.messageId === "RSPERR") {
        const error = new TsdError(messageId, res.description);
        this.log({ messageId, locationId: meta.locationId, ms: Date.now() - started, attempt, outcome: "rejected", errorKind: error.kind });
        const reason = rejectText(res.description);
        const companyRejected = /^COMPANY NOT (FOUND|ACTIVE)\b/.test(reason) ||
          (!payload.DiscountCode && !payload.ExtraCode && /^CID (IS NOT VALID|NOT ACTIVE)\b/.test(reason));
        if (companyRejected && meta.locationId && this.opts.companyNumber &&
            payload.CompanyNumber === this.opts.companyNumber && (messageId === "REQRAT" || messageId === "REQBIL")) {
          this.opts.onWebCompanyRejected?.(meta.locationId);
          throw new TsdError(messageId, `LOCATION NOT OFFERED: ${meta.locationId}`);
        }
        throw error;
      }
      this.log({ messageId, locationId: meta.locationId, ms: Date.now() - started, attempt, outcome: "ok" });
      return res;
    }
  }

  private log(e: TsdLogEvent) {
    this.opts.log?.(e);
  }

  private customerFor(locationId: string) {
    return this.opts.directory.forLocation(locationId);
  }

  /** New business (search, quote, booking) only at offered locations: pickup and return. */
  private async offered(pickup: string, dropoff?: string, fresh = false) {
    for (const id of new Set([pickup, dropoff])) {
      if (id && !(await this.opts.directory.allows(id, fresh))) throw new TsdError("DIRECTORY", `LOCATION NOT OFFERED: ${id}`);
    }
  }

  // ---- locations ---------------------------------------------------------------------

  /** Every location in the chain (or the single account), with business hours. */
  async listLocations(): Promise<Location[]> {
    const res = await this.call("REQLOC", this.opts.directory.master(), {
      ChainCode: this.opts.chainCode,
      BusinessHours: 1,
    });
    return asArray(res.payload.RentalLocation).map(mapLocation).filter((l) => l.id);
  }

  /** Each chain location's own account. Only called by the credential directory. */
  async chainCredentials(): Promise<ChainLocationCredential[]> {
    if (!this.opts.chainCode) return [];
    const res = await this.call("REQLOC", this.opts.directory.master(), { ChainCode: this.opts.chainCode });
    return asArray(res.payload.RentalLocation).flatMap((n) => {
      const locationId = str(n.RentalLocationID);
      const customerNumber = str(n.RentalLocationTSD);
      const passcode = str(n.RentalLocationPasscode);
      return locationId && customerNumber && passcode ? [{ locationId, customer: { customerNumber, passcode } }] : [];
    });
  }

  async getLocation(locationId: string): Promise<Location | undefined> {
    const res = await this.call(
      "REQLOC",
      await this.customerFor(locationId),
      { RentalLocationID: locationId, BusinessHours: 1 },
      { locationId },
    );
    return asArray(res.payload.RentalLocation).map(mapLocation).find((l) => l.id === locationId) ?? undefined;
  }

  // ---- rates -------------------------------------------------------------------------

  private rateRequest(q: RateQuery, customer: TsdCustomer, context?: RequestContext) {
    return this.call("REQRAT", customer, {
      RentalLocationID: q.locationId,
      ReturnLocationID: q.returnLocationId ?? q.locationId,
      PickupDateTime: toTsdDateTime(q.pickup),
      ReturnDateTime: toTsdDateTime(q.dropoff),
      ClassCode: q.classCodes?.length ? q.classCodes.join("|") : undefined,
      DiscountCode: fit(q.discountCode, 10, "DiscountCode"),
      CompanyNumber: fit(q.companyNumber, 20, "CompanyNumber") ?? this.opts.companyNumber,
      TotalPricing: 1,
      ExtraCode: q.extraCodes,
    }, { locationId: q.locationId, context });
  }

  /** Our chain listing supplies hours and location status. Check REQRAT in this office's own account,
   * without going through offered(), which itself depends on this check. */
  async acceptsWebCompany(q: Pick<RateQuery, "locationId" | "pickup" | "dropoff">): Promise<boolean> {
    try {
      const res = await this.rateRequest(q, await this.customerFor(q.locationId));
      if (res.messageId !== "RSPRAT") throw new TsdProtocolError("Expected RSPRAT for website company check");
      return true;
    } catch (err) {
      if (err instanceof TsdError && err.kind === "location_unavailable") return false;
      if (err instanceof TsdError && err.kind === "no_rates") return true;
      throw err;
    }
  }

  /** Available rates with TSD's estimated bill. "No rates" is an empty result, not an error. */
  async searchRates(q: RateQuery, context?: RequestContext): Promise<RateSearchResult> {
    const customCompany = !!q.companyNumber && q.companyNumber !== this.opts.companyNumber;
    await this.offered(q.locationId, q.returnLocationId, customCompany);
    const customer = await this.customerFor(q.locationId);
    let res: TsdResponse;
    try {
      res = await this.rateRequest(q, customer, context);
    } catch (err) {
      if (err instanceof TsdError && err.kind === "no_rates") return { offers: [], pickupHours: [], returnHours: [] };
      throw err;
    }
    return {
      offers: asArray(res.payload.RateProduct).map(mapRateProduct).filter((o) => o.rateId),
      pickupHours: parseHours(str(res.message.PickupBusinessHours)),
      returnHours: parseHours(str(res.message.ReturnBusinessHours)),
    };
  }

  /** TSD's estimate for one rate plus a set of optional services. */
  async estimateBill(
    q: RateQuery & { rateId: string; classCode: string; confirmation?: string },
    context?: RequestContext,
  ): Promise<TsdPricing | undefined> {
    const customCompany = !!q.companyNumber && q.companyNumber !== this.opts.companyNumber;
    await this.offered(q.locationId, q.returnLocationId, customCompany);
    const customer = await this.customerFor(q.locationId);
    const res = await this.call(
      "REQBIL",
      customer,
      {
        RentalLocationID: q.locationId,
        ReturnLocationID: q.returnLocationId ?? q.locationId,
        PickupDateTime: toTsdDateTime(q.pickup),
        ReturnDateTime: toTsdDateTime(q.dropoff),
        RateID: q.rateId,
        ClassCode: q.classCode,
        ExtraCode: q.extraCodes,
        DiscountCode: fit(q.discountCode, 50, "DiscountCode"),
        CompanyNumber: fit(q.companyNumber, 20, "CompanyNumber") ?? this.opts.companyNumber,
        ConfirmNum: q.confirmation,
      },
      { locationId: q.locationId, context },
    );
    // RSPBIL carries the pricing fields directly in the payload.
    return mapPricing(res.payload);
  }

  // ---- catalog -----------------------------------------------------------------------

  async getClasses(locationId: string): Promise<VehicleClass[]> {
    const res = await this.call("REQCLS", await this.customerFor(locationId), { RentalLocationID: locationId }, { locationId });
    return asArray(res.payload.VehicleClass).map(mapVehicleClass).filter((c) => c.code);
  }

  async getOptionalServices(locationId: string, pickup?: LocalDateTime): Promise<OptionalService[]> {
    const res = await this.call(
      "REQEXT",
      await this.customerFor(locationId),
      { RentalLocationID: locationId, PickupDateTime: pickup ? toTsdDateTime(pickup) : undefined },
      { locationId },
    );
    return asArray(res.payload.DailyExtra).map(mapOptionalService).filter((e) => e.code);
  }

  async getPolicies(locationId: string): Promise<Policy[]> {
    const res = await this.call("REQPOL", await this.customerFor(locationId), { RentalLocationID: locationId }, { locationId });
    return asArray(res.payload.Policy).flatMap((n) => mapPolicy(n) ?? []);
  }

  async getAcceptedCards(locationId: string): Promise<{ code: string; name: string }[]> {
    const res = await this.call("REQCRD", await this.customerFor(locationId), { RentalLocationID: locationId }, { locationId });
    return asArray(res.payload.CreditCard).flatMap((n) => {
      const code = str(n.CardCode);
      return code ? [{ code, name: str(n.CardDesc) ?? code }] : [];
    });
  }

  // ---- reservations ------------------------------------------------------------------

  private reservationPayload(r: ReservationInput, confirmation?: string): XmlNode {
    return {
      ConfirmNum: confirmation,
      PickupDateTime: toTsdDateTime(r.pickup),
      ReturnDateTime: toTsdDateTime(r.dropoff),
      RentalLocationID: r.locationId,
      ReturnLocationID: r.returnLocationId ?? r.locationId,
      RateID: r.rateId,
      ClassCode: r.classCode,
      RenterFirst: fit(r.renter.firstName, 40, "RenterFirst"),
      RenterLast: fit(r.renter.lastName, 40, "RenterLast"),
      EmailAddress: fit(r.renter.email, 50, "EmailAddress"),
      RenterCellPhone: fit(r.renter.phone, 40, "RenterCellPhone"),
      Airline: fit(r.flight?.airline, 40, "Airline"),
      Flight: fit(r.flight?.number, 40, "Flight"),
      DiscountCode: fit(r.discountCode, 20, "DiscountCode"),
      CompanyNumber: fit(r.companyNumber, 20, "CompanyNumber"),
      ExtraCode: r.extraCodes,
      TermsAndConditions: r.termsAccepted ? "Y" : "N",
      TextOK: r.textUpdates ? "Y" : "N",
      OptInEmail: r.emailOffers ? 1 : 0,
      ReservationSource: fit(r.source, 20, "ReservationSource"),
      // Never prepaid in P1: no card data is sent.
    };
  }

  private confirmationFrom(res: TsdResponse): string {
    const c = str(res.payload.ConfirmNum) ?? str(res.message.ConfirmNum) ?? str(asRecord(res.root).ConfirmNum);
    if (!c) throw new TsdProtocolError("ADDREZ response has no ConfirmNum");
    return c;
  }

  /** Creates a pay-at-pickup reservation. Returns the confirmation number. */
  async createReservation(r: ReservationInput, context?: RequestContext): Promise<string> {
    await this.offered(r.locationId, r.returnLocationId);
    const res = await this.call("ADDREZ", await this.customerFor(r.locationId), this.reservationPayload(r), {
      locationId: r.locationId,
      context,
    });
    return this.confirmationFrom(res);
  }

  /**
   * Changes an existing reservation. It is sent with the account of `ownerLocationId`, the
   * location that created it (from the lookup), even when the new pickup is elsewhere.
   */
  async modifyReservation(
    confirmation: string,
    ownerLocationId: string,
    r: ModifyInput,
    context?: RequestContext,
  ): Promise<string> {
    // The new pickup and return must be offered; the owner account may belong to a location
    // that has since closed, and still has to serve its own reservation.
    await this.offered(r.locationId, r.returnLocationId);
    const res = await this.call(
      "ADDREZ",
      await this.customerFor(ownerLocationId),
      this.reservationPayload(r, confirmation),
      { locationId: ownerLocationId, context },
    );
    return str(res.payload.ConfirmNum) ?? confirmation;
  }

  /**
   * Looks up a reservation. The renter's last name comes back separately, only for the
   * caller's identity check; it is not part of the reservation and must not be sent to a browser.
   */
  async getReservation(
    confirmation: string,
    locationId: string,
    context?: RequestContext,
  ): Promise<{ reservation: SafeReservation; renterLast?: string; renterEmail?: string }> {
    const res = await this.call("REQREZ", await this.customerFor(locationId), { ConfirmNum: confirmation }, { locationId, context });
    return mapReservation(confirmation, res.payload);
  }

  async cancelReservation(confirmation: string, locationId: string, context?: RequestContext): Promise<void> {
    await this.call("REQCAN", await this.customerFor(locationId), { ConfirmNum: confirmation }, { locationId, context });
  }
}
