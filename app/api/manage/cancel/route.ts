import type { NextRequest } from "next/server";
import { afterResponse } from "@/lib/api/after";
import { guardPost, json, withNoStore } from "@/lib/api/guard";
import { allow } from "@/lib/api/rate-limit";
import { badRequest, failure } from "@/lib/api/respond";
import { cancelReservation } from "@/lib/booking/manage";
import { manageRequestSchema, type CancelResponse } from "@/lib/booking/manage-schema";
import { manageDeps } from "@/lib/booking/manage-deps";
import { sendCancellationNotice } from "@/lib/email/booking-emails";
import { getTsd } from "@/lib/tsd";

export const dynamic = "force-dynamic";

/** Lookups and cancels on one confirmation number, shared by both routes. */
const PER_BOOKING = { max: 8, windowMs: 60 * 60 * 1000 };

const LIMIT = { key: "cancel", max: 5, windowMs: 10 * 60 * 1000 };

/**
 * Cancels in TSD after the same confirmation + last-name check as a lookup (the page proves
 * both again; nothing is remembered between calls). REQCAN is never retried automatically.
 */
export async function POST(req: NextRequest) {
  const g = await guardPost(req, LIMIT);
  if (!g.ok) return g.res;
  const parsed = manageRequestSchema.safeParse(g.body);
  if (!parsed.success) return withNoStore(badRequest(parsed.error));
  // Per booking too, so guesses spread over many IPs are still capped (per instance; the Vercel
  // Firewall rate-limit rule is the shared ceiling before go-live).
  if (!allow(`conf:${parsed.data.confirmation}`, PER_BOOKING.max, PER_BOOKING.windowMs)) return json({ error: "limit" }, 429);
  try {
    const { confirmation, lastName, location } = parsed.data;
    const r = await cancelReservation(manageDeps(), { confirmation, lastName, locationId: location }, g.ctx);
    if (r.status === "cancelled") {
      // One line for operations: which booking, no renter details.
      console.info(JSON.stringify({ at: "manage", outcome: "cancelled", confirmation }));
      // The cancellation email goes to the address on the booking (TSD's), not to anything posted.
      // No address in TSD's record: say so, so a missing notice is visible (no customer details).
      if (!r.notify) console.info(JSON.stringify({ at: "email", kind: "booking-cancellation", ref: confirmation, outcome: "no-address" }));
      if (r.notify) {
        const notify = r.notify;
        afterResponse(() => sendCancellationNotice(getTsd(), { confirmation, ...notify, lang: parsed.data.lang ?? "en" }));
      }
    }
    const body: CancelResponse = { status: r.status };
    return json(body);
  } catch (err) {
    return withNoStore(failure(err));
  }
}
