import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetRateLimits } from "@/lib/api/rate-limit";
import { POST } from "./route";

const verdict = vi.hoisted(() => ({ value: "human" as "human" | "bot" | "unavailable" }));
vi.mock("@/lib/api/bot", () => ({ botCheck: async () => verdict.value }));

const search = { location: "MCO", pickupDate: "2026-10-17", pickupTime: "10:00", dropoffDate: "2026-10-20", dropoffTime: "10:00" };
let n = 0;
/** A fresh driver each time, so the mock's duplicate check doesn't interfere. */
const booking = (over: Record<string, unknown> = {}) => ({
  search,
  rateId: "100001",
  classCode: "CCAR",
  renter: { firstName: "Ana", lastName: "Rivera", email: `ana${++n}@example.com`, phone: "407-555-0100" },
  termsAccepted: true,
  ...over,
});
const post = (body: unknown, ip = "203.0.113.7") =>
  POST(
    new NextRequest("http://localhost/api/bookings", {
      method: "POST",
      headers: { "content-type": "application/json", "x-real-ip": ip },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

describe("POST /api/bookings (mock TSD)", () => {
  beforeEach(() => {
    resetRateLimits();
    verdict.value = "human";
  });
  afterEach(() => vi.unstubAllEnvs());

  it("books and returns only the confirmation number", async () => {
    const res = await post(booking());
    expect(res.status).toBe(201);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = await res.json();
    expect(Object.keys(body)).toEqual(["confirmation"]);
    expect(body.confirmation).toMatch(/^WMC\d{7}$/);
  });

  it("is a 404 while booking is switched off", async () => {
    vi.stubEnv("BOOKING_ENABLED", "false");
    expect((await post(booking())).status).toBe(404);
  });

  it("is off on the live site unless explicitly switched on", async () => {
    vi.stubEnv("TSD_MODE", "live");
    vi.stubEnv("BOOKING_ENABLED", "");
    const res = await post(booking());
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "not_found" });
  });

  it("refuses bots, and fails closed when the check can't run", async () => {
    verdict.value = "bot";
    expect((await post(booking())).status).toBe(403);
    verdict.value = "unavailable";
    expect((await post(booking())).status).toBe(503);
  });

  it("rejects bad input with field names only", async () => {
    const res = await post(booking({ termsAccepted: false, renter: { firstName: "<x>" } }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("invalid_request");
    expect(body.fields).toEqual(expect.arrayContaining(["termsAccepted", "renter.firstName"]));
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect((await post("{not json", "203.0.113.8")).status).toBe(400);
    expect((await post("x".repeat(9000), "203.0.113.9")).status).toBe(413);
  });

  it("maps a duplicate to 409 and a TSD rejection to its short code", async () => {
    const same = booking();
    expect((await post(same)).status).toBe(201);
    const dup = await post(same);
    expect(dup.status).toBe(409);
    expect(await dup.json()).toEqual({ error: "duplicate" });
    const closed = await post(booking({ search: { ...search, pickupTime: "05:00" } }), "198.51.100.1");
    expect(closed.status).toBe(422);
    const text = await closed.text();
    expect(JSON.parse(text)).toEqual({ error: "closed" });
    expect(text).not.toMatch(/CLOSED ON/);
    expect(await (await post(booking({ search: { ...search, location: "TPA" } }), "198.51.100.1")).json()).toEqual({
      error: "location_unavailable",
    });
  });

  it("limits attempts per IP", async () => {
    const codes: number[] = [];
    for (let i = 0; i < 9; i++) codes.push((await post(booking({ termsAccepted: false }), "192.0.2.50")).status);
    expect(codes.slice(0, 8).every((c) => c === 400)).toBe(true);
    expect(codes[8]).toBe(429);
    expect((await post(booking(), "192.0.2.51")).status).toBe(201);
  });
});
