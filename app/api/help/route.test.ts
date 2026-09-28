import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import type { HelpPayload } from "@/lib/help/types";

const next = vi.hoisted(() => ({ payload: undefined as HelpPayload | undefined }));
vi.mock("@/lib/help", () => ({ helpFor: async () => next.payload }));

import { GET } from "./route";

const get = (qs: string) => GET(new NextRequest(`http://localhost/api/help?${qs}`));
const OK: HelpPayload = { locations: [{ id: "SJU", label: "San Juan Airport (SJU)" }] };

describe("GET /api/help", () => {
  it("rejects an unknown language or a malformed code", async () => {
    expect((await get("lang=fr")).status).toBe(400);
    expect((await get("lang=en&location=SJ%3BU")).status).toBe(400);
  });

  it("serves a good payload with the CDN cache", async () => {
    next.payload = OK;
    const res = await get("lang=en");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toMatch(/s-maxage=300/);
  });

  it("never lets the CDN keep an outage: empty picker or unloadable answers", async () => {
    next.payload = { locations: [] };
    expect((await get("lang=en")).headers.get("cache-control")).toBe("no-store");
    next.payload = { ...OK, location: { id: "SJU", name: "San Juan Airport", meta: "", termsHref: "" }, answers: null };
    expect((await get("lang=en&location=SJU")).headers.get("cache-control")).toBe("no-store");
  });
});
