import { TsdConfigError, TsdError, TsdTransportError } from "./errors";

export type FailureClass = "customer" | "ours";

/**
 * One log line per failed TSD-backed request, the same shape from pages and the API. Customer
 * rejections (closed, lead time...) are warnings: their counts show whether our hours logic
 * has drifted from TSD's. Account, unknown, transport and config problems are errors.
 */
export function logTsdFailure(where: string, err: unknown): FailureClass {
  if (err instanceof TsdError) {
    const ours = err.kind === "auth" || err.kind === "unknown";
    // An unrecognized booking rejection may quote the renter's details back: keep it out of logs.
    const reason = ["ADDREZ", "REQREZ", "REQCAN"].includes(err.messageId) && err.kind === "unknown" ? "[omitted]" : err.description;
    const line = JSON.stringify({ at: where, tsd: err.messageId, kind: err.kind, reason });
    if (ours) console.error(line);
    else console.warn(line);
    return ours ? "ours" : "customer";
  }
  const kind = err instanceof TsdTransportError ? "tsd_unavailable" : err instanceof TsdConfigError ? "config" : "internal";
  console.error(JSON.stringify({ at: where, error: kind, detail: err instanceof Error ? err.message : String(err) }));
  return "ours";
}
