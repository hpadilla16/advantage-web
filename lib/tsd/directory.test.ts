import { describe, expect, it, vi } from "vitest";
import { createDirectory } from "./directory";

const master = { customerNumber: "M", passcode: "m" };
const mco = { locationId: "MCO", customer: { customerNumber: "1", passcode: "p" } };
const mia = { locationId: "MIA", customer: { customerNumber: "2", passcode: "q" } };

describe("credential directory", () => {
  it("uses the master account when there is no chain", async () => {
    const d = createDirectory({ master });
    expect(await d.forLocation("MCO")).toBe(master);
  });

  it("loads the chain once, caches it, and refreshes after the TTL", async () => {
    let t = 0;
    const loadChain = vi.fn(async () => [{ ...mco, locationId: "mco" }]);
    const d = createDirectory({ master, loadChain, ttlMs: 1000, now: () => t });
    const [a, b] = await Promise.all([d.forLocation("MCO"), d.forLocation("MCO")]);
    expect(a.customerNumber).toBe("1");
    expect(b).toBe(a);
    expect(loadChain).toHaveBeenCalledTimes(1);
    t = 2000;
    await d.forLocation("MCO");
    expect(loadChain).toHaveBeenCalledTimes(2);
  });

  it("says which locations are offered, but still resolves any chain account for existing bookings", async () => {
    const d = createDirectory({ master, loadChain: async () => [mco, mia], allow: (id) => id === "MCO" });
    expect(await d.allows("mco")).toBe(true);
    expect(await d.allows("MIA")).toBe(false);
    // A booking made at MIA before it left the fleet master must stay reachable.
    expect((await d.forLocation("MIA")).customerNumber).toBe("2");
    expect(await createDirectory({ master }).allows("ANY")).toBe(true);
  });

  it("never falls back to the master account for an unknown location", async () => {
    const d = createDirectory({ master, loadChain: async () => [mco] });
    await expect(d.forLocation("ZZZ")).rejects.toMatchObject({ kind: "location_unavailable" });
  });

  it("refreshes once when a location is missing (a new affiliate), rate-limited", async () => {
    let t = 0;
    const loadChain = vi.fn().mockResolvedValueOnce([mco]).mockResolvedValue([mco, mia]);
    const d = createDirectory({ master, loadChain, missRefreshMs: 100, now: () => t });
    await d.forLocation("MCO");
    // Within the gap: no extra load, still unknown.
    await expect(d.forLocation("MIA")).rejects.toMatchObject({ kind: "location_unavailable" });
    expect(loadChain).toHaveBeenCalledTimes(1);
    t = 200;
    expect((await d.forLocation("MIA")).customerNumber).toBe("2");
    expect(loadChain).toHaveBeenCalledTimes(2);
  });

  it("keeps serving the last good list when a refresh fails", async () => {
    let t = 0;
    const onStale = vi.fn();
    const loadChain = vi.fn().mockResolvedValueOnce([mco]).mockRejectedValue(new Error("down"));
    const d = createDirectory({ master, loadChain, ttlMs: 1000, now: () => t, onStale });
    await d.forLocation("MCO");
    t = 5000;
    expect((await d.forLocation("MCO")).customerNumber).toBe("1");
    expect(onStale).toHaveBeenCalled();
  });

  it("backs off after a failed refresh instead of retrying on every request", async () => {
    let t = 0;
    const loadChain = vi.fn().mockResolvedValueOnce([mco]).mockRejectedValue(new Error("down"));
    const d = createDirectory({ master, loadChain, ttlMs: 1000, missRefreshMs: 100, now: () => t });
    await d.forLocation("MCO");
    t = 5000;
    await d.forLocation("MCO"); // refresh fails, stale served
    await d.forLocation("MCO");
    await d.forLocation("MCO");
    expect(loadChain).toHaveBeenCalledTimes(2);
    t = 5200; // past the back-off
    await d.forLocation("MCO");
    expect(loadChain).toHaveBeenCalledTimes(3);
  });

  it("fails when the very first load fails, then recovers", async () => {
    const loadChain = vi.fn().mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce([mco]);
    const d = createDirectory({ master, loadChain });
    await expect(d.forLocation("MCO")).rejects.toThrow("down");
    expect((await d.forLocation("MCO")).customerNumber).toBe("1");
  });

  it("doesn't refresh on every unknown location during an outage", async () => {
    let t = 0;
    const loadChain = vi.fn().mockResolvedValueOnce([mco]).mockRejectedValue(new Error("down"));
    const d = createDirectory({ master, loadChain, ttlMs: 1000, missRefreshMs: 100, now: () => t });
    await d.forLocation("MCO");
    t = 5000;
    for (let i = 0; i < 5; i++) await expect(d.forLocation("ZZZ")).rejects.toMatchObject({ kind: "location_unavailable" });
    expect(loadChain).toHaveBeenCalledTimes(2);
  });

  it("resolves confirmation prefixes, longest first", () => {
    const d = createDirectory({ master, prefixes: { WFL: "FLL", WFLX: "MIA", wmc: "MCO" } });
    expect(d.locationForConfirmation("WFL0000916")).toBe("FLL");
    expect(d.locationForConfirmation("wflx000001")).toBe("MIA");
    expect(d.locationForConfirmation(" WMC0000001 ")).toBe("MCO");
    expect(d.locationForConfirmation("ZZZ0000001")).toBeUndefined();
  });
});
