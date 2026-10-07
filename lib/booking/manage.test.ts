import { describe, expect, it, vi } from "vitest";
import { TsdError } from "@/lib/tsd/errors";
import { TsdClient } from "@/lib/tsd/client";
import { createDirectory } from "@/lib/tsd/directory";
import { MOCK_CHAIN_CODE, MOCK_MASTER } from "@/lib/tsd/mock/data";
import { createMockTsd, MOCK_PREFIXES, mockSeedTrip } from "@/lib/tsd/mock/server";
import { ADVANTAGE_ACTIVE, COMING_SOON, OFF_SITE_WITH_BOOKINGS } from "@/lib/locations/active";
import { cancelReservation, lastNameMatches, lookupReservation, normalizeName } from "./manage";
import { manageRequestSchema } from "./manage-schema";

function deps(prefixes: Record<string, string> = MOCK_PREFIXES) {
  const mock = createMockTsd({ record: true });
  const base = { transport: mock, senderId: "T", tradingPartner: "WEB01", chainCode: MOCK_CHAIN_CODE };
  const bootstrap = new TsdClient({ ...base, directory: createDirectory({ master: MOCK_MASTER }) });
  const directory = createDirectory({ master: MOCK_MASTER, loadChain: () => bootstrap.chainCredentials(), prefixes });
  return { client: new TsdClient({ ...base, directory }), directory, mock };
}

describe("last-name check", () => {
  it("ignores case, accents, spaces and punctuation", () => {
    expect(lastNameMatches("  rivera ", "RIVERA")).toBe(true);
    expect(lastNameMatches("Nunez", "Núñez")).toBe(true);
    expect(lastNameMatches("O'Brien-Smith", "obrien smith")).toBe(true);
    expect(lastNameMatches("Παπαδόπουλος", "ΠΑΠΑΔΟΠΟΥΛΟΣ")).toBe(true);
  });

  it("rejects mismatches and empty input", () => {
    expect(lastNameMatches("Rivers", "Rivera")).toBe(false);
    expect(lastNameMatches("", "Rivera")).toBe(false);
    expect(lastNameMatches("---", "")).toBe(false);
    expect(normalizeName("  ")).toBe("");
  });
});

describe("lookupReservation", () => {
  it("finds a booking by confirmation number + last name, without the last name in the result", async () => {
    const r = await lookupReservation(deps(), { confirmation: "wmc0000001", lastName: "rivera" });
    expect(r.status).toBe("found");
    if (r.status !== "found") return;
    expect(r.locationId).toBe("MCO");
    expect(r.reservation.confirmation).toBe("WMC0000001");
    expect(JSON.stringify(r)).not.toMatch(/Rivera/i);
  });

  it("answers a wrong name exactly like a missing booking", async () => {
    const d = deps();
    const wrongName = await lookupReservation(d, { confirmation: "WMC0000001", lastName: "Smith" });
    const missing = await lookupReservation(d, { confirmation: "WMC9999999", lastName: "Rivera" });
    const malformed = await lookupReservation(d, { confirmation: "<script>", lastName: "Rivera" });
    expect(wrongName).toEqual({ status: "not-found" });
    expect(missing).toEqual({ status: "not-found" });
    expect(malformed).toEqual({ status: "not-found" });
  });

  it("surfaces an account problem as an error, never as 'not found'", async () => {
    const mock = createMockTsd();
    const base = { transport: mock, senderId: "T", tradingPartner: "WEB01", chainCode: MOCK_CHAIN_CODE };
    const badMaster = { customerNumber: "WRONG", passcode: "WRONG" };
    const bootstrap = new TsdClient({ ...base, directory: createDirectory({ master: badMaster }) });
    const directory = createDirectory({ master: badMaster, loadChain: () => bootstrap.chainCredentials(), prefixes: MOCK_PREFIXES });
    const d = { client: new TsdClient({ ...base, directory }), directory };
    await expect(lookupReservation(d, { confirmation: "WMC0000001", lastName: "Rivera" })).rejects.toMatchObject({ kind: "auth" });
  });

  it("asks for the pickup location when the prefix is unknown", async () => {
    const d = deps({});
    expect(await lookupReservation(d, { confirmation: "WMC0000001", lastName: "Rivera" })).toEqual({ status: "need-location" });
    expect((await lookupReservation(d, { confirmation: "WMC0000001", lastName: "Rivera", locationId: "MCO" })).status).toBe("found");
  });

  // The form always sends the customer's choice now (2026-10-03): a known prefix must still win.
  it("uses the confirmation prefix over a different location the customer chose", async () => {
    const r = await lookupReservation(deps(), { confirmation: "WMC0000001", lastName: "Rivera", locationId: "FLL" });
    expect(r).toMatchObject({ status: "found", locationId: "MCO" });
  });

  it("accepts every location the form can send", () => {
    const ids = [...ADVANTAGE_ACTIVE, ...OFF_SITE_WITH_BOOKINGS, ...COMING_SOON.map((c) => c.id)];
    for (const id of ids) {
      expect(manageRequestSchema.safeParse({ confirmation: "WMC0000001", lastName: "Rivera", location: id }).success, id).toBe(true);
    }
  });
});

