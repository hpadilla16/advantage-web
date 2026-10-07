import { INTERIM_PHOTOS_SERVED } from "./interim-flag";
import { indexingEnabled } from "@/lib/seo-switch";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import robots from "@/app/robots";
import nextConfig from "@/next.config";
import AU_PHOTOS from "./au-photos.json";
import CLASS_PHOTOS from "./class-photos.json";
import { AU_DIR, classPhoto, CLASSES_DIR, INTERIM_DIR } from "./photos";

const src = (code: string) => classPhoto(code)?.src;

describe("classPhoto", () => {
  it("serves Advantage's own photo for a class it covers", () => {
    // Covered by the fleet master; the file lives under /fleet/classes.
    for (const c of ["ECAR", "CCAR", "ICAR", "FCAR", "CFAR", "IFAR", "SFAR", "FFAR", "MVAR"]) {
      const p = classPhoto(c);
      expect(p, c).toMatchObject({ kind: "class" });
      expect(p!.src.startsWith(CLASSES_DIR + "/"), c).toBe(true);
    }
    expect(classPhoto("ecar")?.src).toBe(classPhoto("ECAR")?.src); // case-insensitive
  });

  it("shows the drawn placeholder, never an unlicensed stand-in, for a class the set doesn't cover", () => {
    // WCAR/NCAR/RCAR aren't in Advantage's set (Hector, 2026-10-07: no interim photos on advantage.com).
    // Cars, an SUV and minivans Advantage's set doesn't cover, and Australia's missing classes.
    for (const c of ["WCAR", "NCAR", "RCAR", "UFAR", "MVAH", "FKAX", "LFAX"]) expect(classPhoto(c), c).toBeUndefined();
  });

  it("keeps the placeholder for specials, uncovered convertibles/pickups, and junk", () => {
    // Specials (X) keep the placeholder even though the master lists an XXAR image.
    // ITAR/PKAR aren't in the master and are a convertible/pickup, which have no body-type stand-in.
    for (const c of ["XXAR", "XFAR", "ITAR", "PKAR", "", "E"]) expect(classPhoto(c), c).toBeUndefined();
    // But a convertible Advantage *does* have a photo for shows it (STAR is in the master).
    expect(classPhoto("STAR")).toMatchObject({ kind: "class" });
  });

  it("every class photo it names exists on disk, and none is empty", () => {
    for (const [code, file] of Object.entries(CLASS_PHOTOS as Record<string, string>)) {
      expect(existsSync(join(process.cwd(), "public", CLASSES_DIR, file)), `${code} -> ${file}`).toBe(true);
    }
    for (const c of ["ECAR", "CFAR", "IFAR", "SFAR", "MVAR"]) {
      expect(existsSync(join(process.cwd(), "public", src(c)!))).toBe(true);
    }
  });
});

describe("classPhoto in Australia (Advantage's photos, 2026-10-04)", () => {
  it("shows Australia's own car for the classes its locations offer", () => {
    // The live AU classes (2026-10-05) with an unbranded photo from Advantage.
    for (const c of ["CFAR", "IFAR", "SFAR"]) {
      expect(classPhoto(c, "AU")?.src, c).toBe(`${AU_DIR}/${(AU_PHOTOS as Record<string, string>)[c]}`);
      expect(classPhoto(c, "AUS")?.src, c).toBe(classPhoto(c, "AU")?.src);
    }
  });

  it("leaves every other country, and a class Australia has no photo for, as before", () => {
    for (const c of ["CDAR", "IFAR", "SFAR"]) {
      expect(classPhoto(c, "US")).toEqual(classPhoto(c));
      expect(classPhoto(c, "MX")).toEqual(classPhoto(c));
    }
    expect(classPhoto("PKAX", "AU")).toEqual(classPhoto("PKAX"));
    expect(classPhoto("FKAX", "AU")).toEqual(classPhoto("FKAX"));
    // The Polo's photo isn't clean enough yet, and the operator-liveried ones aren't used: the
    // global photos serve.
    for (const c of ["CDAR", "FPAX", "IDAR", "SDAR", "LFAX", "IVAX"]) expect(classPhoto(c, "AU"), c).toEqual(classPhoto(c));
  });

  it("keeps specials photo-less there too: they read 'assigned at pickup'", () => {
    for (const c of ["XFAX", "XCAC", "XCAE", "XXAR"]) expect(classPhoto(c, "AU"), c).toBeUndefined();
  });

  it("every Australian photo it names exists on disk", () => {
    for (const [code, file] of Object.entries(AU_PHOTOS as Record<string, string>)) {
      expect(existsSync(join(process.cwd(), "public", AU_DIR, file)), `${code} -> ${file}`).toBe(true);
    }
  });
});

/**
 * The body-type interim stand-ins are not licensed for a public site. While classPhoto can still
 * return one (for a class Advantage's own set doesn't cover), the site must stay out of search
 * engines. Turning indexing on fails here.
 */
describe("interim stand-ins stay behind noindex", () => {
  it("the launch switch knows interim photos can be served, and refuses to index", () => {
    expect(INTERIM_PHOTOS_SERVED).toBe(!!usesInterim);
    if (!usesInterim) return;
    // Even fully switched on, on Advantage's domain, indexing stays off.
    expect(indexingEnabled({ SITE_INDEX: "on", SITE_URL: "https://www.advantage.com" })).toBe(false);
  });

  // A class with no Advantage photo, so it still resolves to an interim stand-in.
  const usesInterim = src("WCAR")?.startsWith(INTERIM_DIR);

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
