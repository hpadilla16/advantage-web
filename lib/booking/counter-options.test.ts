import { describe, expect, it } from "vitest";
import { isCounterOption } from "./counter-options";

const x = (description: string, category: "other" | "additional-driver" | "liability" | "damage-waiver" = "other", code = "") => ({ description, category, code });

describe("counter options shown while booking", () => {
  it("keeps an additional driver, a child seat and a toll pass", () => {
    for (const d of ["Additional Driver", "Add'l Driver", "Childseat", "Child Seat", "Booster Seat", "Baby Seat", "Toll Pass", "SunPass", "Conductor adicional", "Silla para niño"]) {
      expect(isCounterOption(x(d)), d).toBe(true);
    }
    expect(isCounterOption(x("Extra person", "additional-driver"))).toBe(true);
  });

  it("drops GPS, protection and fees already in the total (live YYZ, 2026-09-30)", () => {
    for (const d of ["GPS", "Energy Recovery Fee", "License Fee", "Airport Fee"]) expect(isCounterOption(x(d)), d).toBe(false);
    expect(isCounterOption(x("Supplement Liability", "liability"))).toBe(false);
    expect(isCounterOption(x("Collision Damage Waiver", "damage-waiver"))).toBe(false);
  });
});
