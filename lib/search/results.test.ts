import { describe, expect, it, vi } from "vitest";
import { parseSearch } from "./query";
import { searchResults } from "./results";

/** Runs a search on the built-in mock TSD (TSD_MODE defaults to mock) with sample content. */
async function search(params: Record<string, string>) {
  const parsed = parseSearch({ pickupDate: "2026-10-17", pickupTime: "10:00", dropoffDate: "2026-10-20", dropoffTime: "10:00", ...params });
  if (!parsed.success) throw new Error("bad test search");
  const r = await searchResults(parsed.data, "en");
  if (!r.ok) throw new Error(`search failed: ${r.error}`);
  return r;
}

const versa = (r: Awaited<ReturnType<typeof search>>) => r.offers.find((o) => o.classCode === "ECAR")!;
const sum = (lines: { amount: number }[]) => lines.reduce((s, l) => s + l.amount, 0);

describe("searchResults: money", () => {
  it("MCO, 30+: TSD bill + the location's facility charge, toll fee only as 'may apply'", async () => {
    const e = versa(await search({ location: "MCO" })).estimate!;
    expect(e.locationCharges).toBe("known");
    expect(e.complete).toBe(true);
    expect(e.total).toBe(sum(e.lines));
    expect(e.lines.find((l) => l.label === "Customer facility charge")?.amount).toBe(450 * 3);
    expect(e.conditional.map((c) => c.amount)).toEqual([1500]);
    expect(e.lines.some((l) => /toll/i.test(l.label))).toBe(false);
  });

  it("MCO, 21–24: adds the young-driver fee from the location's sheet", async () => {
    const base = versa(await search({ location: "MCO" })).estimate!;
    const young = versa(await search({ location: "MCO", age: "21-24" })).estimate!;
    expect(young.total - base.total).toBe(2500 * 3);
    expect(young.complete).toBe(true);
  });

  it("CUN, 21–24: an underage fee set up the live way (UAGE, plain extra) is recognised and priced", async () => {
    const r = await search({ location: "CUN", age: "21-24" });
    const e = versa(r).estimate!;
    expect(e.lines.find((l) => l.code === "UAGE")).toMatchObject({ source: "tsd", amount: 1000 * 3 });
    expect(e.complete).toBe(true);
    expect(r.rules.notes).not.toContain("young-fee");
  });

  it("21–24 where neither the sheet nor TSD has an underage fee: a disclosure, not a warning", async () => {
    const { getTsd } = await import("@/lib/tsd");
    const spy = vi.spyOn(getTsd(), "extras").mockResolvedValue([]);
    try {
      const r = await search({ location: "MIA", age: "21-24" });
      expect(r.rules.notes).toContain("young-fee");
      expect(versa(r).estimate!.complete).toBe(true);
      // Only for young drivers.
      expect((await search({ location: "MIA" })).rules.notes).not.toContain("young-fee");
    } finally {
      spy.mockRestore();
    }
  });

  it("MIA: no charge sheet, so TSD's bill is the estimate, with no warning", async () => {
    const r = await search({ location: "MIA" });
    expect(r.chargesKnown).toBe(false);
    const e = versa(r).estimate!;
    expect(e.locationCharges).toBe("tsd");
    expect(e.complete).toBe(true);
    expect(e.lines.every((l) => l.source === "tsd")).toBe(true);
  });

  it("MIA, 21–24: TSD prices the location's own underage extra into the quote", async () => {
    const base = versa(await search({ location: "MIA" })).estimate!;
    const young = versa(await search({ location: "MIA", age: "21-24" })).estimate!;
    const fee = young.lines.find((l) => l.code === "UNDER");
    expect(fee).toMatchObject({ source: "tsd", amount: 2500 * 3 });
    expect(young.complete).toBe(true);
    // The mock taxes the extra too: the total grows by the fee and its tax.
    expect(young.total).toBeGreaterThan(base.total + 2500 * 3);
  });

  it("MIA, 21–24: if TSD refuses the underage code, results still show, marked incomplete", async () => {
    const { getTsd } = await import("@/lib/tsd");
    const { TsdError } = await import("@/lib/tsd/errors");
    const client = getTsd().client;
    const real = client.searchRates.bind(client);
    const spy = vi.spyOn(client, "searchRates").mockImplementation(async (q, ctx) => {
      if (q.extraCodes?.length) throw new TsdError("REQRAT", "EXTRA CODE NOT VALID");
      return real(q, ctx);
    });
    const warn = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const e = versa(await search({ location: "MIA", age: "21-24" })).estimate!;
      expect(e.complete).toBe(false);
      expect(e.lines.some((l) => l.code === "UNDER")).toBe(false);
      expect(spy).toHaveBeenCalledTimes(2);
    } finally {
      spy.mockRestore();
      warn.mockRestore();
    }
  });

  it("MIA, 21–24: if the location's extras can't be read, the estimate isn't called complete", async () => {
    const { getTsd } = await import("@/lib/tsd");
    const spy = vi.spyOn(getTsd(), "extras").mockRejectedValue(new Error("down"));
    const warn = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect(versa(await search({ location: "MIA", age: "21-24" })).estimate!.complete).toBe(false);
    } finally {
      spy.mockRestore();
      warn.mockRestore();
    }
  });
});

