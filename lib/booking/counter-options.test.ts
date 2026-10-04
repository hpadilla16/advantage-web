import { describe, expect, it } from "vitest";
import { isCounterOption } from "./counter-options";

const x = (description: string, category: "other" | "additional-driver" | "liability" | "damage-waiver" = "other", code = "") => ({ description, category, code });

describe("counter options shown while booking", () => {
  it("keeps an additional driver and a child seat", () => {
    for (const d of [
      "Additional Driver",
      "Additional Driver Fee",
      "Additional Driver Surcharge",
      "Cargo por conductor adicional",
      "Tasa conductor adicional",
      "Child Seat Fee",
      "Add'l Driver",
      "Addtl Driver",
      "Add. Driver",
      "Childseat",
      "Child Seat",
      "Booster Seat",
      "Baby Seat",
      "Conductor adicional",
      "Silla para niño",
      "Asiento infantil",
    ]) {
      expect(isCounterOption(x(d)), d).toBe(true);
    }
    expect(isCounterOption(x("Extra person", "additional-driver"))).toBe(true);
  });

  it("drops GPS, protection, toll packages and fees already in the total", () => {
    for (const d of ["GPS", "Energy Recovery Fee", "License Fee", "Airport Fee", "Toll Admin Fee", "Toll Service Fee", "Toll violation", "Cargo por peaje"]) {
      expect(isCounterOption(x(d)), d).toBe(false);
    }
    expect(isCounterOption(x("Supplement Liability", "liability"))).toBe(false);
    // Toll packages are bought at the counter (Advantage, 2026-10-03): one line, not a priced row.
    for (const d of ["Toll Pass", "Toll Pass Fee", "SunPass", "EZ-Pass", "E-Pass", "PlatePass", "Pase de peaje"]) {
      expect(isCounterOption(x(d)), d).toBe(false);
    }
    expect(isCounterOption(x("Collision Damage Waiver", "damage-waiver"))).toBe(false);
  });

  it("matches the live extras lists (2026-09-25 captures)", () => {
    const shown = (rows: [string, string][]) => rows.filter(([code, d]) => isCounterOption({ code, description: d, category: "other" })).map(([c]) => c);
    // MIAADV
    expect(shown([["TOLL", "SUNPASS"]])).toEqual([]);
    // YYZ
    expect(
      shown([
        ["ADD", "Additional Driver"],
        ["CHILDSEAT", "Childseat"],
        ["ERF", "Energy Recovery Fee"],
        ["GPS", "GPS"],
        ["VLATR", "License Fee"],
        ["SLI", "Supplement Liability"],
        ["UAGE", "Underage"],
      ]),
    ).toEqual(["ADD", "CHILDSEAT"]);
    // LIR
    expect(
      shown([
        ["ADD", "Additional Driver"],
        ["BABY", "Baby Seat"],
        ["ENV", "Environmental Fee"],
        ["CDW", "Minimum CDW"],
        ["RACK", "Rack"],
        ["SIM", "SIM Card"],
        ["TPL20", "TPL20"],
        ["UAGE", "Underage"],
        ["VLF", "Vehicle License Fee"],
        ["WIFI", "WiFi"],
      ]),
    ).toEqual(["ADD", "BABY"]);
    // CED
    expect(shown([["RFF", "Registration Recovery Fee"]])).toEqual([]);
  });
});
