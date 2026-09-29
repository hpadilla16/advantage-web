import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { botCheck } from "@/lib/api/bot";
import { allow } from "@/lib/api/rate-limit";
import { requestContext } from "@/lib/api/respond";
import { bookingEnabled } from "@/lib/booking/enabled";
import type { RequestContext } from "@/lib/tsd/envelope";

const MAX_BODY = 8 * 1024;
const noStore = { "Cache-Control": "no-store" };

export const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: noStore });
export const withNoStore = (res: NextResponse) => {
  res.headers.set("Cache-Control", "no-store");
  return res;
};

type Guarded = { ok: true; body: unknown; ctx: RequestContext } | { ok: false; res: NextResponse };
type Limit = { key: string; max: number; windowMs: number };

/**
 * The checks every online-reservation POST runs, cheapest first: switched on, then the checks
 * every public form POST runs (guardFormPost). Returns the parsed body and context, or the
 * response to send.
 */
export async function guardPost(req: NextRequest, limit: Limit): Promise<Guarded> {
  if (!bookingEnabled()) return { ok: false, res: json({ error: "not_found" }, 404) };
  return guardFormPost(req, limit);
}

/** BotID, a per-IP limit, a small JSON body: for any public form (bookings, affiliate inquiries). */
export async function guardFormPost(req: NextRequest, limit: Limit): Promise<Guarded> {
  const bot = await botCheck();
  if (bot === "bot") return { ok: false, res: json({ error: "bot" }, 403) };
  if (bot === "unavailable") return { ok: false, res: json({ error: "unavailable" }, 503) };
  const ctx = requestContext(req);
  if (!allow(`${limit.key}:${ctx.remoteAddress ?? "unknown"}`, limit.max, limit.windowMs)) {
    return { ok: false, res: json({ error: "limit" }, 429) };
  }
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return { ok: false, res: json({ error: "invalid_request" }, 413) };
  const text = await req.text();
  if (new TextEncoder().encode(text).length > MAX_BODY) return { ok: false, res: json({ error: "invalid_request" }, 413) };
  try {
    return { ok: true, body: JSON.parse(text), ctx };
  } catch {
    return { ok: false, res: json({ error: "invalid_request", fields: [] }, 400) };
  }
}
