import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { classPhoto } from "./photos";

describe("classPhoto", () => {
  it("picks a stand-in by body type and size", () => {
    for (const c of ["ECAR", "CCAR", "ICAR", "SCAR", "FCAR", "STAR"]) expect(classPhoto(c)).toBe("/fleet/interim/sedan.jpg");
    expect(classPhoto("CFAR")).toBe("/fleet/interim/small-suv.jpg");
    expect(classPhoto("IFAR")).toBe("/fleet/interim/suv.jpg");
    expect(classPhoto("SFAR")).toBe("/fleet/interim/large-suv.jpg");
    expect(classPhoto("FFAR")).toBe("/fleet/interim/large-suv.jpg");
    expect(classPhoto("MVAR")).toBe("/fleet/interim/minivan.jpg");
    expect(classPhoto("FVAR")).toBe("/fleet/interim/passenger-van.jpg");
  });

  it("keeps the placeholder where no photo fits", () => {
    for (const c of ["XXAR", "PPAR", "FKAR", "", "E"]) expect(classPhoto(c)).toBeUndefined();
  });

  it("every photo it names exists", () => {
    const codes = ["ECAR", "CFAR", "IFAR", "SFAR", "MVAR", "FVAR"];
    for (const c of codes) expect(existsSync(join(process.cwd(), "public", classPhoto(c)!))).toBe(true);
  });
});
