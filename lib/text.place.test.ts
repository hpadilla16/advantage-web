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

  // Live TSD REQLOC (2026-09-25): these must not be garbled.
  it("keeps acronyms, codes and anything with digits or symbols as TSD sent them", () => {
    expect(placeName("CDMX - AICM - TERMINAL 1", ["MEX"])).toBe("CDMX - AICM - Terminal 1");
    expect(placeName("TERMINAL A+C", ["MTY"])).toBe("Terminal A+C");
    expect(placeName("RENT A CAR 3B", ["LIM"])).toBe("Rent a Car 3B");
    expect(placeName("GETGO SRL", ["OTP"])).toBe("Getgo SRL");
    expect(placeName("CARLEADER PC", ["ZTH"])).toBe("Carleader PC");
    expect(placeName("24SEVEN", ["LAX"])).toBe("24SEVEN");
  });

  it("reads abbreviations and possessives as words", () => {
    expect(placeName("ST LUCIA")).toBe("St Lucia");
    expect(placeName("ADVANTAGE'S LOT")).toBe("Advantage's Lot");
    expect(placeName("O'HARE")).toBe("O'Hare");
  });

  it("leaves mixed case and empty values alone", () => {
    expect(placeName("Tirana")).toBe("Tirana");
    expect(placeName("")).toBe("");
    expect(placeName(undefined)).toBe("");
  });
});
