import type { NextRequest } from "next/server";
import { deliverInquiry, affiliateFormEnabled } from "@/lib/affiliate/delivery";
import { affiliateFieldsFromPaths, affiliateInquirySchema } from "@/lib/affiliate/schema";
import { guardFormPost, json } from "@/lib/api/guard";

export const dynamic = "force-dynamic";

/** Inquiries per IP per hour, per server instance: room for a retry or two, not a flood. */
const LIMIT = { key: "affiliate", max: 5, windowMs: 60 * 60 * 1000 };

/** Sends an affiliate inquiry to Advantage's team. Nothing is stored on our side. */
export async function POST(req: NextRequest) {
  if (!affiliateFormEnabled()) return json({ error: "not_found" }, 404);
  const g = await guardFormPost(req, LIMIT);
  if (!g.ok) return g.res;
  const parsed = affiliateInquirySchema.safeParse(g.body);
  if (!parsed.success) {
    return json({ error: "invalid_request", fields: affiliateFieldsFromPaths(parsed.error.issues.map((i) => i.path as (string | number)[])) }, 400);
  }
  const sent = await deliverInquiry(parsed.data);
  if (sent.ok) return json({ ok: true }, 201);
  console.error(JSON.stringify({ at: "affiliate", outcome: sent.reason }));
  return json({ error: sent.reason }, sent.reason === "not_configured" ? 503 : 502);
}
