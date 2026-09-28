import "server-only";
import type { AffiliateInquiry } from "./schema";

/** Advantage's current inquiry form: where the page sends people while ours can't deliver. */
export const ADVANTAGE_AFFILIATE_FORM = "https://advantage.com/become-an-affiliate/";

/**
 * Our own inquiry form is shown only once it's switched on (AFFILIATE_FORM=on) — which should
 * wait until an email service is chosen (Hector, 2026-09-28). Until then the page links to
 * advantage.com's form, so no inquiry ever sits on this site undelivered.
 */
export function affiliateFormEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.AFFILIATE_FORM === "on";
}

export type Delivery = { ok: true } | { ok: false; reason: "not_configured" | "failed" };

/**
 * Sends an inquiry to Advantage's affiliate team. There is no email service yet, so this always
 * reports "not_configured"; the chosen provider plugs in here. Nothing is stored on our side.
 */
export async function deliverInquiry(inquiry: AffiliateInquiry): Promise<Delivery> {
  void inquiry;
  return { ok: false, reason: "not_configured" };
}
