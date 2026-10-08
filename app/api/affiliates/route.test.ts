import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { VALID } from "@/lib/affiliate/fixtures";
import { resetRateLimits } from "@/lib/api/rate-limit";

const bot = vi.hoisted(() => ({ verdict: "human" as "human" | "bot" | "unavailable" }));
vi.mock("@/lib/api/bot", () => ({ botCheck: async () => bot.verdict }));

// The switch and the provider are stubbed; the real ones are covered below and in delivery.
const delivery = vi.hoisted(() => ({ on: true, result: { ok: false, reason: "not_configured" } as { ok: boolean; reason?: string }, calls: [] as unknown[] }));
vi.mock("@/lib/affiliate/delivery", () => ({
  affiliateFormEnabled: () => delivery.on,
  deliverInquiry: async (...args: unknown[]) => {
    delivery.calls.push(args);
    return delivery.result;
  },
}));

import { POST } from "./route";

const KEY = "3b241101-e2bb-4255-8caf-4136c566a962";
let ip = 0;
const post = (body: unknown, opts: { key?: string; sameIp?: boolean } = {}) =>
  POST(
    new NextRequest("http://localhost/api/affiliates", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-real-ip": opts.sameIp ? "198.51.100.9" : `203.0.113.${++ip}`,
        "idempotency-key": opts.key ?? KEY,
        "x-lang": "es",
      },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

describe("POST /api/affiliates", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    resetRateLimits();
    bot.verdict = "human";
    delivery.on = true;
    delivery.result = { ok: false, reason: "not_configured" };
    delivery.calls = [];
  });

  it("doesn't exist until the form is switched on", async () => {
    delivery.on = false;
    expect((await post(VALID)).status).toBe(404);
  });

  it("works while online booking is off: it doesn't depend on the booking switch", async () => {
    vi.stubEnv("BOOKING_ENABLED", "false");
    delivery.result = { ok: true };
    expect((await post(VALID)).status).toBe(201);
  });

  it("hands a valid inquiry to delivery with the idempotency key and language", async () => {
    delivery.result = { ok: true };
    const res = await post(VALID);
    expect(res.status).toBe(201);
    expect(delivery.calls[0]).toMatchObject([{ name: "Ana Rivera", fleetSize: 45 }, { idempotencyKey: KEY, locale: "es" }]);
  });

  it("names the fields to fix, and requires an idempotency key", async () => {
    const res = await post({ ...VALID, email: "nope" });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "invalid_request", fields: ["email"] });
    expect((await post(VALID, { key: "not-a-uuid" })).status).toBe(400);
  });

  it("says so when there is no email service yet, and keeps nothing", async () => {
    const res = await post(VALID);
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "not_configured" });
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("says the send failed when the email service refuses it, so the form offers the email", async () => {
    delivery.result = { ok: false, reason: "failed" };
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await post(VALID);
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "failed" });
    quiet.mockRestore();
  });

  it("refuses bots, floods and oversized bodies", async () => {
    bot.verdict = "bot";
    expect((await post(VALID)).status).toBe(403);
    bot.verdict = "human";
    for (let i = 0; i < 5; i++) await post(VALID, { sameIp: true });
    expect((await post(VALID, { sameIp: true })).status).toBe(429);
    expect((await post(JSON.stringify({ ...VALID, info: "x".repeat(9000) }))).status).toBe(413);
  });
});
