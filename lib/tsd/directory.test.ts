import { describe, expect, it, vi } from "vitest";
import { createDirectory } from "./directory";

const master = { customerNumber: "M", passcode: "m" };

describe("credential directory", () => {
  it("uses the master account when there is no chain", async () => {
    const d = createDirectory({ master });
    expect(await d.forLocation("MCO")).toBe(master);
  });

  it("loads the chain once, caches it, and refreshes after the TTL", async () => {
    let t = 0;
    const loadChain = vi.fn(async () => [{ locationId: "mco", customer: { customerNumber: "1", passcode: "p" } }]);
    const d = createDirectory({ master, loadChain, ttlMs: 1000, now: () => t });
    const [a, b] = await Promise.all([d.forLocation("MCO"), d.forLocation("MCO")]);
    expect(a.customerNumber).toBe("1");
    expect(b).toBe(a);
    expect(loadChain).toHaveBeenCalledTimes(1);
    t = 2000;
    await d.forLocation("MCO");
    expect(loadChain).toHaveBeenCalledTimes(2);
  });

  it("retries the chain load after a failure", async () => {
    const loadChain = vi
      .fn()
      .mockRejectedValueOnce(new Error("down"))
      .mockResolvedValueOnce([{ locationId: "MCO", customer: { customerNumber: "1", passcode: "p" } }]);
    const d = createDirectory({ master, loadChain });
    await expect(d.forLocation("MCO")).rejects.toThrow("down");
    expect((await d.forLocation("MCO")).customerNumber).toBe("1");
  });

  it("resolves confirmation prefixes, longest first", () => {
    const d = createDirectory({ master, prefixes: { WFL: "FLL", WFLX: "MIA", wmc: "MCO" } });
    expect(d.locationForConfirmation("WFL0000916")).toBe("FLL");
    expect(d.locationForConfirmation("wflx000001")).toBe("MIA");
    expect(d.locationForConfirmation(" WMC0000001 ")).toBe("MCO");
    expect(d.locationForConfirmation("ZZZ0000001")).toBeUndefined();
  });
});
