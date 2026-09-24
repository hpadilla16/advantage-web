import { describe, expect, it } from "vitest";
import { createTsd } from "./index";
import { MOCK_CHAIN_CODE, MOCK_MASTER } from "./mock/data";
import { createMockTsd } from "./mock/server";

const liveEnv = {
  TSD_MODE: "live",
  TSD_SENDER_ID: "ADV01",
  TSD_CUSTOMER_NUMBER: MOCK_MASTER.customerNumber,
  TSD_PASSCODE: MOCK_MASTER.passcode,
  TSD_CHAIN_CODE: MOCK_CHAIN_CODE,
};

describe("createTsd", () => {
  it("in live mode ignores sample content and the mock's confirmation prefixes", () => {
    const tsd = createTsd(liveEnv, { transport: createMockTsd() });
    expect(tsd.mode).toBe("live");
    // WMC/WCU come from sample content, WMI from the mock: none may route a live lookup.
    for (const conf of ["WMC0000001", "WCU0000001", "WMI0000001"]) {
      expect(tsd.directory.locationForConfirmation(conf)).toBeUndefined();
    }
  });

  it("in live mode resolves each location's account through the chain", async () => {
    const mock = createMockTsd({ record: true });
    const tsd = createTsd(liveEnv, { transport: mock });
    await tsd.client.searchRates({
      locationId: "CUN",
      pickup: { date: "2026-10-17", time: "10:00" },
      dropoff: { date: "2026-10-20", time: "10:00" },
    });
    expect(mock.requests.find((r) => r.messageId === "REQRAT")!.customerNumber).toBe("41003");
  });

  it("refuses live mode without a chain code", () => {
    const { TSD_CHAIN_CODE: _omit, ...noChain } = liveEnv;
    void _omit;
    expect(() => createTsd(noChain, { transport: createMockTsd() })).toThrow(/TSD_CHAIN_CODE/);
  });

  it("in mock mode routes the demo bookings", () => {
    const tsd = createTsd({}, {});
    expect(tsd.mode).toBe("mock");
    expect(tsd.directory.locationForConfirmation("WMC0000001")).toBe("MCO");
    expect(tsd.directory.locationForConfirmation("WMI0000001")).toBe("MIA");
  });

  it("caches the location list", async () => {
    const mock = createMockTsd({ record: true });
    const tsd = createTsd({}, { transport: mock });
    await tsd.locations();
    await tsd.locations();
    expect(mock.requests.filter((r) => r.messageId === "REQLOC" && !r.payload.RentalLocationID)).toHaveLength(1);
  });
});
