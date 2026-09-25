import type { RequestContext } from "@/lib/tsd/envelope";

/**
 * The renter's IP for TSD's fraud and duplicate checks. Vercel sets x-real-ip itself; the
 * first x-forwarded-for entry can be supplied by the client, so it isn't used.
 */
export function contextFromHeaders(h: Headers): RequestContext {
  const ip = h.get("x-real-ip")?.trim();
  return { remoteAddress: ip && /^[0-9a-fA-F:.]{3,45}$/.test(ip) ? ip : undefined };
}
