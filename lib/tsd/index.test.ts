import { describe, expect, it } from "vitest";
import { createTsd, offeredLocations } from "./index";
import { MOCK_CHAIN_CODE, MOCK_MASTER } from "./mock/data";
import { createMockTsd } from "./mock/server";

const liveEnv = {
  TSD_MODE: "live",
  TSD_SENDER_ID: "ADV01",
  TSD_CUSTOMER_NUMBER: MOCK_MASTER.customerNumber,
  TSD_PASSCODE: MOCK_MASTER.passcode,
  TSD_CHAIN_CODE: MOCK_CHAIN_CODE,
  TSD_COMPANY_NUMBER: "ADWEB",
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

  it("offers only locations open in TSD's hours", async () => {
    const mock = createMockTsd({ record: true });
    const tsd = createTsd(liveEnv, { transport: mock });
    // The mock chain lists TPA as Active but with no business hours, like live TPAADV.
    const ids = (await tsd.locations()).map((l) => l.id);
    expect(ids).toEqual(expect.arrayContaining(["MCO", "CUN"]));
    expect(ids).not.toContain("TPA");
    const q = { locationId: "TPA", pickup: { date: "2026-10-17", time: "10:00" }, dropoff: { date: "2026-10-20", time: "10:00" } } as const;
    await expect(tsd.client.searchRates(q)).rejects.toMatchObject({ kind: "location_unavailable" });
    // A one-way trip may not end at a closed location either.
    await expect(tsd.client.searchRates({ ...q, locationId: "MCO", returnLocationId: "TPA" })).rejects.toMatchObject({
      kind: "location_unavailable",
    });
    expect(mock.requests.some((r) => r.messageId === "REQRAT")).toBe(false);
  });

  it("live: offers only Advantage's active list, even for an open location TSD lists", async () => {
    const tsd = createTsd(liveEnv, { transport: createMockTsd() });
    // The mock's MIA is open, but Advantage's Miami is MIAADV: MIA isn't on their list.
    expect((await tsd.locations()).map((l) => l.id)).not.toContain("MIA");
    // In mock mode (no list) it shows.
    expect((await createTsd({}, { transport: createMockTsd() }).locations()).map((l) => l.id)).toContain("MIA");
  });

  it("remembers where the company number isn't set up, and never retries a bad rate code", async () => {
    const mock = createMockTsd({ record: true });
    const tsd = createTsd(liveEnv, { transport: mock });
    const trip = { pickup: { date: "2026-10-17", time: "10:00" }, dropoff: { date: "2026-10-20", time: "10:00" } } as const;
    await tsd.client.searchRates({ locationId: "CUN", ...trip });
    await tsd.client.searchRates({ locationId: "cun", ...trip });
    await tsd.client.searchRates({ locationId: "MCO", ...trip });
    const sent = mock.requests.filter((r) => r.messageId === "REQRAT").map((r) => r.payload.CompanyNumber);
    // CUN: tried once with ADWEB, then skipped for the hour; MCO still gets it.
    expect(sent).toEqual(["ADWEB", undefined, undefined, "ADWEB"]);
    // RATE CODE INVALID is the rate's fault, not the company number's: one call, no retry.
    await expect(tsd.client.estimateBill({ locationId: "MCO", ...trip, rateId: "999", classCode: "ECAR" })).rejects.toMatchObject({
      kind: "invalid_code",
    });
    expect(mock.requests.filter((r) => r.messageId === "REQBIL")).toHaveLength(1);
  });

  it("fails the refresh instead of offering nothing when no location looks open", async () => {
    const tsd = createTsd({ ...liveEnv, TSD_HIDDEN_LOCATIONS: "MCO,MIA,CUN" }, { transport: createMockTsd() });
    await expect(tsd.locations()).rejects.toThrow(/no open locations/);
  });

  it("keeps TSD_HIDDEN_LOCATIONS off the site even while TSD shows them open", async () => {
    // CUN is on Advantage's list and open in the mock: only the env list can hide it.
    const tsd = createTsd({ ...liveEnv, TSD_HIDDEN_LOCATIONS: " cun , XYZ" }, { transport: createMockTsd() });
    const ids = (await tsd.locations()).map((l) => l.id);
    expect(ids).toContain("MCO");
    expect(ids).not.toContain("CUN");
    expect(await tsd.directory.allows("CUN")).toBe(false);
  });

  it("falls back from Advantage's company number where a location doesn't have it, never from the customer's", async () => {
    const mock = createMockTsd({ record: true });
    const tsd = createTsd(liveEnv, { transport: mock });
    const q = { locationId: "CUN", pickup: { date: "2026-10-17", time: "10:00" }, dropoff: { date: "2026-10-20", time: "10:00" } } as const;
    // CUN has no ADWEB set up: TSD says "Company Not Found", so the search is retried without it.
    expect((await tsd.client.searchRates(q)).offers.length).toBeGreaterThan(0);
    const sent = mock.requests.filter((r) => r.messageId === "REQRAT").map((r) => r.payload.CompanyNumber);
    expect(sent).toEqual(["ADWEB", undefined]);
    // A code the customer typed is never dropped.
    await expect(tsd.client.searchRates({ ...q, locationId: "MCO", companyNumber: "NOPE" })).rejects.toMatchObject({ kind: "invalid_code" });
  });

  it("sends Advantage's company number on searches unless the customer gave one, never on its own on a booking", async () => {
    const mock = createMockTsd({ record: true });
    const tsd = createTsd(liveEnv, { transport: mock });
    const q = { locationId: "MCO", pickup: { date: "2026-10-17", time: "10:00" }, dropoff: { date: "2026-10-20", time: "10:00" } } as const;
    await tsd.client.searchRates(q);
    await tsd.client.searchRates({ ...q, companyNumber: "ACME01" });
    const sent = mock.requests.filter((r) => r.messageId === "REQRAT").map((r) => r.payload.CompanyNumber);
    expect(sent).toEqual(["ADWEB", "ACME01"]);
    const { offers } = await tsd.client.searchRates(q);
    await tsd.client.createReservation({
      ...q,
      rateId: offers[0].rateId,
      classCode: offers[0].classCode,
      renter: { firstName: "Test", lastName: "Renter", email: "test@example.com", phone: "5555550100" },
      termsAccepted: true,
    });
    expect(mock.requests.find((r) => r.messageId === "ADDREZ")!.payload.CompanyNumber).toBeUndefined();
  });

  it("still serves existing bookings at a location that has since closed", async () => {
    const tsd = createTsd(liveEnv, { transport: createMockTsd() });
    // WTP0000001 was booked at Tampa before it closed.
    expect(await tsd.directory.allows("TPA")).toBe(false);
    expect((await tsd.client.getReservation("WTP0000001", "TPA")).reservation.confirmation).toBe("WTP0000001");
    await tsd.client.cancelReservation("WTP0000001", "TPA");
    expect((await tsd.client.getReservation("WTP0000001", "TPA")).reservation.status).toBe("cancelled");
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

describe("offeredLocations", () => {
  const listed = () => createMockTsd();
  async function all() {
    // The mock's chain: MCO, MIA, CUN open; TPA Active with no hours.
    return createTsd({}, { transport: listed() }).client.listLocations();
  }
  const now = new Date("2026-10-01T12:00:00Z");

  it("with no list, offers every open location; never one without hours, even if listed", async () => {
    const locs = await all();
    expect(offeredLocations(locs, now).map((l) => l.id).sort()).toEqual(["CUN", "MCO", "MIA"]);
    expect(offeredLocations(locs, now, new Set(), new Set(["TPA", "MCO"])).map((l) => l.id)).toEqual(["MCO"]);
  });

  it("the hidden list wins over the allowed list; IDs match whatever their case", async () => {
    const locs = (await all()).map((l) => (l.id === "CUN" ? { ...l, id: "cun" } : l));
    const allowed = new Set(["MCO", "CUN"]);
    expect(offeredLocations(locs, now, new Set(), allowed).map((l) => l.id).sort()).toEqual(["MCO", "cun"]);
    expect(offeredLocations(locs, now, new Set(["MCO"]), allowed).map((l) => l.id)).toEqual(["cun"]);
  });
});
