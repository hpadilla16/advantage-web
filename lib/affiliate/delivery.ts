import "server-only";
import type { AffiliateInquiry } from "./schema";

/** Advantage's current inquiry form: where the page sends people while ours can't deliver. */
/** WordPress's form left with WordPress (2026-10-07): an email to the affiliates team until ours is on. */
export const ADVANTAGE_AFFILIATE_FORM = "mailto:affiliates1@advantage.com?subject=Affiliate%20inquiry";

/**
 * Whether inquiries can actually reach Advantage. No email service is chosen yet (Hector,
 * 2026-09-28), so this is false; it becomes true when deliverInquiry is wired to one and its
 * settings are present (e.g. the provider key and AFFILIATE_INBOX).
 */
export function deliveryConfigured(env: Record<string, string | undefined> = process.env): boolean {
  void env;
  return false;
}

/**
 * Our own inquiry form shows only when it's switched on (AFFILIATE_FORM=on) AND delivery is
 * configured, so nobody fills in the form for a send that can't happen. Otherwise the page links
 * to advantage.com's form.
 */
export function affiliateFormEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.AFFILIATE_FORM === "on" && deliveryConfigured(env);
}

export type Delivery = { ok: true } | { ok: false; reason: "not_configured" | "failed" };

export interface DeliveryMeta {
  /** One per form instance (a UUID from the browser): a retried send must not arrive twice. */
  idempotencyKey: string;
  locale: "en" | "es";
  receivedAt: Date;
}

/**
 * Sends an inquiry to Advantage's affiliate team. Nothing is stored on our side. The contract for
 * the provider that plugs in here:
 * - To: a server-only setting (AFFILIATE_INBOX), never from the request. From: a fixed sender on
 *   a verified domain. Reply-To: inquiry.email.
 * - Never email the person who filled in the form (no auto-reply): otherwise the form could be
 *   used to send mail to any address.
 * - Pass meta.idempotencyKey as the provider's idempotency key (the browser makes a new one
 *   whenever the content changes); keep meta.receivedAt and anything else per-request out of
 *   the payload, so a retry of the same content is a recognised duplicate. Time out at ~8 s; at
 *   most one retry with the same key. Provider errors, including a 409 for a reused key, map to
 *   "failed"; log only the provider message id.
 * - A plain-text body, and any HTML part escaped.
 */
export async function deliverInquiry(inquiry: AffiliateInquiry, meta: DeliveryMeta): Promise<Delivery> {
  void inquiry;
  void meta;
  return { ok: false, reason: "not_configured" };
}
