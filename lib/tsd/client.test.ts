import { describe, expect, it } from "vitest";
import { TsdClient, type ReservationInput, type TsdLogEvent } from "./client";
import { createDirectory } from "./directory";
import { TsdError } from "./errors";
import { MOCK_CHAIN_CODE, MOCK_MASTER } from "./mock/data";
import { createMockTsd, MOCK_PREFIXES } from "./mock/server";

function setup() {
  const mock = createMockTsd({ record: true });
  const logs: TsdLogEvent[] = [];
  const base = { transport: mock, senderId: "TEST1", tradingPartner: "WEB01", chainCode: MOCK_CHAIN_CODE, log: (e: TsdLogEvent) => logs.push(e) };
  const bootstrap = new TsdClient({ ...base, directory: createDirectory({ master: MOCK_MASTER }) });
  const directory = createDirectory({ master: MOCK_MASTER, loadChain: () => bootstrap.chainCredentials(), prefixes: MOCK_PREFIXES });
  return { mock, logs, directory, client: new TsdClient({ ...base, directory }) };
}

const trip = { locationId: "MCO", pickup: { date: "2026-10-17", time: "10:00" }, dropoff: { date: "2026-10-20", time: "10:00" } };

const booking: ReservationInput = {
  ...trip,
  rateId: "",
  classCode: "ECAR",
  renter: { firstName: "Ana", lastName: "Núñez", email: "ana@example.com", phone: "407-555-0199" },
  flight: { airline: "AA", number: "1234" },
  extraCodes: [],
  termsAccepted: true,
  source: "WEB",
};

