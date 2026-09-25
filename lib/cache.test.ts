import { describe, expect, it, vi } from "vitest";
import { ttlCache } from "./cache";

const tick = () => new Promise((r) => setTimeout(r, 0));

describe("ttlCache", () => {
  it("serves fresh values from memory and shares one load between concurrent callers", async () => {
    const load = vi.fn(async (k: string) => `v:${k}`);
    const get = ttlCache(load, { ttlMs: 1000, now: () => 0 });
    expect(await Promise.all([get("a"), get("a")])).toEqual(["v:a", "v:a"]);
    expect(await get("a")).toBe("v:a");
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("serves the stale value immediately and refreshes in the background", async () => {
    let t = 0;
    let n = 0;
    const get = ttlCache(async () => ++n, { ttlMs: 100, now: () => t });
    expect(await get("x")).toBe(1);
    t = 200;
    expect(await get("x")).toBe(1); // stale, no waiting
    await tick();
    expect(await get("x")).toBe(2); // refreshed
  });

  it("keeps the last good value through failures, with a cooldown", async () => {
    let t = 0;
    const onStaleError = vi.fn();
    const load = vi.fn().mockResolvedValueOnce("good").mockRejectedValue(new Error("down"));
    const get = ttlCache(load, { ttlMs: 100, failCooldownMs: 1000, now: () => t, onStaleError });
    await get("x");
    t = 200;
    expect(await get("x")).toBe("good");
    await tick();
    expect(onStaleError).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 5; i++) expect(await get("x")).toBe("good");
    await tick();
    expect(load).toHaveBeenCalledTimes(2); // no retries during the cooldown
    t = 1300;
    await get("x");
    await tick();
    expect(load).toHaveBeenCalledTimes(3);
  });

  it("doesn't cache a failed first load, and cools down before retrying it", async () => {
    let t = 0;
    const load = vi.fn().mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce("ok");
    const get = ttlCache(load, { ttlMs: 100, failCooldownMs: 1000, now: () => t });
    await expect(get("x")).rejects.toThrow("down");
    await expect(get("x")).rejects.toThrow(/cooling down/);
    expect(load).toHaveBeenCalledTimes(1);
    t = 1500;
    expect(await get("x")).toBe("ok");
  });
});
