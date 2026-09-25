import "server-only";
import { NextResponse } from "next/server";
import type { z } from "zod";
import { contextFromHeaders } from "@/lib/request";
import type { RequestContext } from "@/lib/tsd/envelope";
import { TsdConfigError, TsdError, TsdTransportError } from "@/lib/tsd/errors";
import { logTsdFailure } from "@/lib/tsd/log";

export function requestContext(req: Request): RequestContext {
  return contextFromHeaders(req.headers);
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
  const cls = logTsdFailure("api", err);
  if (err instanceof TsdError && cls === "customer") return NextResponse.json({ error: err.kind }, { status: 422 });
  // Account/unknown rejections, network and configuration problems are ours, not the customer's.
  if (err instanceof TsdError || err instanceof TsdTransportError || err instanceof TsdConfigError) {
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }
  return NextResponse.json({ error: "internal" }, { status: 500 });
}