describe("cancelReservation", () => {
  it("cancels only after the name check, and reports repeat cancels", async () => {
    const d = deps();
    expect(await cancelReservation(d, { confirmation: "WMC0000001", lastName: "Smith" })).toEqual({ status: "not-found" });
    expect(d.mock.requests.some((r) => r.messageId === "REQCAN")).toBe(false);
    const cancelled = await cancelReservation(d, { confirmation: "WMC0000001", lastName: "Rivera" });
    expect(cancelled).toMatchObject({ status: "cancelled" });
    // The cancellation email goes to the address on the booking, as TSD has it.
    if (cancelled.status === "cancelled") expect(cancelled.notify).toEqual({ email: expect.stringMatching(/@/), locationId: "MCO" });
    expect(await cancelReservation(d, { confirmation: "WMC0000001", lastName: "Rivera" })).toEqual({ status: "already-cancelled" });
  });

  it("fails closed on a status it doesn't recognize", async () => {
    const d = deps();
    const r = await lookupReservation(d, { confirmation: "WMC0000003", lastName: "Rivera" });
    expect(r.status === "found" && r.reservation.status).toBe("other");
    expect(await cancelReservation(d, { confirmation: "WMC0000003", lastName: "Rivera" })).toEqual({ status: "contact-location" });
    expect(d.mock.requests.some((x) => x.messageId === "REQCAN")).toBe(false);
  });

  it("reports a rental already in progress", async () => {
    expect(await cancelReservation(deps(), { confirmation: "WMC0000002", lastName: "Rivera" })).toEqual({ status: "in-progress" });
  });
});

describe("lookupReservation: nothing reveals which numbers exist", () => {
  it("answers an unrecognised TSD rejection like a missing booking, and logs it", async () => {
    const d = deps();
    d.client.getReservation = async () => {
      throw new TsdError("REQREZ", "SOME WORDING WE HAVE NOT SEEN");
    };
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await lookupReservation(d, { confirmation: "WMC0000009", lastName: "Rivera" })).toEqual({ status: "not-found" });
    expect(err).toHaveBeenCalledOnce();
    err.mockRestore();
  });
});

describe("cancelReservation: only untouched pay-at-pickup bookings before pick-up", () => {
  const withReservation = (patch: Record<string, unknown>) => {
    const d = deps();
    const real = d.client.getReservation.bind(d.client);
    d.client.getReservation = async (...args) => {
      const r = await real(...args);
      return { ...r, reservation: { ...r.reservation, ...patch } };
    };
    return d;
  };
  const noCancel = (d: ReturnType<typeof deps>) => expect(d.mock.requests.some((r) => r.messageId === "REQCAN")).toBe(false);

  it("sends bookings with a card or prepayment on file to the location", async () => {
    const d = deps();
    expect(await cancelReservation(d, { confirmation: "WMC0000004", lastName: "Rivera" })).toEqual({ status: "contact-location" });
    noCancel(d);
  });

  it("sends no-shows to the location", async () => {
    const d = withReservation({ noShow: true });
    expect(await cancelReservation(d, { confirmation: "WMC0000001", lastName: "Rivera" })).toEqual({ status: "contact-location" });
    noCancel(d);
  });

  // The demo bookings pick up at 10:00 local, three weeks from today.
  const pickupUtc = (hoursOffset: number) => new Date(Date.parse(`${mockSeedTrip().pickup.date}T10:00:00Z`) + hoursOffset * 3600_000);

  it("won't cancel once pick-up time has passed at the location", async () => {
    // In New York 10:00 local is 14:00Z (daylight saving) or 15:00Z; 16:00Z is past either way.
    const d = { ...deps(), timeZoneFor: async () => "America/New_York", now: () => pickupUtc(6) };
    expect(await cancelReservation(d, { confirmation: "WMC0000001", lastName: "Rivera" })).toEqual({ status: "contact-location" });
    const before = { ...deps(), timeZoneFor: async () => "America/New_York", now: () => pickupUtc(2) };
    expect(await cancelReservation(before, { confirmation: "WMC0000001", lastName: "Rivera" })).toMatchObject({ status: "cancelled" });
  });

  it("with no time zone, assumes the earliest one (never cancels after pick-up anywhere)", async () => {
    // 13 hours before 10:00 UTC: already past pick-up at UTC+14.
    const d = { ...deps(), now: () => pickupUtc(-13) };
    expect(await cancelReservation(d, { confirmation: "WMC0000001", lastName: "Rivera" })).toEqual({ status: "contact-location" });
    const early = { ...deps(), now: () => pickupUtc(-15) };
    expect(await cancelReservation(early, { confirmation: "WMC0000001", lastName: "Rivera" })).toMatchObject({ status: "cancelled" });
  });

  it("an unknown location from the customer is 'not found', not an outage", async () => {
    expect(await lookupReservation(deps({}), { confirmation: "ZZZ0000001", lastName: "Rivera", locationId: "NOPE" })).toEqual({
      status: "not-found",
    });
  });
});

describe("cancelReservation: bookings from other sites", () => {
  it("won't cancel a booking made through Expedia or another site", async () => {
    const d = deps();
    const real = d.client.getReservation.bind(d.client);
    d.client.getReservation = async (...args) => {
      const r = await real(...args);
      return { ...r, reservation: { ...r.reservation, bookedThroughThirdParty: true } };
    };
    expect(await cancelReservation(d, { confirmation: "WMC0000001", lastName: "Rivera" })).toEqual({ status: "third-party" });
    expect(d.mock.requests.some((r) => r.messageId === "REQCAN")).toBe(false);
  });
});
