import type { NextRequest } from "next/server";
import { afterResponse } from "@/lib/api/after";
import { guardPost, json, withNoStore } from "@/lib/api/guard";
import { badRequest, failure } from "@/lib/api/respond";
import { logConsent } from "@/lib/booking/consent";
import { bookingRequestSchema, createBooking } from "@/lib/booking/create";
import { sendBookingConfirmation } from "@/lib/email/booking-emails";
import { getTsd } from "@/lib/tsd";

export const dynamic = "force-dynamic";
/** Room for the post-response work (TSD lookup + email) whatever the project's default. */
export const maxDuration = 60;

/**
 * Attempts per IP per 10 minutes, per server instance. Room for a family booking two cars and
 * a few fixed typos; not for scripted card-less booking floods.
 */
const LIMIT = { key: "book", max: 8, windowMs: 10 * 60 * 1000 };


/** Books a pay-at-pickup reservation straight in TSD. Nothing is stored on our side. */
export async function POST(req: NextRequest) {
  const g = await guardPost(req, LIMIT);
  if (!g.ok) return g.res;
  const { body, ctx } = g;
  const parsed = bookingRequestSchema.safeParse(body);
  if (!parsed.success) return withNoStore(badRequest(parsed.error));

  try {
    const tsd = getTsd();
    const outcome = await createBooking(tsd, parsed.data, ctx);
    if (outcome.ok) {
      const confirmation = outcome.confirmation;
      afterResponse(() => logConsent(tsd, parsed.data, confirmation));
      // The confirmation email: after the response, and never able to fail the booking.
      afterResponse(() => sendBookingConfirmation(tsd, parsed.data, confirmation));
      return json({ confirmation }, 201);
    }
    // Timeout: TSD may or may not have it. 504 tells the page not to offer "try again".
    return json({ error: outcome.error }, outcome.error === "duplicate" ? 409 : 504);
  } catch (err) {
    return withNoStore(failure(err));
  }
}
