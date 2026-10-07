import { describe, expect, it } from "vitest";
import { LEGACY_REDIRECTS } from "./legacy-redirects";
import LEGACY_URLS from "./legacy-urls.json";

/** Where a path goes: the redirect that matches it (exact, or a "/:path*" prefix rule), after Next drops the trailing slash. */
function destination(raw: string): string | undefined {
  const path = raw.length > 1 ? raw.replace(/\/$/, "") : raw;
  for (const r of LEGACY_REDIRECTS) {
    if (r.source === path) return r.destination;
    const base = r.source.endsWith("/:path*") ? r.source.slice(0, -"/:path*".length) : undefined;
    if (base && (path === base || path.startsWith(base + "/"))) return r.destination;
  }
  return undefined;
}

describe("advantage.com's WordPress addresses (sitemap, 2026-10-07)", () => {
  it("every one lands on a page of this site, not a 404", () => {
    const missing = (LEGACY_URLS as string[]).filter((p) => p !== "/" && !destination(p));
    expect(missing).toEqual([]);
    expect((LEGACY_URLS as string[]).length).toBeGreaterThan(290);
  });

  it("sends locations to their new pages and the privacy policy to its new page, permanently", () => {
    expect(destination("/orlando-airport-car-rental/")).toBe("/en/locations/mco");
    expect(destination("/sju-puerto-rico-airport-car-rental/")).toBe("/en/locations/sju");
    expect(destination("/lcac01-nicosia-downtown/")).toBe("/en/locations/nicosia-downtown");
    expect(destination("/atlanta-airport-car-rental/")).toBe("/en/locations");
    expect(destination("/privacy-policy/")).toBe("/en/privacy-policy");
    expect(destination("/view-booking/")).toBe("/en/manage");
    expect(LEGACY_REDIRECTS.find((r) => r.source === "/privacy-policy")?.permanent).toBe(true);
  });

  it("holds the blog temporarily until its posts are imported at the same addresses", () => {
    expect(destination("/blog/how-to-rent-a-car/")).toBe("/en");
    expect(LEGACY_REDIRECTS.filter((r) => r.source.startsWith("/blog")).every((r) => !r.permanent)).toBe(true);
  });

  it("never redirects this site's own pages", () => {
    for (const own of ["/en", "/es", "/en/locations", "/en/manage", "/en/privacy-policy", "/api/rates"]) {
      expect(LEGACY_REDIRECTS.some((r) => r.source === own || own.startsWith(r.source.replace("/:path*", "/"))), own).toBe(false);
    }
  });
});
