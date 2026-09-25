import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import robots from "@/app/robots";
import nextConfig from "@/next.config";
import { classPhoto, INTERIM_DIR } from "./photos";

const src = (code: string) => classPhoto(code)?.src;

describe("classPhoto", () => {
  it("picks a stand-in by body type and size", () => {
    for (const c of ["ECAR", "CCAR", "ICAR", "SCAR", "FCAR", "icar"]) expect(src(c)).toBe("/fleet/interim/sedan.jpg");
    expect(src("CFAR")).toBe("/fleet/interim/small-suv.jpg");
    expect(src("IFAR")).toBe("/fleet/interim/suv.jpg");
    expect(src("SFAR")).toBe("/fleet/interim/large-suv.jpg");
    expect(src("FFAR")).toBe("/fleet/interim/large-suv.jpg");
    for (const c of ["MVAR", "IVAR", "SVAR", "PVAR", "mvar", "FMAR"]) expect(src(c)).toBe("/fleet/interim/minivan.jpg");
    for (const c of ["FVAR", "GVAR"]) expect(src(c)).toBe("/fleet/interim/passenger-van.jpg");
    for (const c of ["PCAR", "LCAR", "EC"]) expect(src(c)).toBe("/fleet/interim/sedan.jpg");
    expect(src("cfar")).toBe("/fleet/interim/small-suv.jpg");
    expect(src("IJAR")).toBe("/fleet/interim/suv.jpg");
    expect(src("SGAR")).toBe("/fleet/interim/large-suv.jpg");
    expect(classPhoto("ECAR")?.kind).toBe("interim");
  });

  it("keeps the placeholder where no photo fits", () => {
    // Specials, a special SUV, convertible, pickup, commercial van, junk.
    for (const c of ["XXAR", "XFAR", "STAR", "PPAR", "FKAR", "", "E"]) expect(classPhoto(c)).toBeUndefined();
  });

  it("every photo it names exists", () => {
    for (const c of ["ECAR", "CFAR", "IFAR", "SFAR", "MVAR", "FVAR"]) {
      expect(existsSync(join(process.cwd(), "public", src(c)!))).toBe(true);
    }
  });
});

/**
 * The interim photos are not licensed for a public site. While classPhoto can return one,
 * the site must stay out of search engines. Turning indexing on fails here: replace the
 * photos in lib/fleet/photos.ts first.
 */
describe("interim photos stay behind noindex", () => {
  const usesInterim = ["ECAR", "CFAR", "MVAR"].some((c) => src(c)?.startsWith(INTERIM_DIR));

  it("robots.txt disallows everything", () => {
    if (!usesInterim) return;
    const rules = [robots().rules].flat();
    expect(rules.some((r) => r?.userAgent === "*" && [r.disallow].flat().includes("/"))).toBe(true);
  });

  it("every response carries X-Robots-Tag: noindex", async () => {
    if (!usesInterim) return;
    const all = (await nextConfig.headers!()).find((h) => h.source === "/:path*");
    const tag = all?.headers.find((h) => h.key === "X-Robots-Tag")?.value ?? "";
    expect(tag).toMatch(/noindex/);
  });

  it("the footer still says the photos are stand-ins", () => {
    if (!usesInterim) return;
    const en = JSON.parse(readFileSync(join(process.cwd(), "lib/i18n/en.json"), "utf8"));
    expect(en["foot.note"]).toMatch(/stand-ins/);
  });
});
