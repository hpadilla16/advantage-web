import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { Location, Policy } from "@/lib/domain/types";

vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NEXT_NOT_FOUND"); } }));

const MCO = {
  id: "MCO",
  slug: "mco",
  name: "Orlando Airport",
  type: "corporate",
  status: "active",
  address: { country: "US" },
  phone: "1-407-555-0100",
  currency: "USD",
  airport: "on",
  pickup24h: true,
  dropoff24h: true,
  mileageUnit: "mi",
} as unknown as Location;

const POLICIES: Policy[] = [
  { language: "ENGLISH", type: "SHUTTLE", text: "A complimentary shuttle runs from the terminal." },
  { language: "ENGLISH", type: "AGE", text: "Renters must be at least 21; an underage fee applies under 25." },
  { language: "ENGLISH", type: "CANCELLATION", text: "Cancel free up to 24 hours before pickup." },
];

vi.mock("@/lib/search/locations", () => ({
  activeLocations: async () => [MCO],
}));

const tsd = vi.hoisted(() => ({ fail: false }));
vi.mock("@/lib/tsd", () => ({
  getTsd: () => ({
    policies: async (id: string) => {
      if (tsd.fail) throw new Error("TSD down");
      return id.toUpperCase() === "MCO" ? POLICIES : [];
    },
  }),
}));

import LocationPolicies from "./page";

const render = async (code = "mco", lang = "en") =>
  renderToStaticMarkup(
    (await LocationPolicies({ params: Promise.resolve({ lang, code }) } as unknown as Parameters<typeof LocationPolicies>[0])) as React.ReactElement,
  );

describe("/[lang]/locations/[code]/policies (mock TSD)", () => {
  it("shows the location's full policies with the counter-services note", async () => {
    const html = await render("mco");
    expect(html).toMatch(/available at the counter\. Child seats are subject to availability/i); // the optional-services note
    expect(html).toMatch(/Rental Terms &amp; Policies/);
    // MCO's mock policies include an AGE category; its text is shown.
    expect(html).toMatch(/underage fee|at least 21/i);
  });

  it("orders the most-read terms first", async () => {
    const html = await render("mco");
    const headings = [...html.matchAll(/<h2>([^<]*)<\/h2>/g)].map((m) => m[1]);
    expect(headings).toEqual(["Cancellation", "Age", "Shuttle"]);
  });

  it("tells the renter to call when TSD can't be reached, not that there are no terms", async () => {
    tsd.fail = true;
    try {
      const html = await render("mco");
      expect(html).toMatch(/couldn(&#x27;|.)t load this location(&#x27;|.)s terms/i);
      expect(html).toContain("1-407-555-0100");
      expect(html).not.toMatch(/full rental agreement at the counter/i);
    } finally {
      tsd.fail = false;
    }
  });

  it("404s an unknown location", async () => {
    await expect(render("ZZZ")).rejects.toThrow("NEXT_NOT_FOUND");
  });
});
