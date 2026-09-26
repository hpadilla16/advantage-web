import { NextResponse, type NextRequest } from "next/server";
import { botCheck } from "@/lib/api/bot";
import { allow } from "@/lib/api/rate-limit";
import { badRequest, failure, requestContext } from "@/lib/api/respond";
import { bookingRequestSchema, createBooking } from "@/lib/booking/create";
import { bookingEnabled } from "@/lib/booking/enabled";
import { getTsd } from "@/lib/tsd";

export const dynamic = "force-dynamic";

/**
 * Attempts per IP per 10 minutes, per server instance. Room for a family booking two cars and
 * a few fixed typos; not for scripted card-less booking floods.
 */
const LIMIT = 8;
const WINDOW_MS = 10 * 60 * 1000;
const MAX_BODY = 8 * 1024;

const noStore = { "Cache-Control": "no-store" };
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: noStore });
const withNoStore = (res: NextResponse) => {
  res.headers.set("Cache-Control", "no-store");
  return res;
};

/** Books a pay-at-pickup reservation straight in TSD. Nothing is stored on our side. */
export async function POST(req: NextRequest) {
  if (!bookingEnabled()) return json({ error: "not_found" }, 404);

  const bot = await botCheck();
  if (bot === "bot") return json({ error: "bot" }, 403);
  if (bot === "unavailable") return json({ error: "unavailable" }, 503);

  const ctx = requestContext(req);
  if (!allow(`book:${ctx.remoteAddress ?? "unknown"}`, LIMIT, WINDOW_MS)) return json({ error: "limit" }, 429);

  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return json({ error: "invalid_request" }, 413);
  const text = await req.text();
  if (new TextEncoder().encode(text).length > MAX_BODY) return json({ error: "invalid_request" }, 413);
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return json({ error: "invalid_request", fields: [] }, 400);
  }
  const parsed = bookingRequestSchema.safeParse(body);
  if (!parsed.success) return withNoStore(badRequest(parsed.error));

  try {
    const outcome = await createBooking(getTsd(), parsed.data, ctx);
    if (outcome.ok) return json({ confirmation: outcome.confirmation }, 201);
    // Timeout: TSD may or may not have it. 504 tells the page not to offer "try again".
    return json({ error: outcome.error }, outcome.error === "duplicate" ? 409 : 504);
  } catch (err) {
    return withNoStore(failure(err));
  }
}
