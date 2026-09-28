import "server-only";
import { locationContent } from "@/lib/content/locations";
import { appliesToClass, CODE_REJECTIONS, pickUnderageExtra } from "@/lib/pricing/underage";
import { dropoffOf, pickupOf } from "@/lib/search/query";
import type { Tsd } from "@/lib/tsd";
import type { RequestContext } from "@/lib/tsd/envelope";
import { TsdError, TsdTransportError } from "@/lib/tsd/errors";
import { logTsdFailure } from "@/lib/tsd/log";
import { CONSENT_VERSION, termsFingerprint } from "./consent";
import { bookingRequestSchema, type BookingRequest } from "./schema";

/** "AA 1234", "AA1234" or "1234": airline code (optional) and flight number. */
function splitFlight(v: string | undefined): { airline?: string; number?: string } | undefined {
  const s = (v ?? "").trim().toUpperCase().replace(/\s+/g, " ");
  if (!s) return undefined;
  // Airline: IATA (letters, or a letter and a digit, like B6 or 9W) or 3-letter ICAO.
  const m = /^([A-Z]{2,3}|[A-Z]\d|\d[A-Z])\s?(\d{1,4}[A-Z]?)$/.exec(s);
  return m ? { airline: m[1], number: m[2] } : { number: s };
}

export { bookingRequestSchema, type BookingRequest };

export type BookingOutcome =
  | { ok: true; confirmation: string }
  /** TSD already has this booking (same driver, same trip). */
  | { ok: false; error: "duplicate" }
  /**
   * We don't know whether TSD created it (timeout). The customer must not book again blindly:
   * ADDREZ is never retried automatically.
   */
  | { ok: false; error: "unconfirmed" };

/**
 * The same underage fee the quote carried (lib/search/results.ts), so TSD's reservation total
 * matches what the customer saw. None when the location's sheet prices it (the counter adds it)
 * or TSD has none. If the extras can't be read, the booking goes ahead without it.
 */
async function underageCodes(tsd: Tsd, req: BookingRequest): Promise<string[] | undefined> {
  const q = req.search;
  if (q.age !== "21-24" || locationContent(q.location, { includeSample: tsd.mode === "mock" })?.youngDriverFeePerDay) {
    return undefined;
  }
  try {
    // The same pick as the quote, and only if it covers the booked class (as the quote priced it).
    const extra = pickUnderageExtra(await tsd.extras(q.location));
    return extra && appliesToClass(extra, req.classCode) ? [extra.code] : undefined;
  } catch (err) {
    logTsdFailure("booking.extras", err);
    return undefined;
  }
}

/**
 * Creates a pay-at-pickup reservation in the pickup location's own TSD account, exactly as
 * advantage.com does today; TSD then delivers it to the affiliate. Nothing is stored here.
 * Other TSD rejections are thrown for the API layer to map.
 */
export async function createBooking(tsd: Tsd, req: BookingRequest, context?: RequestContext): Promise<BookingOutcome> {
  const q = req.search;
  // Resolve the account and the offered-location check first (both cached), so a network
  // failure inside the try below can only be ADDREZ itself: "unconfirmed" means exactly that.
  for (const id of [q.location, q.returnLocation]) {
    if (id && !(await tsd.directory.allows(id))) throw new TsdError("DIRECTORY", `LOCATION NOT OFFERED: ${id}`);
  }
  await tsd.directory.forLocation(q.location);
  const extraCodes = await underageCodes(tsd, req);
  const send = (codes: string[] | undefined) =>
    tsd.client.createReservation(
      {
        locationId: q.location,
        returnLocationId: q.returnLocation,
        pickup: pickupOf(q),
        dropoff: dropoffOf(q),
        rateId: req.rateId,
        classCode: req.classCode,
        renter: req.renter,
        flight: splitFlight(req.flight),
        discountCode: q.discountCode,
        // Only a code the customer entered: Advantage's own company number isn't sent on
        // bookings until Advantage confirms (TSD's spec: it may mark a split bill).
        companyNumber: q.companyNumber,
        termsAccepted: true,
        textUpdates: req.textUpdates,
        emailOffers: req.emailOffers,
        extraCodes: codes,
      },
      context,
    );
  try {
    let confirmation: string;
    try {
      confirmation = await send(extraCodes);
    } catch (err) {
      // TSD refused the underage code: RSPERR proves nothing was created, so book once without
      // it (the quote falls back the same way; the counter still charges the fee).
      if (!extraCodes || !(err instanceof TsdError) || !CODE_REJECTIONS.has(err.kind)) throw err;
      logTsdFailure("booking.underage", err);
      confirmation = await send(undefined);
    }
    await logConsent(tsd, req, confirmation);
    return { ok: true, confirmation };
  } catch (err) {
    // Only an RSPERR reply proves TSD didn't create it. Anything else (timeout, dropped body,
    // malformed reply, an unexpected error) leaves the outcome unknown, so the customer must
    // not be invited to book again.
    if (err instanceof TsdError) {
      if (err.kind === "duplicate") return { ok: false, error: "duplicate" };
      throw err;
    }
    console.error(
      JSON.stringify({
        at: "booking",
        outcome: "unconfirmed",
        location: q.location,
        pickup: `${q.pickupDate} ${q.pickupTime}`,
        classCode: req.classCode,
        error: err instanceof TsdTransportError ? "tsd_transport" : "internal",
      }),
    );
    return { ok: false, error: "unconfirmed" };
  }
}

/**
 * With no customer database, the reservation in TSD (TermsAndConditions/TextOK/OptInEmail) is the
 * record of consent; this line adds which terms text and which on-screen wording it was. No PII.
 * Never fails a booking that TSD has already confirmed.
 */
async function logConsent(tsd: Tsd, req: BookingRequest, confirmation: string): Promise<void> {
  let terms = "unavailable";
  try {
    // Normally a cache hit (the book page just read them); never hold the confirmation for it.
    const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), 1500).unref?.());
    terms = termsFingerprint(await Promise.race([tsd.policies(req.search.location), timeout]));
  } catch {
    // The reference cache couldn't load the terms; still log the rest.
  }
  console.info(
    JSON.stringify({
      at: "booking.consent",
      confirmation,
      location: req.search.location,
      terms,
      consent: CONSENT_VERSION,
      textOK: req.textUpdates,
      emailOptIn: req.emailOffers,
    }),
  );
}

export { splitFlight };
