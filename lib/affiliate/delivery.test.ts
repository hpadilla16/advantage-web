import { describe, expect, it, vi } from "vitest";
import { affiliateFormEnabled, deliverInquiry, deliveryConfigured } from "./delivery";
import type { AffiliateInquiry } from "./schema";

const ENV = { RESEND_API_KEY: "re_test", EMAIL_FROM: "Advantage Rent A Car <noreply@cs.advantage.com>", AFFILIATE_INBOX: "affiliates1@advantage.com" };

const INQUIRY: AffiliateInquiry = {
  name: "Ana Pérez",
  company: "Sol <Rentals> & Co",
  email: "ana@solrentals.example",
  phone: "+1 787 555 0100",
  website: "solrentals.example",
  fleetSize: 40,
  years: 6,
  address: "1 Calle Luna, San Juan",
  state: "PR",
  country: "Puerto Rico",
  airportLocations: 1,
  localLocations: 2,
  info: "Line one\n<script>alert(1)</script>",
  consent: true,
};
const META = { idempotencyKey: "3f2b8c1e-1d2a-4c3b-9e8f-0a1b2c3d4e5f", locale: "es" as const, receivedAt: new Date("2026-10-08T12:00:00Z") };

const ok = () => new Response(JSON.stringify({ id: "msg_1" }), { status: 200 });

describe("deliveryConfigured / affiliateFormEnabled", () => {
  it("needs the email service and the team's inbox", () => {
    expect(deliveryConfigured({})).toBe(false);
    expect(deliveryConfigured({ ...ENV, AFFILIATE_INBOX: "" })).toBe(false);
    expect(deliveryConfigured({ ...ENV, AFFILIATE_INBOX: "not an address" })).toBe(false);
    expect(deliveryConfigured({ ...ENV, RESEND_API_KEY: "" })).toBe(false);
    expect(deliveryConfigured(ENV)).toBe(true);
  });

  it("shows the form only when switched on and deliverable", () => {
    expect(affiliateFormEnabled({ AFFILIATE_FORM: "on" })).toBe(false);
    expect(affiliateFormEnabled(ENV)).toBe(false);
    expect(affiliateFormEnabled({ ...ENV, AFFILIATE_FORM: "on" })).toBe(true);
  });
});

describe("deliverInquiry", () => {
  it("emails the team's inbox, replies go to the person, with the browser's key", async () => {
    const f = vi.fn(async (_url: string, _init: RequestInit) => ok());
    expect(await deliverInquiry(INQUIRY, META, ENV, f as unknown as typeof fetch)).toEqual({ ok: true });
    expect(f).toHaveBeenCalledTimes(1);
    const init = f.mock.calls[0][1];
    const body = JSON.parse(String(init.body));
    expect(body.to).toEqual(["affiliates1@advantage.com"]);
    expect(body.reply_to).toBe("ana@solrentals.example");
    expect(body.from).toBe(ENV.EMAIL_FROM);
    expect(body.subject).toBe("Affiliate inquiry: Sol <Rentals> & Co (Puerto Rico)");
    expect((init.headers as Record<string, string>)["Idempotency-Key"]).toBe(`affiliate-inquiry:${META.idempotencyKey}`);
    expect(body.text).toContain("haven't been verified");
    for (const s of ["Name: Ana Pérez", "Fleet size: 40", "Local market locations: 2", "Form language: Spanish", "Line one\n<script>"]) expect(body.text, s).toContain(s);
  });

  it("escapes every value in the HTML part", async () => {
    const f = vi.fn(async (_url: string, _init: RequestInit) => ok());
    await deliverInquiry(INQUIRY, META, ENV, f as unknown as typeof fetch);
    const html = JSON.parse(String(f.mock.calls[0][1].body)).html as string;
    expect(html).toContain("Sol &lt;Rentals&gt; &amp; Co");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).not.toContain("<script>");
    expect(html).toContain("Line one<br>&lt;script&gt;"); // line breaks Outlook keeps
  });

  it("never emails the person who wrote, and carries nothing per-request", async () => {
    const f = vi.fn(async (_url: string, _init: RequestInit) => ok());
    await deliverInquiry(INQUIRY, META, ENV, f as unknown as typeof fetch);
    const raw = String(f.mock.calls[0][1].body);
    const body = JSON.parse(raw);
    expect(body.to).not.toContain(INQUIRY.email);
    expect(body.cc ?? body.bcc).toBeUndefined();
    expect(raw).not.toContain("2026-10-08T12");
  });

  it("leaves out optional fields that are empty", async () => {
    const f = vi.fn(async (_url: string, _init: RequestInit) => ok());
    await deliverInquiry({ ...INQUIRY, website: undefined, info: "" }, META, ENV, f as unknown as typeof fetch);
    const text = JSON.parse(String(f.mock.calls[0][1].body)).text as string;
    expect(text).not.toContain("Website:");
    expect(text).not.toContain("Additional information:");
  });

  it("is not_configured without the inbox or the service, and sends nothing", async () => {
    const f = vi.fn();
    expect(await deliverInquiry(INQUIRY, META, { ...ENV, AFFILIATE_INBOX: undefined }, f as unknown as typeof fetch)).toEqual({ ok: false, reason: "not_configured" });
    expect(await deliverInquiry(INQUIRY, META, { ...ENV, EMAIL_FROM: "" }, f as unknown as typeof fetch)).toEqual({ ok: false, reason: "not_configured" });
    expect(f).not.toHaveBeenCalled();
  });

  it("maps a rejection, a key still in flight (409) and a network failure to failed", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const rejected = vi.fn(async () => new Response("{}", { status: 422 }));
    expect(await deliverInquiry(INQUIRY, META, ENV, rejected as unknown as typeof fetch)).toEqual({ ok: false, reason: "failed" });
    const reused = vi.fn(async () => new Response('{"name":"concurrent_idempotent_requests"}', { status: 409 }));
    expect(await deliverInquiry(INQUIRY, META, ENV, reused as unknown as typeof fetch)).toEqual({ ok: false, reason: "failed" });
    const down = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    expect(await deliverInquiry(INQUIRY, META, ENV, down as unknown as typeof fetch)).toEqual({ ok: false, reason: "failed" });
    expect(down).toHaveBeenCalledTimes(2); // one retry, same key
    quiet.mockRestore();
  });
});