describe("searchResults: failures", () => {
  // Advantage, 2026-09-30: a search with nothing available read "the system is down".
  async function failWith(err: unknown) {
    const { getTsd } = await import("@/lib/tsd");
    const spy = vi.spyOn(getTsd().client, "searchRates").mockRejectedValue(err);
    const quiet = [vi.spyOn(console, "error").mockImplementation(() => {}), vi.spyOn(console, "warn").mockImplementation(() => {})];
    try {
      const parsed = parseSearch({ location: "MCO", pickupDate: "2026-10-17", pickupTime: "10:00", dropoffDate: "2026-10-20", dropoffTime: "10:00" });
      if (!parsed.success) throw new Error("bad test search");
      return await searchResults(parsed.data, "en");
    } finally {
      spy.mockRestore();
      quiet.forEach((q) => q.mockRestore());
    }
  }

  it("a reason TSD gives that we don't recognise reads as no vehicles available, not a system outage", async () => {
    const { TsdError } = await import("@/lib/tsd/errors");
    expect(await failWith(new TsdError("REQRAT", "SOMETHING NEW FROM TSD"))).toMatchObject({ ok: false, error: "no_rates" });
  });

  it("TSD's \"ERROR - One way not allowed.\" is recognised", async () => {
    const { TsdError } = await import("@/lib/tsd/errors");
    expect(await failWith(new TsdError("REQRAT", "ERROR - One way not allowed."))).toMatchObject({ ok: false, error: "one_way_not_allowed" });
  });

  it("no answer from TSD is still \"unavailable\"", async () => {
    const { TsdTransportError } = await import("@/lib/tsd/errors");
    expect(await failWith(new TsdTransportError("timeout"))).toMatchObject({ ok: false, error: "unavailable" });
  });
});

