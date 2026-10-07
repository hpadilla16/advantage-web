import "server-only";

/**
 * Transactional email through Resend (https://resend.com/docs/api-reference/emails/send-email).
 * Off until both RESEND_API_KEY and EMAIL_FROM are set (Vercel env, never in code): a booking or
 * a cancellation never waits on, or fails because of, an email.
 */

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Resend keeps a key for 24 h: the same booking is never emailed twice for one event. */
  idempotencyKey: string;
  /** Logged instead of the address: which email this was ("booking-confirmation"). */
  kind: string;
  /** Logged too, so a failed send can be traced and resent: the confirmation number. */
  ref?: string;
  /** Overrides EMAIL_REPLY_TO (e.g. the affiliate form: replies go to the person who wrote). */
  replyTo?: string;
}

export type SendResult = { ok: true; id?: string } | { ok: false; reason: "off" | "rejected" | "failed" | "in-flight" };

type Env = Record<string, string | undefined>;

const ENDPOINT = "https://api.resend.com/emails";
const TIMEOUT_MS = 8000;

/** Both the key and a verified sender ("Advantage Rent A Car <reservations@…>"). */
export function emailConfigured(env: Env = process.env): boolean {
  return !!env.RESEND_API_KEY?.trim() && !!env.EMAIL_FROM?.trim();
}

/** Never throws. One retry for a network error, a timeout, a 429 or a 5xx; 4xx answers are final. */
export async function sendEmail(msg: EmailMessage, env: Env = process.env, fetchImpl: typeof fetch = fetch): Promise<SendResult> {
  if (!emailConfigured(env)) return { ok: false, reason: "off" };
  const body = JSON.stringify({
    from: env.EMAIL_FROM!.trim(),
    to: [msg.to],
    subject: msg.subject,
    html: msg.html,
    text: msg.text,
    ...((msg.replyTo ?? env.EMAIL_REPLY_TO)?.trim() ? { reply_to: (msg.replyTo ?? env.EMAIL_REPLY_TO)!.trim() } : {}),
    tags: [{ name: "kind", value: msg.kind.replace(/[^A-Za-z0-9_-]/g, "_") }],
  });
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetchImpl(ENDPOINT, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY!.trim()}`,
          "Content-Type": "application/json",
          "Idempotency-Key": msg.idempotencyKey,
          // Resend refuses requests without one (403).
          "User-Agent": "advantage-web/1.0",
        },
        body,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (res.ok) {
        const data = (await res.json().catch(() => null)) as { id?: string } | null;
        log(msg, "sent", attempt, res.status, data?.id);
        return { ok: true, id: data?.id };
      }
      // The same key is still being processed (an earlier attempt timed out on our side): no
      // second email will go out; it isn't a rejection.
      if (res.status === 409 && (await res.clone().text()).includes("concurrent_idempotent_requests")) {
        log(msg, "in-flight", attempt, res.status);
        return { ok: false, reason: "in-flight" };
      }
      const retryable = res.status === 429 || res.status >= 500;
      if (!retryable || attempt === 2) {
        log(msg, "rejected", attempt, res.status);
        return { ok: false, reason: "rejected" };
      }
      if (res.status === 429) await wait(Math.min(Number(res.headers.get("retry-after")) * 1000 || 1000, 2000));
    } catch {
      if (attempt === 2) {
        log(msg, "failed", attempt);
        return { ok: false, reason: "failed" };
      }
    }
  }
  return { ok: false, reason: "failed" };
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One line for operations: which email, which booking, what happened; never the address or content. */
function log(msg: EmailMessage, outcome: string, attempt: number, status?: number, id?: string) {
  const line = JSON.stringify({ at: "email", kind: msg.kind, ref: msg.ref, outcome, attempt, status, id });
  if (outcome === "sent") console.info(line);
  else console.error(line);
}
