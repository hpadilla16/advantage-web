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
}

export type SendResult = { ok: true; id?: string } | { ok: false; reason: "off" | "rejected" | "failed" };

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
    ...(env.EMAIL_REPLY_TO?.trim() ? { reply_to: env.EMAIL_REPLY_TO.trim() } : {}),
  });
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetchImpl(ENDPOINT, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY!.trim()}`,
          "Content-Type": "application/json",
          "Idempotency-Key": msg.idempotencyKey,
        },
        body,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (res.ok) {
        const data = (await res.json().catch(() => null)) as { id?: string } | null;
        log(msg.kind, "sent", attempt, res.status);
        return { ok: true, id: data?.id };
      }
      const retryable = res.status === 429 || res.status >= 500;
      if (!retryable || attempt === 2) {
        log(msg.kind, "rejected", attempt, res.status);
        return { ok: false, reason: "rejected" };
      }
    } catch {
      if (attempt === 2) {
        log(msg.kind, "failed", attempt);
        return { ok: false, reason: "failed" };
      }
    }
  }
  return { ok: false, reason: "failed" };
}

/** One line for operations: which email and what happened, never the address or the content. */
function log(kind: string, outcome: string, attempt: number, status?: number) {
  const line = JSON.stringify({ at: "email", kind, outcome, attempt, status });
  if (outcome === "sent") console.info(line);
  else console.error(line);
}
