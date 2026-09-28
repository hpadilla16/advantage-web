import { describe, expect, it, vi } from "vitest";
import { createTsd } from "@/lib/tsd";
import { TsdTransportError } from "@/lib/tsd/errors";
import { createMockTsd } from "@/lib/tsd/mock/server";
import type { TsdTransport } from "@/lib/tsd/transport";
import { logConsent } from "./consent";
import { bookingRequestSchema, createBooking, splitFlight } from "./create";
import { bookingEnabled } from "./enabled";
import { fieldsFromPaths } from "./schema";

const valid = {
  search: { location: "MCO", pickupDate: "2026-10-17", pickupTime: "10:00", dropoffDate: "2026-10-20", dropoffTime: "10:00" },
  rateId: "100001",
  classCode: "CCAR",
  renter: { firstName: "Ana María", lastName: "Núñez-O’Brien", email: "ana@example.com", phone: "+1 (407) 555-0100" },
  flight: "aa 1234",
  termsAccepted: true,
};

const parse = (over: Record<string, unknown> = {}) => bookingRequestSchema.safeParse({ ...valid, ...over });

async function rateFor(tsd: ReturnType<typeof createTsd>, classCode: string) {
  const { offers } = await tsd.client.searchRates({
    locationId: "MCO",
    pickup: { date: "2026-10-17", time: "10:00" },
    dropoff: { date: "2026-10-20", time: "10:00" },
  });
  return offers.find((o) => o.classCode === classCode)!.rateId;
}

describe("bookingEnabled", () => {
  it("is on for mock builds and off for live until switched on", () => {
    expect(bookingEnabled({})).toBe(true);
    expect(bookingEnabled({ TSD_MODE: "mock" })).toBe(true);
    expect(bookingEnabled({ TSD_MODE: "live" })).toBe(false);
    expect(bookingEnabled({ TSD_MODE: "live", BOOKING_ENABLED: "true" })).toBe(true);
    expect(bookingEnabled({ TSD_MODE: "mock", BOOKING_ENABLED: "false" })).toBe(false);
    // Anything else leaves the default alone.
    expect(bookingEnabled({ TSD_MODE: "live", BOOKING_ENABLED: "yes" })).toBe(false);
  });
});

describe("booking request", () => {
  it("accepts international names and normal phone formats", () => {
    const r = parse();
    expect(r.success).toBe(true);
    expect(r.data?.classCode).toBe("CCAR");
    expect(r.data?.textUpdates).toBe(false);
  });

  it("requires the terms to be accepted", () => {
    expect(parse({ termsAccepted: false }).success).toBe(false);
    expect(parse({ termsAccepted: undefined }).success).toBe(false);
  });

  it("rejects markup, bad emails, short phones and odd codes", () => {
    for (const renter of [
      { ...valid.renter, firstName: "<b>Ana</b>" },
      { ...valid.renter, lastName: "" },
      { ...valid.renter, lastName: "x".repeat(41) },
      { ...valid.renter, email: "ana@" },
      { ...valid.renter, email: `${"a".repeat(45)}@example.com` },
      { ...valid.renter, phone: "12345" },
      { ...valid.renter, phone: "call me" },
    ]) {
      expect(parse({ renter }).success, JSON.stringify(renter)).toBe(false);
    }
    expect(parse({ rateId: "1; DROP" }).success).toBe(false);
    expect(parse({ classCode: "</ClassCode>" }).success).toBe(false);
    expect(parse({ flight: "AA<1234>" }).success).toBe(false);
    expect(parse({ search: { ...valid.search, pickupDate: "2026-02-30" } }).success).toBe(false);
  });

  it("maps the API's refused paths back to form fields", () => {
    expect(fieldsFromPaths(["renter.email", "termsAccepted", "flight", "renter.lastName", "search.location"])).toEqual([
      "email",
      "flight",
      "lastName",
    ]);
    expect(fieldsFromPaths([])).toEqual([]);
  });

  it("splits a flight into airline and number", () => {
    expect(splitFlight("aa 1234")).toEqual({ airline: "AA", number: "1234" });
    expect(splitFlight("B61")).toEqual({ airline: "B6", number: "1" });
    expect(splitFlight("9w 12")).toEqual({ airline: "9W", number: "12" });
    expect(splitFlight("jbu 405")).toEqual({ airline: "JBU", number: "405" });
    expect(splitFlight("1234")).toEqual({ number: "1234" });
    expect(splitFlight("  ")).toBeUndefined();
    expect(splitFlight(undefined)).toBeUndefined();
  });
});

