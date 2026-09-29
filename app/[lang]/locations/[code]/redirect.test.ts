import { describe, expect, it, vi } from "vitest";
import type { Location } from "@/lib/domain/types";

// Old links (TSD IDs, other casing) must 308 to the one URL a location has.
const nav = vi.hoisted(() => ({ to: "" }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  permanentRedirect: (to: string) => {
    nav.to = to;
    throw new Error("NEXT_REDIRECT");
  },
}));
const MIA = { id: "MIAADV", slug: "mia", code: "MIA", name: "Advantage Miami", names: { en: "Advantage Miami", es: "Advantage Miami" } } as unknown as Location;
vi.mock("@/lib/search/locations", () => ({ activeLocations: async () => [MIA] }));
vi.mock("@/lib/tsd", () => ({ getTsd: () => ({ policies: async () => [], mode: "mock" }) }));

import LocationPolicies from "./policies/page";

const run = (code: string) =>
  LocationPolicies({ params: Promise.resolve({ lang: "en", code }) } as unknown as Parameters<typeof LocationPolicies>[0]);

describe("old location URLs redirect to the slug", () => {
  it("sends a TSD ID to /locations/<slug>", async () => {
    await expect(run("MIAADV")).rejects.toThrow("NEXT_REDIRECT");
    expect(nav.to).toBe("/en/locations/mia/policies");
  });

  it("sends another casing to the lower-case slug", async () => {
    await expect(run("Mia")).rejects.toThrow("NEXT_REDIRECT");
    expect(nav.to).toBe("/en/locations/mia/policies");
  });

  it("404s an unknown one", async () => {
    await expect(run("zzz")).rejects.toThrow("NEXT_NOT_FOUND");
  });
});
