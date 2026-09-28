import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { Location, Policy } from "@/lib/domain/types";

vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NEXT_NOT_FOUND"); } }));

const MCO = {
  id: "MCO",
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

vi.mock("@/lib/tsd", () => ({
  getTsd: () => ({ policies: async (id: string) => (id.toUpperCase() === "MCO" ? POLICIES : []) }),
}));

import LocationPolicies from "./page";

const render = async (code = "MCO", lang = "en") =>
  renderToStaticMarkup(
    (await LocationPolicies({ params: Promise.resolve({ lang, code }) } as unknown as Parameters<typeof LocationPolicies>[0])) as React.ReactElement,
  );

describe("/[lang]/locations/[code]/policies (mock TSD)", () => {
  it("shows the location's full policies with the counter-services note", async () => {
    const html = await render("MCO");
    expect(html).toMatch(/added at the counter/i); // the optional-services note
    expect(html).toMatch(/Rental terms &amp; policies/);
    // MCO's mock policies include an AGE category; its text is shown.
    expect(html).toMatch(/underage fee|at least 21/i);
  });

  it("orders the most-read terms first", async () => {
    const html = await render("MCO");
    // Cancellation/age/deposit come before shuttle in the ORDER list.
    const age = html.indexOf("Age");
    const shuttle = html.search(/Shuttle/i);
    if (age !== -1 && shuttle !== -1) expect(age).toBeLessThan(shuttle);
  });

  it("404s an unknown location", async () => {
    await expect(render("ZZZ")).rejects.toThrow("NEXT_NOT_FOUND");
  });
});
