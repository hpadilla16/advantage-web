import { describe, expect, it, vi } from "vitest";
import type { Location, Policy } from "@/lib/domain/types";

const SJU = {
  id: "SJU",
  name: "San Juan Airport",
  names: { en: "San Juan Airport", es: "San Juan Airport" },
  code: "SJU",
  slug: "sju",
  type: "corporate",
  status: "active",
  address: { city: "Carolina", state: "PR", country: "US" },
  phone: "787-791-1160",
  currency: "USD",
  airport: "off",
  pickup24h: false,
  dropoff24h: false,
  mileageUnit: "mi",
  hours: [],
} as unknown as Location;
const MCO = { ...SJU, id: "MCO", name: "Orlando International Airport", names: { en: "Orlando International Airport", es: "Orlando International Airport" }, code: "MCO", slug: "mco", phone: "407-555-0100" } as Location;

const tsd = vi.hoisted(() => ({ fail: false }));
const POLICIES: Policy[] = [
  { language: "ENGLISH", type: "SMOKING", text: "NO SMOKING IN ANY VEHICLE." },
  { language: "ENGLISH", type: "CANCELLATION", text: "72 HOUR ADVANCE CANCELLATION REQUIRED TO AVOID A $50.00 FEE." },
  { language: "SPANISH", type: "CANCELLATION", text: "Se requiere cancelar con 72 horas de anticipación." },
];

vi.mock("@/lib/search/locations", () => ({ activeLocations: async () => [SJU, MCO] }));
vi.mock("@/lib/tsd", () => ({
  getTsd: () => ({
    policies: async () => {
      if (tsd.fail) throw new Error("TSD down");
      return POLICIES;
    },
  }),
}));

import { helpFor } from ".";

describe("helpFor", () => {
  it("lists the locations for the picker, sorted, without a location's answers", async () => {
    const out = await helpFor("en");
    expect(out.locations.map((l) => l.id)).toEqual(["MCO", "SJU"]);
    expect(out.locations[1].label).toBe("SJU · San Juan Airport");
    expect(out.location).toBeUndefined();
  });

  it("answers from the location's own terms, as questions, in readable sentences", async () => {
    const out = await helpFor("en", "sju");
    expect(out.location).toMatchObject({ id: "SJU", phone: "787-791-1160", termsHref: "/en/locations/sju/policies" });
    expect(out.answers?.map((a) => a.k)).toEqual(["CANCELLATION", "SMOKING"]);
    expect(out.answers?.[0]).toMatchObject({
      question: "What's the cancellation policy?",
      answer: "72 hour advance cancellation required to avoid a $50.00 fee.",
      source: "Cancellation",
    });
  });

  it("uses the renter's language when the location has it", async () => {
    const out = await helpFor("es", "SJU");
    expect(out.answers?.[0].question).toBe("¿Cuál es la política de cancelación?");
    expect(out.answers?.[0].answer).toMatch(/72 horas/);
  });

  it("says the answers couldn't load (null), not that there are none, when TSD fails", async () => {
    tsd.fail = true;
    try {
      const out = await helpFor("en", "SJU");
      expect(out.location?.id).toBe("SJU");
      expect(out.answers).toBeNull();
    } finally {
      tsd.fail = false;
    }
  });

  it("ignores a code that isn't offered", async () => {
    const out = await helpFor("en", "ZZZ");
    expect(out.location).toBeUndefined();
    expect(out.locations).toHaveLength(2);
  });
});