describe("createBooking (mock TSD)", () => {
  it("books in the location's own account and returns TSD's confirmation", async () => {
    const mock = createMockTsd({ record: true });
    const tsd = createTsd({}, { transport: mock });
    const req = parse({ rateId: await rateFor(tsd, "CCAR") }).data!;
    const out = await createBooking(tsd, req);
    expect(out).toEqual({ ok: true, confirmation: expect.stringMatching(/^WMC\d{7}$/) });
    const sent = mock.requests.filter((r) => r.messageId === "ADDREZ");
    expect(sent).toHaveLength(1);
    expect(sent[0].customerNumber).toBe("41001");
    expect(sent[0].payload).toMatchObject({ RenterLast: "Núñez-O’Brien", Airline: "AA", Flight: "1234", TermsAndConditions: "Y", TextOK: "N" });
    // Advantage's own company number is never added to a booking.
    expect(sent[0].payload.CompanyNumber).toBeUndefined();
  });

  it("logs which terms and wording were agreed to (no PII), and sends texts only when opted in", async () => {
    const mock = createMockTsd({ record: true });
    const tsd = createTsd({}, { transport: mock });
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    try {
      const req = parse({ rateId: await rateFor(tsd, "CCAR"), textUpdates: true }).data!;
      const out = await createBooking(tsd, req);
      expect(out.ok).toBe(true);
      const sent = mock.requests.filter((r) => r.messageId === "ADDREZ");
      expect(sent[0].payload).toMatchObject({ TermsAndConditions: "Y", TextOK: "Y" });
      await logConsent(tsd, req, out.ok ? out.confirmation : "");
      const line = info.mock.calls.map((c) => String(c[0])).find((l) => l.includes('"booking.consent"'))!;
      const logged = JSON.parse(line);
      expect(logged).toMatchObject({ location: "MCO", consent: expect.any(String), textOK: true, emailOptIn: false });
      expect(logged.terms).toMatch(/^[0-9a-f]{12}$/);
      expect(logged.confirmation).toBe(out.ok ? out.confirmation : "");
      expect(line).not.toMatch(/Núñez|ana@example|555-0100/);
    } finally {
      info.mockRestore();
    }
  });

  it("carries the location's TSD underage fee for a 21–24 driver, as the quote did", async () => {
    const mock = createMockTsd({ record: true });
    const tsd = createTsd({}, { transport: mock });
    const mia = { ...valid.search, location: "MIA" };
    const rateId = (await tsd.client.searchRates({ locationId: "MIA", pickup: { date: "2026-10-17", time: "10:00" }, dropoff: { date: "2026-10-20", time: "10:00" } }))
      .offers.find((o) => o.classCode === "ECAR")!.rateId;
    const young = parse({ search: { ...mia, age: "21-24" }, rateId, classCode: "ECAR" }).data!;
    expect((await createBooking(tsd, young)).ok).toBe(true);
    const older = parse({ search: mia, rateId, classCode: "ECAR", renter: { ...valid.renter, email: "b@example.com" } }).data!;
    expect((await createBooking(tsd, older)).ok).toBe(true);
    const [a, b] = mock.requests.filter((r) => r.messageId === "ADDREZ");
    expect(a.payload.ExtraCode).toEqual(["UNDER"]);
    expect(b.payload.ExtraCode).toBeUndefined();
  });

  it("books without the underage extra when the extras can't be read, or the fee isn't for the class", async () => {
    const mock = createMockTsd({ record: true });
    const tsd = createTsd({}, { transport: mock });
    const mia = { ...valid.search, location: "MIA", age: "21-24" as const };
    const rateId = (await tsd.client.searchRates({ locationId: "MIA", pickup: { date: "2026-10-17", time: "10:00" }, dropoff: { date: "2026-10-20", time: "10:00" } }))
      .offers.find((o) => o.classCode === "ECAR")!.rateId;
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const spy = vi.spyOn(tsd, "extras").mockRejectedValueOnce(new Error("down"));
    expect((await createBooking(tsd, parse({ search: mia, rateId, classCode: "ECAR" }).data!)).ok).toBe(true);
    spy.mockResolvedValueOnce([{ code: "UNDER", description: "UNDERAGE DRIVER 21-24", amount: 2500, calc: "daily", category: "underage", classes: ["SFAR"] }]);
    const other = parse({ search: mia, rateId, classCode: "ECAR", renter: { ...valid.renter, email: "c@example.com" } }).data!;
    expect((await createBooking(tsd, other)).ok).toBe(true);
    for (const r of mock.requests.filter((x) => x.messageId === "ADDREZ")) expect(r.payload.ExtraCode).toBeUndefined();
    spy.mockRestore();
    log.mockRestore();
  });

  it("if TSD refuses the underage code, books once more without it", async () => {
    const mock = createMockTsd({ record: true });
    let refused = 0;
    const transport: TsdTransport = {
      send: (xml, meta) => {
        if (meta.messageId === "ADDREZ" && xml.includes("<ExtraCode>") && refused++ === 0) {
          return Promise.resolve('<TRNXML><Message><MessageID>RSPERR</MessageID><MessageDescription>EXTRA CODE NOT VALID</MessageDescription></Message><Payload/></TRNXML>');
        }
        return mock.send(xml, meta);
      },
    };
    const tsd = createTsd({}, { transport });
    const rateId = (await tsd.client.searchRates({ locationId: "MIA", pickup: { date: "2026-10-17", time: "10:00" }, dropoff: { date: "2026-10-20", time: "10:00" } }))
      .offers.find((o) => o.classCode === "ECAR")!.rateId;
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const out = await createBooking(tsd, parse({ search: { ...valid.search, location: "MIA", age: "21-24" }, rateId, classCode: "ECAR" }).data!);
    log.mockRestore();
    expect(out.ok).toBe(true);
    expect(refused).toBe(1);
    const sent = mock.requests.filter((r) => r.messageId === "ADDREZ");
    expect(sent).toHaveLength(1);
    expect(sent[0].payload.ExtraCode).toBeUndefined();
  });

  it("with the underage code, a timeout is still 'unconfirmed' after exactly one ADDREZ (no retry)", async () => {
    const mock = createMockTsd();
    let addrez = 0;
    const transport: TsdTransport = {
      send: (xml, meta) => {
        if (meta.messageId === "ADDREZ") {
          addrez++;
          return Promise.reject(new TsdTransportError("timeout"));
        }
        return mock.send(xml, meta);
      },
    };
    const tsd = createTsd({}, { transport });
    const rateId = (await tsd.client.searchRates({ locationId: "MIA", pickup: { date: "2026-10-17", time: "10:00" }, dropoff: { date: "2026-10-20", time: "10:00" } }))
      .offers.find((o) => o.classCode === "ECAR")!.rateId;
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const out = await createBooking(tsd, parse({ search: { ...valid.search, location: "MIA", age: "21-24" }, rateId, classCode: "ECAR" }).data!);
    log.mockRestore();
    expect(out).toEqual({ ok: false, error: "unconfirmed" });
    expect(addrez).toBe(1);
  });

  it("where the location's sheet prices the young-driver fee, the booking carries no TSD extra", async () => {
    const mock = createMockTsd({ record: true });
    const tsd = createTsd({}, { transport: mock });
    const req = parse({ search: { ...valid.search, age: "21-24" }, rateId: await rateFor(tsd, "CCAR") }).data!;
    expect((await createBooking(tsd, req)).ok).toBe(true);
    expect(mock.requests.find((r) => r.messageId === "ADDREZ")!.payload.ExtraCode).toBeUndefined();
  });

  it("reports a second identical booking as a duplicate", async () => {
    const tsd = createTsd({}, { transport: createMockTsd() });
    const req = parse({ rateId: await rateFor(tsd, "CCAR") }).data!;
    expect((await createBooking(tsd, req)).ok).toBe(true);
    expect(await createBooking(tsd, req)).toEqual({ ok: false, error: "duplicate" });
  });

  it("never retries ADDREZ after a timeout, and says the outcome is unknown", async () => {
    const mock = createMockTsd();
    let addrez = 0;
    const transport: TsdTransport = {
      send: (xml, meta) => {
        if (meta.messageId === "ADDREZ") {
          addrez++;
          return Promise.reject(new TsdTransportError("timeout"));
        }
        return mock.send(xml, meta);
      },
    };
    const tsd = createTsd({}, { transport });
    const req = parse({ rateId: await rateFor(tsd, "CCAR") }).data!;
    expect(await createBooking(tsd, req)).toEqual({ ok: false, error: "unconfirmed" });
    expect(addrez).toBe(1);
  });

  it("treats any non-TSD failure during ADDREZ as unconfirmed, not as 'try again'", async () => {
    const mock = createMockTsd();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const fail of [new Error("socket hang up"), new DOMException("aborted", "AbortError")]) {
      const transport: TsdTransport = {
        send: (xml, meta) => (meta.messageId === "ADDREZ" ? Promise.reject(fail) : mock.send(xml, meta)),
      };
      const tsd = createTsd({}, { transport });
      const req = parse({ rateId: await rateFor(tsd, "CCAR") }).data!;
      expect(await createBooking(tsd, req)).toEqual({ ok: false, error: "unconfirmed" });
    }
    // One line per unknown outcome for operations to follow up, with no renter details.
    expect(log).toHaveBeenCalledTimes(2);
    const line = String(log.mock.calls[0][0]);
    expect(JSON.parse(line)).toMatchObject({ at: "booking", outcome: "unconfirmed", location: "MCO" });
    expect(line).not.toMatch(/Rivera|Núñez|example\.com|555/);
    log.mockRestore();
  });

  it("a failure before ADDREZ is sent is not reported as unconfirmed", async () => {
    const tsd = createTsd({}, { transport: { send: () => Promise.reject(new TsdTransportError("down")) } });
    await expect(createBooking(tsd, parse().data!)).rejects.toBeInstanceOf(TsdTransportError);
  });

  it("refuses closed locations without calling ADDREZ", async () => {
    const mock = createMockTsd({ record: true });
    const tsd = createTsd({}, { transport: mock });
    await expect(createBooking(tsd, parse({ search: { ...valid.search, location: "TPA" } }).data!)).rejects.toMatchObject({
      kind: "location_unavailable",
    });
    await expect(
      createBooking(tsd, parse({ search: { ...valid.search, returnLocation: "TPA" } }).data!),
    ).rejects.toMatchObject({ kind: "location_unavailable" });
    expect(mock.requests.some((r) => r.messageId === "ADDREZ")).toBe(false);
  });
});
