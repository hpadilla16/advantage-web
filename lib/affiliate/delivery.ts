import "server-only";
import { emailConfigured, sendEmail } from "@/lib/email/resend";
import { escapeHtml } from "@/lib/email/templates";
import type { AffiliateInquiry } from "./schema";

/** Where the page sends people while our form can't deliver: an email to the affiliates team (WordPress's form left with WordPress, 2026-10-07). */
export const ADVANTAGE_AFFILIATE_FORM = "mailto:affiliates1@advantage.com?subject=Affiliate%20inquiry";

type Env = Record<string, string | undefined>;

/** The team's inbox: a server-only setting, never taken from the request. */
function inbox(env: Env): string | undefined {
  const v = env.AFFILIATE_INBOX?.trim();
  return v && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? v : undefined;
}

/**
 * Whether inquiries can actually reach Advantage: the email service (Resend, shared with the
 * booking emails) is set up and the team's inbox is known.
 */
export function deliveryConfigured(env: Env = process.env): boolean {
  return emailConfigured(env) && !!inbox(env);
}

/**
 * Our own inquiry form shows only when it's switched on (AFFILIATE_FORM=on) AND delivery is
 * configured, so nobody fills in the form for a send that can't happen. Otherwise the page links
 * to an email to the affiliates team.
 */
export function affiliateFormEnabled(env: Env = process.env): boolean {
  return env.AFFILIATE_FORM === "on" && deliveryConfigured(env);
}

export type Delivery = { ok: true } | { ok: false; reason: "not_configured" | "failed" };

export interface DeliveryMeta {
  /** One per form instance (a UUID from the browser): a retried send must not arrive twice. */
  idempotencyKey: string;
  locale: "en" | "es";
  receivedAt: Date;
}

/** It comes from Advantage's own sender but carries what anyone typed: said plainly, against phishing. */
const UNVERIFIED = "Submitted by a website visitor: the details are as typed and haven't been verified.";

/** The inquiry as label/value rows, in the form's order; empty optional fields are left out. */
function rows(q: AffiliateInquiry, meta: DeliveryMeta): [string, string][] {
  const out: [string, string | number | undefined][] = [
    ["Name", q.name],
    ["Company", q.company],
    ["Email", q.email],
    ["Phone", q.phone],
    ["Website", q.website],
    ["Fleet size", q.fleetSize],
    ["Years in business", q.years],
    ["Business address", q.address],
    ["State / province", q.state],
    ["Country", q.country],
    ["Airport locations", q.airportLocations],
    ["Local market locations", q.localLocations],
    ["Additional information", q.info],
    ["Form language", meta.locale === "es" ? "Spanish" : "English"],
  ];
  return out.filter((r): r is [string, string | number] => r[1] !== undefined && String(r[1]).trim() !== "").map(([k, v]) => [k, String(v)]);
}

/**
 * Sends an inquiry to Advantage's affiliate team through Resend. Nothing is stored on our side.
 * - To: AFFILIATE_INBOX (server-only). From: EMAIL_FROM (the verified sender). Reply-To: the person
 *   who wrote, so the team answers them directly.
 * - Never emails the person who filled in the form (no auto-reply): otherwise the form could be
 *   used to send mail to any address.
 * - The browser's key (prefixed) is Resend's idempotency key, and the payload carries nothing per-request
 *   (no receivedAt), so a retry of the same content is a recognised duplicate. sendEmail handles
 *   the 8 s timeout and the single retry; every provider error maps to "failed".
 * - Plain text, plus an HTML part with every value escaped.
 */
export async function deliverInquiry(inquiry: AffiliateInquiry, meta: DeliveryMeta, env: Env = process.env, fetchImpl: typeof fetch = fetch): Promise<Delivery> {
  const to = inbox(env);
  if (!to || !emailConfigured(env)) return { ok: false, reason: "not_configured" };
  const r = rows(inquiry, meta);
  const subject = `Affiliate inquiry: ${inquiry.company} (${inquiry.country})`;
  const text = ["New affiliate inquiry from advantage.com", "", ...r.map(([k, v]) => `${k}: ${v}`), "", UNVERIFIED, "Reply to this email to answer them."].join("\n");
  const html = [
    `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#0B0D13">`,
    `<p style="font-size:16px;font-weight:bold;margin:0 0 12px">New affiliate inquiry from advantage.com</p>`,
    `<table cellpadding="6" cellspacing="0" border="0" style="border-collapse:collapse">`,
    // <br>, not white-space:pre-wrap: Outlook desktop (the team's inbox is on Microsoft 365) ignores it
    ...r.map(([k, v]) => `<tr><td style="color:#5A6275;vertical-align:top;white-space:nowrap">${escapeHtml(k)}</td><td>${escapeHtml(v).replace(/\n/g, "<br>")}</td></tr>`),
    `</table>`,
    `<p style="color:#5A6275;margin:16px 0 0">${UNVERIFIED}<br>Reply to this email to answer them.</p>`,
    `</div>`,
  ].join("");
  const sent = await sendEmail(
    // Prefixed: it can never collide with a booking email's key, whatever the route accepts later.
    { to, subject, html, text, idempotencyKey: `affiliate-inquiry:${meta.idempotencyKey}`, kind: "affiliate-inquiry", ref: meta.idempotencyKey.slice(0, 8), replyTo: inquiry.email },
    env,
    fetchImpl,
  );
  if (sent.ok) return { ok: true };
  return { ok: false, reason: sent.reason === "off" ? "not_configured" : "failed" };
}
