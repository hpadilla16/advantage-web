import type { NextRequest } from "next/server";
import { guardPost, json, withNoStore } from "@/lib/api/guard";
import { badRequest, failure } from "@/lib/api/respond";
import { lookupReservation, toView } from "@/lib/booking/manage";
import { manageRequestSchema, type LookupResponse } from "@/lib/booking/manage-schema";
import { getTsd } from "@/lib/tsd";

export const dynamic = "force-dynamic";

/** Guessing confirmation numbers is the risk here: few tries per IP, and "not found" says nothing more. */
const LIMIT = { key: "lookup", max: 10, windowMs: 10 * 60 * 1000 };

/** Finds a reservation by confirmation number + last name, straight from TSD. Nothing is stored. */
export async function POST(req: NextRequest) {
  const g = await guardPost(req, LIMIT);
  if (!g.ok) return g.res;
  const parsed = manageRequestSchema.safeParse(g.body);
  if (!parsed.success) return withNoStore(badRequest(parsed.error));
  try {
    const tsd = getTsd();
    const { confirmation, lastName, location } = parsed.data;
    const r = await lookupReservation(tsd, { confirmation, lastName, locationId: location }, g.ctx);
    const body: LookupResponse = r.status === "found" ? { status: "found", reservation: toView(r.reservation) } : { status: r.status };
    return json(body);
  } catch (err) {
    return withNoStore(failure(err));
  }
}
