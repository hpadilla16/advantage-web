import { describe, expect, it, vi } from "vitest";
import type { Location } from "@/lib/domain/types";
import { findLocation, withUniqueSlugs } from "@/lib/locations/find";
import { slugOf } from "@/lib/locations/identity";
import { alternates, indexingEnabled, siteUrl } from "./seo";
import { jsonLd, locationSchema, siteSchema } from "./seo-schema";

vi.mock("@/lib/search/locations", () => ({ activeLocations: async () => [loc("MIAADV", "mia"), loc("EEO", "east-end")] }));
const loc = (id: string, slug: string) =>
  ({
    id,
    slug,
    code: slug === "east-end" ? undefined : slug.toUpperCase(),
    name: `Advantage ${id}`,
    names: { en: `Advantage ${id}`, es: `Advantage ${id}` },
    address: { line1: "1 Main St", city: "Miami", state: "FL", postalCode: "33101", country: "US" },
    geo: { lat: 25.79, lng: -80.29 },
    phone: "305-555-0100",
    currency: "USD",
    pickup24h: true,
    hours: [],
  }) as unknown as Location;

describe("search engines stay out until the one switch is on", () => {
  it("needs SITE_INDEX=on and SITE_URL on a real domain, never the vercel.app copy", () => {
    expect(indexingEnabled({})).toBe(false);
    expect(indexingEnabled({ SITE_INDEX: "on" })).toBe(false);
    expect(indexingEnabled({ SITE_INDEX: "on", SITE_URL: "https://advantage-web-dun.vercel.app" })).toBe(false);
    expect(indexingEnabled({ SITE_INDEX: "on", SITE_URL: "not a url" })).toBe(false);
    // Once every photo is Advantage's own (no interim stand-ins), a real domain opens it.
    expect(indexingEnabled({ SITE_INDEX: "on", SITE_URL: "https://www.advantage.com" }, false)).toBe(true);
    expect(indexingEnabled({ SITE_INDEX: "on", SITE_URL: "https://www.advantage.com" }, true)).toBe(false);
  });
});

describe("clean location URLs", () => {
  it("uses the IATA code, or the city for an office without one", () => {
    expect(slugOf("MIAADV")).toBe("mia");
    expect(slugOf("EEO")).toBe("east-end");
    expect(slugOf("LCAC01")).toBe("nicosia-downtown");
  });

  it("finds a location by its slug, and by an old TSD-ID link (which then redirects)", () => {
    const list = [loc("MIAADV", "mia")];
    expect(findLocation(list, "mia")?.location.id).toBe("MIAADV");
    expect(findLocation(list, "MIAADV")?.location.slug).toBe("mia");
    expect(findLocation(list, "zzz")).toBeUndefined();
  });

  it("keeps slugs unique when both IDs of a pair are offered, so no URL shows another's terms", () => {
    const list = withUniqueSlugs([loc("MIAADV", "mia"), loc("MIA", "mia")]);
    expect(list.map((l) => [l.id, l.slug])).toEqual([["MIAADV", "miaadv"], ["MIA", "mia"]]);
    expect(findLocation(list, "mia")?.location.id).toBe("MIA");
    expect(findLocation(list, "MIAADV")?.location.id).toBe("MIAADV");
  });
});

describe("a typo in SITE_URL can't take the site down", () => {
  it("falls back to the current address", () => {
    expect(siteUrl("www.advantage.com")).toBe("https://advantage-web-dun.vercel.app");
    expect(siteUrl("https://www.advantage.com/")).toBe("https://www.advantage.com");
    expect(siteUrl(undefined)).toBe("https://advantage-web-dun.vercel.app");
  });
});

describe("slugs stay put as locations open and close", () => {
  it("decides a shared slug by ID, not by TSD's order", () => {
    const a = withUniqueSlugs([loc("EEO", "east-end"), loc("EEO2", "east-end")]);
    const b = withUniqueSlugs([loc("EEO2", "east-end"), loc("EEO", "east-end")]);
    expect(a.find((l) => l.id === "EEO")?.slug).toBe(b.find((l) => l.id === "EEO")?.slug);
  });
});

describe("canonical and language alternates", () => {
  it("points each page at itself and its other-language twin", () => {
    const a = alternates("es", "/locations/mia")!;
    expect(a.canonical).toMatch(/\/es\/locations\/mia$/);
    expect(a.languages).toMatchObject({ en: expect.stringMatching(/\/en\/locations\/mia$/), "x-default": expect.stringMatching(/\/en\/locations\/mia$/) });
  });
});

describe("structured data", () => {
  it("describes a location as an Advantage AutoRental with its address, phone and hours", () => {
    const s = locationSchema(loc("MIAADV", "mia"), "en", "2026-10-06");
    expect(s).toMatchObject({
      "@type": "AutoRental",
      name: "Advantage MIAADV",
      telephone: "305-555-0100",
      brand: { name: "Advantage Rent A Car" },
      address: { addressLocality: "Miami", addressCountry: "US" },
      geo: { latitude: 25.79 },
    });
    expect(s.url).toMatch(/\/en\/locations\/mia$/);
    expect(s.openingHoursSpecification?.[0]).toMatchObject({ opens: "00:00", closes: "23:59" });
  });

  it("names the organisation on the home page", () => {
    expect(siteSchema("es")[0]).toMatchObject({ "@type": "Organization", sameAs: ["https://advantage.com"] });
  });

  it("can't be closed early by text in the data", () => {
    expect(jsonLd({ x: "</script><b>" })).not.toContain("</script>");
  });
});

describe("sitemap", () => {
  it("lists home, locations, affiliates and each location in both languages", async () => {
    const { default: sitemap } = await import("@/app/sitemap");
    const urls = (await sitemap()).map((e) => e.url);
    for (const p of ["/en", "/es", "/en/locations", "/es/affiliates", "/en/locations/mia", "/es/locations/east-end"]) {
      expect(urls.some((u) => u.endsWith(p)), p).toBe(true);
    }
    expect(urls.some((u) => /results|book|manage|policies/.test(u))).toBe(false);
  });
});
