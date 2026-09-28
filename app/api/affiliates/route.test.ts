import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resetRateLimits } from "@/lib/api/rate-limit";
import { VALID } from "@/lib/affiliate/fixtures";

vi.mock("@/lib/api/bot", () => ({ botCheck: async () => "human" }));

import { POST } from "./route";

let ip = 0;
const post = (body: unknown) =>
  POST(
    new NextRequest("http://localhost/api/affiliates", {
      method: "POST",
      headers: { "content-type": "application/json", "x-real-ip": `203.0.113.${++ip}` },
      body: JSON.stringify(body),
    }),
  );

describe("POST /api/affiliates", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    resetRateLimits();
  });

  it("doesn't exist until the form is switched on", async () => {
    expect((await post(VALID)).status).toBe(404);
  });

  it("names the fields to fix", async () => {
    vi.stubEnv("AFFILIATE_FORM", "on");
    const res = await post({ ...VALID, email: "nope" });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "invalid_request", fields: ["email"] });
  });

  it("says so when there is no email service yet, and keeps nothing", async () => {
    vi.stubEnv("AFFILIATE_FORM", "on");
    const res = await post(VALID);
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "not_configured" });
    expect(res.headers.get("cache-control")).toBe("no-store");
  });
});
