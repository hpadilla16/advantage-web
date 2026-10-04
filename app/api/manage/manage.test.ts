import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetRateLimits } from "@/lib/api/rate-limit";
import { POST as cancel } from "./cancel/route";
import { POST as lookup } from "./lookup/route";

const verdict = vi.hoisted(() => ({ value: "human" as "human" | "bot" | "unavailable" }));
vi.mock("@/lib/api/bot", () => ({ botCheck: async () => verdict.value }));

let ip = 0;
const call = (route: typeof lookup, body: unknown, from = `198.51.100.${++ip}`) =>
  route(
    new NextRequest("http://localhost/api/manage", {
      method: "POST",
      headers: { "content-type": "application/json", "x-real-ip": from },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

// Mock TSD demo bookings: WMC0000001 active, …02 picked up, …03 an unknown status; renter Rivera.
describe("POST /api/manage/lookup (mock TSD)", () => {
  beforeEach(() => {
    resetRateLimits();
    verdict.value = "human";
  });
  afterEach(() => vi.unstubAllEnvs());

  it("finds a booking by confirmation + last name and returns only safe fields", async () => {
    const res = await call(lookup, { confirmation: "wmc0000001", lastName: " RIVERA " });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const text = await res.text();
    const body = JSON.parse(text);
    expect(body).toMatchObject({
      status: "found",
      reservation: { confirmation: "WMC0000001", status: "active", locationId: "MCO", driver: "Ana R.", thirdParty: false, cancellable: true },
    });
    // Card, DOB, licence, insurance and the full last name never leave the server.
    expect(text).not.toMatch(/4111|1980|R123|POL-|Rivera|Main St|ana\.rivera/i);
    // Nor the operator's email (the mock sends one, as live TSD does).
    expect(text).not.toContain("@");
  });

  it("says nothing more than 'not found' for a wrong name or number", async () => {
    for (const body of [
      { confirmation: "WMC0000001", lastName: "Rivers" },
      { confirmation: "WMC0009999", lastName: "Rivera" },
    ]) {
      expect(await (await call(lookup, body)).json()).toEqual({ status: "not-found" });
    }
  });

  it("caps attempts per confirmation number across IPs", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const codes: number[] = [];
    for (let i = 0; i < 9; i++) codes.push((await call(lookup, { confirmation: "WMC0000003", lastName: `Guess${i}` })).status);
    warn.mockRestore();
    expect(codes.slice(0, 8).every((c) => c === 200)).toBe(true);
    expect(codes[8]).toBe(429);
  });

  it("asks for the location when the confirmation prefix is unknown", async () => {
    expect(await (await call(lookup, { confirmation: "ZZZ0000001", lastName: "Rivera" })).json()).toEqual({ status: "need-location" });
  });

  it("finds a booking by its prefix even when the customer chose another location", async () => {
    const body = await (await call(lookup, { confirmation: "WMC0000001", lastName: "Rivera", location: "FLL" })).json();
    expect(body).toMatchObject({ status: "found", reservation: { confirmation: "WMC0000001", locationId: "MCO" } });
  });

  it("is off with booking, and refuses bots", async () => {
    vi.stubEnv("TSD_MODE", "live");
    vi.stubEnv("BOOKING_ENABLED", "");
    expect((await call(lookup, { confirmation: "WMC0000001", lastName: "Rivera" })).status).toBe(404);
    vi.unstubAllEnvs();
    verdict.value = "bot";
    expect((await call(lookup, { confirmation: "WMC0000001", lastName: "Rivera" })).status).toBe(403);
  });

  it("rejects malformed input and limits guessing per IP", async () => {
    expect((await call(lookup, { confirmation: "<x>", lastName: "Rivera" })).status).toBe(400);
    const codes: number[] = [];
    for (let i = 0; i < 11; i++) codes.push((await call(lookup, { confirmation: `WMC000${1000 + i}`, lastName: "X" }, "192.0.2.9")).status);
    expect(codes.slice(0, 10).every((c) => c === 200)).toBe(true);
    expect(codes[10]).toBe(429);
  });
});

describe("POST /api/manage/cancel (mock TSD)", () => {
  beforeEach(() => {
    resetRateLimits();
    verdict.value = "human";
  });

  it("cancels only with the right last name, then reports it already cancelled", async () => {
    expect(await (await call(cancel, { confirmation: "WMC0000001", lastName: "Smith" })).json()).toEqual({ status: "not-found" });
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    expect(await (await call(cancel, { confirmation: "WMC0000001", lastName: "Rivera" })).json()).toEqual({ status: "cancelled" });
    expect(info.mock.calls.some(([l]) => /"outcome":"cancelled"/.test(String(l)) && !/Rivera/.test(String(l)))).toBe(true);
    info.mockRestore();
    expect(await (await call(cancel, { confirmation: "WMC0000001", lastName: "Rivera" })).json()).toEqual({ status: "already-cancelled" });
    const found = await (await call(lookup, { confirmation: "WMC0000001", lastName: "Rivera" })).json();
    expect(found.reservation.status).toBe("cancelled");
  });

  it("won't cancel a booking with a card on file, and says so in the lookup", async () => {
    const found = await (await call(lookup, { confirmation: "WMC0000004", lastName: "Rivera" })).json();
    expect(found.reservation.cancellable).toBe(false);
    expect(JSON.stringify(found)).not.toMatch(/4111|1228|CardAuth|PaymentDetail/);
    expect(await (await call(cancel, { confirmation: "WMC0000004", lastName: "Rivera" })).json()).toEqual({ status: "contact-location" });
  });

  it("won't cancel a rental that has started or has a status it doesn't know", async () => {
    // WMC0000002: picked up (TSD refuses). WMC0000003: status OPEN, not changeable online.
    expect(await (await call(cancel, { confirmation: "WMC0000002", lastName: "Rivera" })).json()).toEqual({ status: "in-progress" });
    expect(await (await call(cancel, { confirmation: "WMC0000003", lastName: "Rivera" })).json()).toEqual({ status: "contact-location" });
  });

  it("allows few cancel attempts per IP", async () => {
    const codes: number[] = [];
    for (let i = 0; i < 6; i++) codes.push((await call(cancel, { confirmation: "WMC0009999", lastName: "X" }, "192.0.2.10")).status);
    expect(codes[5]).toBe(429);
  });
});
