import { describe, expect, it } from "vitest";
import { mapLocation, mapOptionalService, mapReservation } from "./map";

const extra = (code: string, desc: string, type = "CUSTOM") =>
  mapOptionalService({ ExtraCode: code, ExtraDesc: desc, ExtraAmount: "24.95", ExtraCalcType: "DAILY", ExtraChargeType: type });

describe("mapOptionalService: underage fee", () => {
  it("recognises the underage fee however the location set it up in TSD", () => {
    // Live (2026-09-25): YYZ and LIR use code UAGE, "Underage"; advantage.com shows "Under Age Driver".
    for (const [code, desc, type] of [
      ["UAGE", "Underage", "CUSTOM"],
      ["UAGE", "Under Age Driver", "OTHER"],
      ["YD", "Young Driver Fee", "CUSTOM"],
      ["UNDER", "UNDERAGE DRIVER 21-24", "UNDERAGE"],
      ["YRF", "Young Renter Fee", "CUSTOM"],
      ["U25", "Driver Under 25", "CUSTOM"],
      ["CJ", "Conductor joven", "CUSTOM"],
      ["CME", "Cargo conductor menor de 25", "CUSTOM"],
    ]) {
      expect(extra(code, desc, type).category, `${code} ${desc}`).toBe("underage");
    }
  });

  it("leaves other extras alone", () => {
    for (const [code, desc] of [
      ["ADD", "Additional Driver"],
      ["GPS", "GPS"],
      ["ERF", "Energy Recovery Fee"],
      ["SD", "Senior Driver"],
      ["U21", "UNDER 21"],
      ["YS", "Youth Seat"],
      ["EDAD", "Cargo por edad"],
      ["SIL", "Silla para menor de edad"],
    ]) {
      expect(extra(code, desc).category).toBe("other");
    }
  });
});

describe("mapReservation: booking channel", () => {
  const channel = (IATA?: string, TourOperator?: string) =>
    mapReservation("WAD017D619", { ReservationStatus: "ACTIVE", IATA, TourOperator }).reservation.bookedThroughThirdParty;

  it("treats TSD's own web connection (this site, advantage.com) as direct", () => {
    // Live REQREZ for a booking made through WebLink (MCO, 2026-09-26).
    expect(channel("WebLink", "NO")).toBe(false);
    expect(channel(undefined, "NO")).toBe(false);
  });

  it("treats an agency number or a tour operator as another site", () => {
    expect(channel("12345678", "NO")).toBe(true);
    expect(channel("WebLink", "YES")).toBe(true);
  });
});

describe("mapLocation: display name", () => {
  // Live (2026-09-28): TIA and CED came with no name ("CED · " in the search box), MCO in capitals.
  const loc = (id: string, name: string | undefined, city: string, state?: string) =>
    mapLocation({ RentalLocationID: id, RentalLocationName: name, AddressCity: city, AddressState: state, AddressCountry: "US" });

  it("falls back to the city, then the code, when TSD sends no name", () => {
    expect(loc("CED", "", "CEDUNA").name).toBe("Ceduna");
    expect(loc("TIA", undefined, "Tirana").name).toBe("Tirana");
    expect(loc("ZZZ", "", "").name).toBe("ZZZ");
  });

  it("makes capitalised names and cities readable", () => {
    const l = loc("MCO", "ADVANTAGE ORLANDO", "ORLANDO");
    expect(l.name).toBe("Advantage Orlando");
    expect(l.address.city).toBe("Orlando");
    expect(loc("OLP", "", "OLYMPIC DAM").name).toBe("Olympic Dam");
  });

  it("uses the city when the name is just the code (live: DFW, HOU, IAH)", () => {
    expect(loc("DFW", "DFW", "DALLAS", "TX").name).toBe("Dallas");
    expect(loc("CHA", "", "").name).toBe("CHA");
  });

  it("keeps the state code in a city (live: IAH is \"HOUSTON TX\")", () => {
    expect(loc("IAH", "", "HOUSTON TX", "TX").address.city).toBe("Houston TX");
    expect(loc("MSY", "", "NEW ORLEANS LA", "LA").address.city).toBe("New Orleans LA");
  });

  it("doesn't keep a code that is also a word at the start of the name", () => {
    expect(loc("LAS", "LAS VEGAS AIRPORT", "LAS VEGAS", "NV").name).toBe("Las Vegas Airport");
    expect(loc("SAN", "SAN DIEGO AIRPORT", "SAN DIEGO", "CA").name).toBe("San Diego Airport");
  });
});

describe("no location or operator email reaches the site", () => {
  // Advantage, 2026-09-29: many of these are people's own addresses; none may be shown or sent
  // to the browser (location pages, booking, manage, /api/locations).
  it("isn't read from TSD's location", () => {
    const l = mapLocation({ RentalLocationID: "FLL", RentalLocationName: "X", RentalLocationEmail: "owner.personal@example.com" });
    expect(JSON.stringify(l)).not.toContain("@");
  });

  it("isn't read from a reservation's operator either (manage booking)", () => {
    const { reservation } = mapReservation("WAD0000001", {
      ReservationStatus: "ACTIVE",
      RentalVendorDetails: { VendorName: "Capital Rent a Car", VendorEmailAddress: "owner.personal@example.com", PhoneNumber: "954-555-0100" },
    });
    expect(JSON.stringify(reservation.operator)).not.toContain("@");
  });
});
