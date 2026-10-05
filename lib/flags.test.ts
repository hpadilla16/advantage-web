import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { FLAG_FILES, flagSrc } from "./flags";

describe("country flags", () => {
  it("has a file in public/flags for every flag it names", () => {
    for (const file of Object.values(FLAG_FILES)) {
      expect(existsSync(path.join(process.cwd(), "public", "flags", file)), file).toBe(true);
    }
  });

  it("covers every country Advantage operates in (2026-10-05)", () => {
    for (const c of ["US", "PR", "AL", "AU", "CA", "KY", "CR", "CY", "GR", "GT", "JM", "MX", "RO"]) {
      expect(flagSrc(c), c).toMatch(/^\/flags\/[a-z]{2}\.(svg|png)$/);
    }
  });

  it("takes TSD's three-letter codes too, and has no flag for an unknown country", () => {
    expect(flagSrc("MEX")).toBe("/flags/mx.png");
    expect(flagSrc("usa")).toBe("/flags/us.svg");
    expect(flagSrc("FR")).toBeUndefined();
    expect(flagSrc(undefined)).toBeUndefined();
  });
});
