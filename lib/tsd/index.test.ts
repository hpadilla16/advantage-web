import { describe, expect, it, vi } from "vitest";
import { createTsd, offeredLocations } from "./index";
import { bookingRequestSchema, createBooking } from "@/lib/booking/create";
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
      locationId: "MCO",
      pickup: { date: "2026-10-17", time: "10:00" },
      dropoff: { date: "2026-10-20", time: "10:00" },
    });
    expect(mock.requests.find((r) => r.messageId === "REQRAT")!.customerNumber).toBe("41001");
  });

  it("offers only locations open in TSD's hours", async () => {
    const mock = createMockTsd({ record: true });
    const tsd = createTsd(liveEnv, { transport: mock });
    // The mock chain lists TPA as Active but with no business hours, like live TPAADV.
    const ids = (await tsd.locations()).map((l) => l.id);
    expect(ids).toContain("MCO");
    expect(ids).not.toContain("TPA");
    const q = { locationId: "TPA", pickup: { date: "2026-10-17", time: "10:00" }, dropoff: { date: "2026-10-20", time: "10:00" } } as const;
    await expect(tsd.client.searchRates(q)).rejects.toMatchObject({ kind: "location_unavailable" });
    // A one-way trip may not end at a closed location either.
    await expect(tsd.client.searchRates({ ...q, locationId: "MCO", returnLocationId: "TPA" })).rejects.toMatchObject({
      kind: "location_unavailable",
    });
    expect(mock.requests.some((r) => r.messageId === "REQRAT" && r.payload.ReturnLocationID === "TPA")).toBe(false);
  });

  it("live: offers only Advantage's active list, even for an open location TSD lists", async () => {
    const tsd = createTsd(liveEnv, { transport: createMockTsd() });
    // The mock's MIA is open, but Advantage's Miami is MIAADV: MIA isn't on their list.
    expect((await tsd.locations()).map((l) => l.id)).not.toContain("MIA");
    // In mock mode (no list) it shows.
    expect((await createTsd({}, { transport: createMockTsd() }).locations()).map((l) => l.id)).toContain("MIA");
  });

  it("hides an office that rejects ADWEB even when a renter supplies another company number", async () => {
    const mock = createMockTsd({ record: true });
    const tsd = createTsd({ ...liveEnv, TSD_COMPANY_NUMBER: "" }, { transport: mock });
    const trip = { locationId: "CUN", pickup: { date: "2027-02-01", time: "10:00" }, dropoff: { date: "2027-02-04", time: "10:00" } };
    expect((await tsd.locations()).map(l => l.id)).toEqual(["MCO"]);
    expect((await tsd.locationsForManage()).map(l => l.id)).toContain("CUN");
    await expect(tsd.client.searchRates({ ...trip, companyNumber: "ACME01" })).rejects.toMatchObject({ kind: "location_unavailable" });
    await expect(tsd.client.searchRates({ ...trip, locationId: "MCO", returnLocationId: "CUN" })).rejects.toMatchObject({ kind: "location_unavailable" });
    await expect(tsd.client.estimateBill({ ...trip, rateId: "1", classCode: "ECAR" })).rejects.toMatchObject({ kind: "location_unavailable" });
    expect(mock.requests.filter(r => r.payload.RentalLocationID === "CUN" && r.messageId === "REQRAT").map(r => r.payload.CompanyNumber)).toEqual(["ADWEB", "ADWEB"]);
    expect(mock.requests.some(r => r.messageId === "REQBIL")).toBe(false);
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

  it("rechecks a previously quoted office before booking, and relists it after ADWEB is restored", async () => {
    const mock = createMockTsd({ record: true });
    let rejectCompany = false;
    const original = mock.send.bind(mock);
    vi.spyOn(mock, "send").mockImplementation(async (xml, meta) => {
      if (rejectCompany && meta.messageId === "REQRAT" && meta.locationId === "MCO") {
        return "<TRNXML><Message><MessageID>RSPERR</MessageID><MessageDescription>ERROR: Company Not Active</MessageDescription></Message></TRNXML>";
      }
      return original(xml, meta);
    });
    const tsd = createTsd(liveEnv, { transport: mock });
    const req = bookingRequestSchema.parse({
      search: { location: "MCO", pickupDate: "2027-02-01", pickupTime: "10:00", dropoffDate: "2027-02-04", dropoffTime: "10:00" },
      rateId: "100001", classCode: "CCAR", renter: { firstName: "Test", lastName: "Renter", email: "test@example.com", phone: "5555550100" },
      termsAccepted: true,
    });
    expect((await tsd.locations()).map(l => l.id)).toEqual(["MCO"]);
    rejectCompany = true;
    await expect(createBooking(tsd, req)).rejects.toMatchObject({ kind: "location_unavailable" });
    expect(mock.requests.some(r => r.messageId === "ADDREZ")).toBe(false);
    expect(await tsd.locations()).toEqual([]);
    rejectCompany = false;
    vi.useFakeTimers();
    try {
      vi.setSystemTime(Date.now() + 301_000);
      expect((await tsd.locations()).map(l => l.id)).toEqual(["MCO"]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps an office listed when a website rate check is sold out", async () => {
    const mock = createMockTsd();
    const original = mock.send.bind(mock);
    vi.spyOn(mock, "send").mockImplementation((xml, meta) => meta.messageId === "REQRAT" && meta.locationId === "MCO"
      ? Promise.resolve("<TRNXML><Message><MessageID>RSPERR</MessageID><MessageDescription>REQRAT - No rates found.</MessageDescription></Message></TRNXML>")
      : original(xml, meta));
    const tsd = createTsd(liveEnv, { transport: mock });
    expect((await tsd.locations()).map(l => l.id)).toEqual(["MCO"]);
  });

  it("keeps bad customer codes separate from an office's website eligibility", async () => {
    const tsd = createTsd(liveEnv, { transport: createMockTsd() });
    const q = { locationId: "MCO", pickup: { date: "2027-02-01", time: "10:00" }, dropoff: { date: "2027-02-04", time: "10:00" } };
    await expect(tsd.client.searchRates({ ...q, companyNumber: "NOPE" })).rejects.toMatchObject({ kind: "invalid_code" });
    expect(await tsd.directory.allows("MCO")).toBe(true);
  });

  it("sends Advantage's company number on searches unless the customer gave one, never on its own on a booking", async () => {
    const mock = createMockTsd({ record: true });
    const tsd = createTsd(liveEnv, { transport: mock });
    const q = { locationId: "MCO", pickup: { date: "2026-10-17", time: "10:00" }, dropoff: { date: "2026-10-20", time: "10:00" } } as const;
    await tsd.client.searchRates(q);
    await tsd.client.searchRates({ ...q, companyNumber: "ACME01" });
    const sent = mock.requests.filter((r) => r.messageId === "REQRAT").map((r) => r.payload.CompanyNumber);
    expect(sent).toEqual(["ADWEB", "ADWEB", "ADWEB", "ACME01"]);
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