describe("searchResults: photos", () => {
  it("every mock class gets Advantage's own class photo", async () => {
    const r = await search({ location: "MCO" });
    expect(r.offers.length).toBeGreaterThan(0);
    // MCO's mock classes are all in Advantage's fleet set, so each shows a licensed class photo.
    for (const o of r.offers) expect(o.photo).toMatchObject({ kind: "class", src: expect.stringMatching(/^\/fleet\/classes\//) });
    expect(r.offers.find((o) => o.classCode === "MVAR")?.photo?.src).toBe("/fleet/classes/ivah.jpg");
    expect(r.offers.find((o) => o.classCode === "SFAR")?.photo?.src).toBe("/fleet/classes/sfar.jpg");
  });

  it("an Australian location shows Australia's own car photos", async () => {
    const { getTsd } = await import("@/lib/tsd");
    const tsd = getTsd();
    const all = await tsd.locations();
    // MCO, moved to Australia: same mock classes, Australia's photos where it has one.
    const spy = vi.spyOn(tsd, "locations").mockResolvedValue(all.map((l) => (l.id === "MCO" ? { ...l, address: { ...l.address, country: "AU" } } : l)));
    try {
      const r = await search({ location: "MCO" });
      expect(r.offers.find((o) => o.classCode === "SFAR")?.photo?.src).toBe("/fleet/au/sfar.jpg");
    } finally {
      spy.mockRestore();
    }
  });
});

describe("searchResults: driver rules", () => {
  it("Florida local at MCO: credit card only, $1,000 deposit, 150 miles a day", async () => {
    const r = await search({ location: "MCO", floridaLocal: "1" });
    expect(r.rules).toMatchObject({ creditCardOnly: true, deposit: 100000, milesPerDay: 150, notes: ["florida-local"] });
  });

  it("Florida resident rules are stated at a Florida location, as a condition (not asked, 2026-10-07)", async () => {
    const r = await search({ location: "MCO" });
    expect(r.rules.notes).toContain("florida-resident");
    expect(r.rules.floridaResident).toEqual({ creditOnly: true, deposit: 100000, milesPerDay: 150 });
    // The default terms stay the default: debit allowed, no mileage cap shown.
    expect(r.rules).toMatchObject({ creditCardOnly: false, milesPerDay: undefined });
    // A Florida location with no confirmed sheet (as every live one is today) still says credit only.
    const mia = await search({ location: "MIA" });
    expect(mia.rules.notes).toContain("florida-resident");
    expect(mia.rules.floridaResident).toMatchObject({ creditOnly: true });
    expect(mia.rules.floridaResident?.deposit).toBeUndefined();
    // Not outside Florida, and not twice for an old link that already said "Florida local".
    expect((await search({ location: "CUN" })).rules.floridaResident).toBeUndefined();
    const local = await search({ location: "MCO", floridaLocal: "1" });
    expect(local.rules.notes).not.toContain("florida-resident");
    expect(local.rules.floridaResident).toBeUndefined();
  });

  it("the Florida-local answer is ignored outside Florida", async () => {
    const r = await search({ location: "CUN", floridaLocal: "1" });
    expect(r.rules.notes).not.toContain("florida-local");
    expect(r.rules.milesPerDay).toBeUndefined();
  });

  it("a US location always states the international renters' credit card rule (no residence asked)", async () => {
    const r = await search({ location: "MCO" });
    expect(r.rules).toMatchObject({ creditCardOnly: false, notes: ["florida-resident", "international"] });
    // An old link with a residence still works, and changes nothing.
    expect((await search({ location: "MCO", residence: "MX" })).rules).toEqual(r.rules);
    expect((await search({ location: "CUN" })).rules.notes).not.toContain("international");
  });

  it("a location that takes no debit cards says so", async () => {
    const r = await search({ location: "CUN" });
    expect(r.rules.creditCardOnly).toBe(true);
    expect(r.rules.notes).toContain("no-debit");
  });

  it("MCO default: debit allowed, per-class debit limits apply", async () => {
    const r = await search({ location: "MCO" });
    expect(r.rules.creditCardOnly).toBe(false);
    expect(r.offers.find((o) => o.classCode === "ECAR")?.debitAllowed).toBe(true);
    expect(r.offers.find((o) => o.classCode === "MVAR")?.debitAllowed).toBe(false);
  });
});

describe("searchResults: locations", () => {
  it("says how the car is picked up: a shuttle at MCO (Advantage, 2026-09-30)", async () => {
    expect((await search({ location: "MCO" })).pickupType).toBe("shuttle");
  });


  it("refuses a return location the site doesn't offer (TPA: closed in TSD)", async () => {
    const parsed = parseSearch({ location: "MCO", returnLocation: "TPA", pickupDate: "2026-10-17", pickupTime: "10:00", dropoffDate: "2026-10-20", dropoffTime: "10:00" });
    if (!parsed.success) throw new Error("bad test search");
    const r = await searchResults(parsed.data, "en");
    expect(r).toMatchObject({ ok: false, error: "unknown-location" });
  });
});
