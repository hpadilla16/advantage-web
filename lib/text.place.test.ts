import { describe, expect, it } from "vitest";
import { placeName } from "./text";

describe("placeName", () => {
  it("title-cases the names TSD sends in capitals (live data, 2026-09-28)", () => {
    expect(placeName("ADVANTAGE ORLANDO")).toBe("Advantage Orlando");
    expect(placeName("OLYMPIC DAM")).toBe("Olympic Dam");
    expect(placeName("  SAN   JUAN ")).toBe("San Juan");
  });

  it("keeps the location's code and small words, and capitalises hyphenated parts", () => {
    expect(placeName("SJU AIRPORT", ["SJU"])).toBe("SJU Airport");
    expect(placeName("ISLA DE MARGARITA")).toBe("Isla de Margarita");
    expect(placeName("WINSTON-SALEM")).toBe("Winston-Salem");
    expect(placeName("MCALLEN")).toBe("McAllen");
    expect(placeName("MACON")).toBe("Macon");
  });

  it("leaves mixed case and empty values alone", () => {
    expect(placeName("Tirana")).toBe("Tirana");
    expect(placeName("")).toBe("");
    expect(placeName(undefined)).toBe("");
  });
});
