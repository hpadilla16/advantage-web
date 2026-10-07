import { after, type NextRequest } from "next/server";
import { guardPost, json, withNoStore } from "@/lib/api/guard";
import { badRequest, failure } from "@/lib/api/respond";
import { logConsent } from "@/lib/booking/consent";
import { bookingRequestSchema, createBooking } from "@/lib/booking/create";
import { sendBookingConfirmation } from "@/lib/email/booking-emails";
import { getTsd } from "@/lib/tsd";

export const dynamic = "force-dynamic";

/**
 * Attempts per IP per 10 minutes, per server instance. Room for a family booking two cars and
 * a few fixed typos; not for scripted card-less booking floods.
 */
const LIMIT = { key: "book", max: 8, windowMs: 10 * 60 * 1000 };

/**
 * Post-response work for a booking TSD has already confirmed. If `after` can't schedule it (no
 * request scope), run it detached: a logging problem must never turn a confirmed booking into a 500.
 */
function afterResponse(task: () => Promise<void>): void {
  try {
    after(task);
  } catch {
    void task().catch(() => {});
  }
}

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
