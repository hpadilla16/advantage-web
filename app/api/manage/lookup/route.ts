import type { NextRequest } from "next/server";
import { guardPost, json, withNoStore } from "@/lib/api/guard";
import { allow } from "@/lib/api/rate-limit";
import { badRequest, failure } from "@/lib/api/respond";
import { cancelRefusal, lookupReservation, toView } from "@/lib/booking/manage";
import { manageRequestSchema, type LookupResponse } from "@/lib/booking/manage-schema";
import { manageDeps } from "@/lib/booking/manage-deps";

export const dynamic = "force-dynamic";

/** Lookups and cancels on one confirmation number, shared by both routes. */
const PER_BOOKING = { max: 8, windowMs: 60 * 60 * 1000 };

/** Guessing confirmation numbers is the risk here: few tries per IP, and "not found" says nothing more. */
const LIMIT = { key: "lookup", max: 10, windowMs: 10 * 60 * 1000 };

/** Finds a reservation by confirmation number + last name, straight from TSD. Nothing is stored. */
export async function POST(req: NextRequest) {
  const g = await guardPost(req, LIMIT);
  if (!g.ok) return g.res;
  const parsed = manageRequestSchema.safeParse(g.body);
  if (!parsed.success) return withNoStore(badRequest(parsed.error));
  // Per booking too, so guesses spread over many IPs are still capped (per instance; the Vercel
  // Firewall rate-limit rule is the shared ceiling before go-live).
  if (!allow(`conf:${parsed.data.confirmation}`, PER_BOOKING.max, PER_BOOKING.windowMs)) return json({ error: "limit" }, 429);
  try {
    const deps = manageDeps();
    const { confirmation, lastName, location } = parsed.data;
    const r = await lookupReservation(deps, { confirmation, lastName, locationId: location }, g.ctx);
    const body: LookupResponse =
      r.status === "found"
        ? { status: "found", reservation: toView(r.reservation, (await cancelRefusal(deps, r.reservation, r.locationId)) === null) }
        : { status: r.status };
    return json(body);
  } catch (err) {
    return withNoStore(failure(err));
  }
}
