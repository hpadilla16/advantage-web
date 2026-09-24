import "server-only";
import { NextResponse } from "next/server";
import type { z } from "zod";
import type { RequestContext } from "@/lib/tsd/envelope";
import { TsdConfigError, TsdError, TsdTransportError } from "@/lib/tsd/errors";

/**
 * The renter's IP, passed to TSD for its fraud and duplicate checks. Vercel sets x-real-ip
 * itself; the first x-forwarded-for entry can be supplied by the client, so it isn't used.
 */
export function requestContext(req: Request): RequestContext {
  const ip = req.headers.get("x-real-ip")?.trim();
  return { remoteAddress: ip && /^[0-9a-fA-F:.]{3,45}$/.test(ip) ? ip : undefined };
}

export function badRequest(error: z.ZodError) {
  return NextResponse.json(
    { error: "invalid_request", fields: error.issues.map((i) => i.path.join(".")) },
    { status: 400 },
  );
}

/**
 * Maps failures to stable error codes. TSD's own text is logged server-side only; the
 * browser gets a `kind` the UI translates into friendly copy.
 */
export function failure(err: unknown) {
  if (err instanceof TsdError) {
    // Account problems and rejections we don't recognize are ours to fix, not the customer's.
    const ours = err.kind === "auth" || err.kind === "unknown";
    const log = JSON.stringify({ at: "api", tsd: err.messageId, kind: err.kind, reason: err.description });
    if (ours) {
      console.error(log);
      return NextResponse.json({ error: "unavailable" }, { status: 503 });
    }
    console.warn(log);
    return NextResponse.json({ error: err.kind }, { status: 422 });
  }
  if (err instanceof TsdTransportError) {
    console.error(JSON.stringify({ at: "api", error: "tsd_unavailable", detail: err.message }));
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }
  if (err instanceof TsdConfigError) {
    console.error(JSON.stringify({ at: "api", error: "config", detail: err.message }));
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }
  console.error(err);
  return NextResponse.json({ error: "internal" }, { status: 500 });
}
