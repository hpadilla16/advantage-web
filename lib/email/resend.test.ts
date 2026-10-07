import { afterEach, describe, expect, it, vi } from "vitest";
import { emailConfigured, sendEmail, type EmailMessage } from "./resend";

const ENV = { RESEND_API_KEY: "re_test_key", EMAIL_FROM: "Advantage Rent A Car <reservations@mail.example.com>" };
const MSG: EmailMessage = { to: "ana@example.com", subject: "S", html: "<p>h</p>", text: "t", idempotencyKey: "booking-confirmation:WMC1", kind: "booking-confirmation" };

const reply = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("sendEmail (Resend)", () => {
  afterEach(() => vi.restoreAllMocks());

  it("is off until both the key and the sender are set, and then sends nothing", async () => {
    const f = vi.fn();
    expect(emailConfigured({})).toBe(false);
    expect(emailConfigured({ RESEND_API_KEY: "re_x" })).toBe(false);
    expect(emailConfigured({ EMAIL_FROM: "a@b.c" })).toBe(false);
    expect(emailConfigured(ENV)).toBe(true);
    expect(await sendEmail(MSG, { RESEND_API_KEY: "re_x" }, f)).toEqual({ ok: false, reason: "off" });
    expect(f).not.toHaveBeenCalled();
  });

  it("posts to Resend with the key, the idempotency key and the sender", async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    const f = vi.fn(async () => reply(200, { id: "em_1" }));
    expect(await sendEmail(MSG, { ...ENV, EMAIL_REPLY_TO: "help@example.com" }, f)).toEqual({ ok: true, id: "em_1" });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    const h = init.headers as Record<string, string>;
    expect(h.Authorization).toBe("Bearer re_test_key");
    expect(h["Idempotency-Key"]).toBe("booking-confirmation:WMC1");
    expect(JSON.parse(String(init.body))).toMatchObject({ from: ENV.EMAIL_FROM, to: ["ana@example.com"], reply_to: "help@example.com", subject: "S" });
  });

  it("retries once on a 5xx, 429 or network error, and not on a 4xx", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "info").mockImplementation(() => {});
    const flaky = vi.fn().mockResolvedValueOnce(reply(500)).mockResolvedValueOnce(reply(200, { id: "em_2" }));
    expect(await sendEmail(MSG, ENV, flaky)).toMatchObject({ ok: true });
    expect(flaky).toHaveBeenCalledTimes(2);

    const bad = vi.fn(async () => reply(422, { message: "invalid" }));
    expect(await sendEmail(MSG, ENV, bad)).toEqual({ ok: false, reason: "rejected" });
    expect(bad).toHaveBeenCalledTimes(1);

    const down = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    expect(await sendEmail(MSG, ENV, down)).toEqual({ ok: false, reason: "failed" });
    expect(down).toHaveBeenCalledTimes(2);
    // The logs never carry the address.
    expect(JSON.stringify(err.mock.calls)).not.toContain("ana@example.com");
  });

  it("waits for a 429's retry-after (capped) before its one retry, and calls a concurrent 409 in flight", async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    const limited = vi
      .fn()
      .mockResolvedValueOnce(new Response("{}", { status: 429, headers: { "retry-after": "1" } }))
      .mockResolvedValueOnce(reply(200, { id: "em_3" }));
    const started = Date.now();
    expect(await sendEmail(MSG, ENV, limited)).toEqual({ ok: true, id: "em_3" });
    expect(Date.now() - started).toBeGreaterThanOrEqual(900);
    expect(limited).toHaveBeenCalledTimes(2);

    const inFlight = vi.fn(async () => reply(409, { name: "concurrent_idempotent_requests" }));
    expect(await sendEmail(MSG, ENV, inFlight)).toEqual({ ok: false, reason: "in-flight" });
    expect(inFlight).toHaveBeenCalledTimes(1);
  });
});
