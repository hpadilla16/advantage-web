import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as locations } from "../locations/route";
import { GET as rates } from "./route";

const verdict = vi.hoisted(() => ({ value: "human" as "human" | "bot" | "unavailable" }));
vi.mock("@/lib/api/bot", () => ({ botCheck: async () => verdict.value }));

const trip = "pickupDate=2026-10-17&pickupTime=10:00&dropoffDate=2026-10-20&dropoffTime=10:00";
const get = (qs: string) => rates(new NextRequest(`http://localhost/api/rates?${qs}`));

describe("GET /api/rates (mock TSD)", () => {
  afterEach(() => {
    verdict.value = "human";
  });

  it("refuses bots before searching TSD", async () => {
    verdict.value = "bot";
    const res = await get(`location=MCO&${trip}`);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "bot" });
    verdict.value = "unavailable";
    expect((await get(`location=MCO&${trip}`)).status).toBe(503);
  });

  it("returns offers with a pay-at-pickup estimate and nothing internal", async () => {
    const res = await get(`location=MCO&${trip}`);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = await res.json();
    expect(body.offers).toHaveLength(9);
    const versa = body.offers.find((o: { classCode: string }) => o.classCode === "ECAR");
    expect(versa.estimate).toMatchObject({ payAt: "pickup", locationCharges: "known", complete: true, reconciled: true });
    expect(versa.estimate.lines.some((l: { source: string }) => l.source === "location")).toBe(true);
    expect(versa).not.toHaveProperty("pricing");
    expect(versa).not.toHaveProperty("prepaid");
  });

  it("uses TSD's bill as the estimate where the location has no charge sheet", async () => {
    const body = await (await get(`location=MIA&${trip}`)).json();
    expect(body.offers[0].estimate.locationCharges).toBe("tsd");
  });

  it("rejects bad input with field names only", async () => {
    for (const qs of [
      `location=MC%3CO&${trip}`,
      "location=MCO&pickupDate=2026-02-30&pickupTime=10:00&dropoffDate=2026-10-20&dropoffTime=10:00",
      "location=MCO&pickupDate=2026-10-20&pickupTime=10:00&dropoffDate=2026-10-17&dropoffTime=10:00",
      `location=MCO&${trip}&discountCode=%3C%2FDiscountCode%3E`,
      "",
    ]) {
      const res = await get(qs);
      expect(res.status).toBe(400);
      expect((await res.json()).error).toBe("invalid_request");
    }
  });

  it("maps TSD rejections to short codes, never TSD's own text", async () => {
    const closed = await get("location=MCO&pickupDate=2026-10-17&pickupTime=05:00&dropoffDate=2026-10-20&dropoffTime=10:00");
    expect(closed.status).toBe(422);
    const text = await closed.text();
    expect(JSON.parse(text)).toEqual({ error: "closed" });
    expect(text).not.toMatch(/CLOSED ON/);
    expect(await (await get(`location=ZZZ&${trip}`)).json()).toEqual({ error: "location_unavailable" });
    expect(await (await get(`location=MCO&returnLocation=CUN&${trip}`)).json()).toEqual({ error: "one_way_not_allowed" });
  });
});

describe("GET /api/locations (mock TSD)", () => {
  it("lists active locations without any account data", async () => {
    const res = await locations();
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(JSON.parse(text).locations.map((l: { id: string }) => l.id)).toEqual(["MCO", "MIA", "CUN"]);
    expect(text).not.toMatch(/41001|mock-mco|mock-master|Passcode|RentalLocationTSD/);
    // The mock sends a location email, as live TSD does; it must never come out (Advantage, 2026-09-29).
    expect(text).not.toContain("@");
    expect(text).not.toMatch(/confirmMessage/);
  });
});
