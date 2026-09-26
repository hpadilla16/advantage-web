import "server-only";
import { z } from "zod";
import { dropoffOf, pickupOf, searchQuerySchema } from "@/lib/search/query";
import type { Tsd } from "@/lib/tsd";
import type { RequestContext } from "@/lib/tsd/envelope";
import { TsdError, TsdTransportError } from "@/lib/tsd/errors";

const name = z
  .string()
  .trim()
  .min(1)
  .max(40)
  // Letters from any script, spaces, apostrophes, hyphens and periods.
  .regex(/^[\p{L}\p{M}][\p{L}\p{M} '’.-]*$/u);

/** "AA 1234", "AA1234" or "1234": airline code (optional) and flight number. */
function splitFlight(v: string | undefined): { airline?: string; number?: string } | undefined {
  const s = (v ?? "").trim().toUpperCase().replace(/\s+/g, " ");
  if (!s) return undefined;
  // Airline: IATA (letters, or a letter and a digit, like B6 or 9W) or 3-letter ICAO.
  const m = /^([A-Z]{2,3}|[A-Z]\d|\d[A-Z])\s?(\d{1,4}[A-Z]?)$/.exec(s);
  return m ? { airline: m[1], number: m[2] } : { number: s };
}

/** What the booking page posts. The search travels with it so the booking matches the quote. */
export const bookingRequestSchema = z.object({
  search: searchQuerySchema,
  rateId: z.string().trim().regex(/^-?\d{1,12}$/),
  classCode: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,6}$/),
  renter: z.object({
    firstName: name,
    lastName: name,
    email: z.email().max(50),
    phone: z
      .string()
      .trim()
      .regex(/^\+?[\d\s().-]{7,25}$/)
      .refine((p) => p.replace(/\D/g, "").length >= 7),
  }),
  flight: z
    .string()
    .trim()
    .max(20)
    .regex(/^[A-Za-z0-9 ]*$/)
    .optional(),
  termsAccepted: z.literal(true),
  textUpdates: z.boolean().default(false),
  emailOffers: z.boolean().default(false),
});

export type BookingRequest = z.infer<typeof bookingRequestSchema>;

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
  try {
    const confirmation = await tsd.client.createReservation(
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
      },
      context,
    );
    return { ok: true, confirmation };
  } catch (err) {
    if (err instanceof TsdError && err.kind === "duplicate") return { ok: false, error: "duplicate" };
    if (err instanceof TsdTransportError) return { ok: false, error: "unconfirmed" };
    throw err;
  }
}

export { splitFlight };