describe("TsdClient against the mock REZ Central", () => {
  it("lists locations with hours, currency and airport position", async () => {
    const { client } = setup();
    const locs = await client.listLocations();
    const mco = locs.find((l) => l.id === "MCO")!;
    // The raw chain list, closed TPA included: filtering to open locations happens in createTsd.
    expect(locs.map((l) => l.id)).toEqual(["MCO", "MIA", "CUN", "TPA"]);
    expect(mco.type).toBe("corporate");
    expect(locs.find((l) => l.id === "MIA")!.type).toBe("affiliate");
    expect(mco.airport).toBe("off");
    expect(mco.shuttle).toEqual({ minutes: 8, distance: 2 });
    expect(mco.hours[0].days.mon).toEqual([{ open: 480, close: 1320 }]);
  });

  it("uses each location's own account, resolved through the chain", async () => {
    const { client, mock } = setup();
    await client.searchRates({ ...trip, locationId: "MIA" });
    const rat = mock.requests.find((r) => r.messageId === "REQRAT")!;
    expect(rat.customerNumber).toBe("41002");
    // The chain lookup itself went out with the master account.
    expect(mock.requests[0]).toMatchObject({ messageId: "REQLOC", customerNumber: MOCK_MASTER.customerNumber });
  });

  it("returns rates whose itemized lines add up to TSD's total", async () => {
    const { client } = setup();
    const { offers, pickupHours } = await client.searchRates(trip);
    expect(offers.length).toBe(9);
    expect(pickupHours).toEqual([{ open: 480, close: 1320 }]);
    for (const o of offers) {
      const p = o.pricing!;
      expect(p.rentalDays).toBe(3);
      const sum = p.rateCharge + p.surcharge + p.taxes.reduce((s, t) => s + t.amount, 0) + p.extras.reduce((s, e) => s + e.amount, 0);
      expect(sum).toBe(p.totalCharges);
    }
    const versa = offers.find((o) => o.classCode === "ECAR")!;
    expect(versa).toMatchObject({ model: "Nissan Versa", rateAmount: 960, minAge: 21, passengers: 5, images: ["carimages/ECAR.jpg"] });
    expect(versa.pricing!.taxes.map((t) => t.description)).toEqual(["CONCESSION FEE", "STATE TAX"]);
    expect(versa.pricing!.extras.every((e) => e.autoApplied)).toBe(true);
  });

  it("adds requested optional services to the estimate", async () => {
    const { client } = setup();
    const { offers } = await client.searchRates({ ...trip, classCodes: ["ECAR"], extraCodes: ["CDW"] });
    const cdw = offers[0].pricing!.extras.find((e) => e.code === "CDW")!;
    expect(cdw).toMatchObject({ amount: 2499 * 3, autoApplied: false });
  });

  it("treats 'no rates' as an empty result and other rejections as typed errors", async () => {
    const { client } = setup();
    await expect(client.searchRates({ ...trip, classCodes: ["XXXX"] })).resolves.toMatchObject({ offers: [] });
    await expect(client.searchRates({ ...trip, pickup: { date: "2026-10-17", time: "05:00" } })).rejects.toMatchObject({
      kind: "closed",
    });
    await expect(client.searchRates({ ...trip, returnLocationId: "CUN" })).rejects.toMatchObject({ kind: "one_way_not_allowed" });
  });

  it("marks one-way rates and keeps the return location", async () => {
    const { client } = setup();
    const { offers } = await client.searchRates({ ...trip, returnLocationId: "MIA" });
    expect(Number(offers[0].rateId)).toBeLessThan(0);
    expect(offers[0].returnLocationId).toBe("MIA");
  });

  it("books, looks up, changes and cancels a reservation", async () => {
    const { client } = setup();
    const { offers } = await client.searchRates(trip);
    const rateId = offers.find((o) => o.classCode === "ECAR")!.rateId;
    const conf = await client.createReservation({ ...booking, rateId });
    expect(conf).toMatch(/^WMC\d{7}$/);

    const found = await client.getReservation(conf, "MCO");
    expect(found.renterLast).toBe("Núñez");
    expect(found.reservation).toMatchObject({ status: "active", classCode: "ECAR", renter: { firstName: "Ana", lastInitial: "N" } });
    expect(found.reservation.pickup).toEqual(trip.pickup);
    // The last name is kept apart from the reservation so it can't be sent along by accident.
    expect(JSON.stringify(found.reservation)).not.toContain("Núñez");

    await client.modifyReservation(conf, "MCO", { ...booking, rateId, classCode: "CFAR", extraCodes: ["ADF"] });
    const changed = (await client.getReservation(conf, "MCO")).reservation;
    expect(changed.classCode).toBe("CFAR");
    expect(changed.extras.map((e) => e.code)).toEqual(["ADF"]);

    await client.cancelReservation(conf, "MCO");
    expect((await client.getReservation(conf, "MCO")).reservation.status).toBe("cancelled");
    await expect(client.cancelReservation(conf, "MCO")).rejects.toMatchObject({ kind: "already_cancelled" });
  });

  it("changes a booking to another affiliate's pickup using the account that created it", async () => {
    const { client, mock } = setup();
    const miaRate = (await client.searchRates({ ...trip, locationId: "MIA", classCodes: ["ECAR"] })).offers[0].rateId;
    await client.modifyReservation("WMC0000001", "MCO", { ...booking, locationId: "MIA", rateId: miaRate, extraCodes: [] });
    const addrez = mock.requests.filter((r) => r.messageId === "ADDREZ");
    expect(addrez.at(-1)!.customerNumber).toBe("41001"); // MCO's account, not MIA's (41002)
    expect((await client.getReservation("WMC0000001", "MCO")).reservation.locationId).toBe("MIA");
  });

  it("refuses a location the chain doesn't list instead of using the master account", async () => {
    const { client, mock } = setup();
    await expect(client.searchRates({ ...trip, locationId: "ZZZ" })).rejects.toMatchObject({ kind: "location_unavailable" });
    expect(mock.requests.some((r) => r.messageId === "REQRAT")).toBe(false);
  });

  it("never lets card, DOB, license, insurance or address data out of the mapper", async () => {
    const { client } = setup();
    // WMC0000004 carries card and payment data, as a call-centre booking does.
    const { reservation } = await client.getReservation("WMC0000004", "MCO");
    expect(reservation.paymentOnFile).toBe(true);
    const json = JSON.stringify(reservation);
    for (const secret of ["4111111111111111", "1228", "01/01/1980", "R123-456-78-900", "POL-998877", "1 Main St", "407-555-0100", "ana.rivera@example.com"]) {
      expect(json).not.toContain(secret);
    }
  });

  it("estimates a bill for a chosen rate and extras", async () => {
    const { client } = setup();
    const { offers } = await client.searchRates({ ...trip, classCodes: ["ECAR"] });
    const bill = await client.estimateBill({ ...trip, rateId: offers[0].rateId, classCode: "ECAR", extraCodes: ["CDW"] });
    expect(bill!.totalCharges).toBeGreaterThan(offers[0].pricing!.totalCharges);
  });

  it("maps catalog, optional services, policies and cards", async () => {
    const { client } = setup();
    const classes = await client.getClasses("MCO");
    expect(classes.find((c) => c.code === "ECAR")).toMatchObject({ mpgCity: 32, mpgHighway: 40, similar: "Nissan Versa" });
    const services = await client.getOptionalServices("MCO");
    expect(services.find((s) => s.code === "CDW")).toMatchObject({ category: "damage-waiver", calc: "daily", amount: 2499 });
    expect(services.find((s) => s.code === "UNDER")?.category).toBe("underage");
    expect((await client.getPolicies("MCO")).map((p) => p.language)).toContain("SPANISH");
    expect((await client.getAcceptedCards("MCO")).map((c) => c.code)).toEqual(["AX", "DS", "MC", "VI"]);
  });

  it("logs every call without bodies or credentials", async () => {
    const { client, logs } = setup();
    await client.searchRates(trip);
    await client.searchRates({ ...trip, pickup: { date: "2026-10-17", time: "05:00" } }).catch(() => {});
    expect(logs.map((l) => l.outcome)).toContain("rejected");
    const text = JSON.stringify(logs);
    expect(text).not.toMatch(/mock-mco|mock-master|Passcode|41001/);
  });

  it("surfaces a wrong account as a TsdError", async () => {
    const mock = createMockTsd({ record: true });
    const client = new TsdClient({
      transport: mock,
      senderId: "X",
      tradingPartner: "WEB01",
      directory: createDirectory({ master: { customerNumber: "nope", passcode: "nope" } }),
    });
    await expect(client.listLocations()).rejects.toBeInstanceOf(TsdError);
  });
});
