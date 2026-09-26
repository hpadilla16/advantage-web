import { beforeEach, describe, expect, it, vi } from "vitest";

const check = vi.hoisted(() => vi.fn());
vi.mock("botid/server", () => ({ checkBotId: check }));

import { botCheck } from "./bot";

describe("botCheck", () => {
  beforeEach(() => check.mockReset());

  it("passes off Vercel without asking (local and test builds run on mock TSD)", async () => {
    expect(await botCheck({})).toBe("human");
    expect(check).not.toHaveBeenCalled();
  });

  it("refuses live bookings off Vercel, where there is no check to run", async () => {
    expect(await botCheck({ TSD_MODE: "live" })).toBe("unavailable");
    expect(check).not.toHaveBeenCalled();
  });

  it("uses BotID's verdict on Vercel", async () => {
    check.mockResolvedValueOnce({ isBot: true, isHuman: false, isVerifiedBot: false, bypassed: false });
    expect(await botCheck({ VERCEL: "1" })).toBe("bot");
    check.mockResolvedValueOnce({ isBot: false, isHuman: true, isVerifiedBot: false, bypassed: false });
    expect(await botCheck({ VERCEL: "1" })).toBe("human");
  });

  it("refuses when the check itself fails", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    check.mockRejectedValueOnce(new Error("VERCEL_OIDC_TOKEN is not set"));
    expect(await botCheck({ VERCEL: "1" })).toBe("unavailable");
    expect(err).toHaveBeenCalledOnce();
    err.mockRestore();
  });
});
