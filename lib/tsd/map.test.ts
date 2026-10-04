import { describe, expect, it } from "vitest";
import { timeZoneOf } from "@/lib/geo";
import { mapLocation, mapOptionalService, mapReservation, pickupPosition } from "./map";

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

describe("mapLocation: Advantage name and IATA code", () => {
  // Advantage, 2026-09-29: show "Advantage <city>" (never the affiliate's company) and, at an
  // airport, the IATA code rather than TSD's ID. Live values below.
  const loc = (id: string, name: string | undefined, city: string, state?: string) =>
    mapLocation({ RentalLocationID: id, RentalLocationName: name, AddressCity: city, AddressState: state, AddressCountry: "US" });

  it("shows the Advantage name and the IATA code, not the affiliate or TSD's ID", () => {
    expect(loc("FLL", "Capital Rent a Car", "FORT LAUDERDALE", "FL")).toMatchObject({ name: "Advantage Fort Lauderdale", code: "FLL" });
    expect(loc("MIAADV", "Advantage Miami", "MIAMI", "FL")).toMatchObject({ name: "Advantage Miami", code: "MIA" });
    expect(loc("SJU", "United Car and Truck Rental", "CAROLINA")).toMatchObject({ name: "Advantage San Juan", code: "SJU" });
  });

  it("names the place travellers know, in both languages", () => {
    expect(loc("MEX", "CDMX - AICM - TERMINAL 1", "CIUDAD DE MEXICO").names).toEqual({ en: "Advantage Mexico City", es: "Advantage Ciudad de México" });
    expect(loc("OTP", "Getgo SRL", "OTOPENI").names.es).toBe("Advantage Bucarest");
  });

  it("gives a city office no code", () => {
    expect(loc("LCAC01", "Advantage Nicosia Downtown", "Nicosia")).toMatchObject({ name: "Advantage Nicosia Downtown", code: undefined });
  });

  it("for a location TSD adds later: its city, and its ID as the code when it looks like one", () => {
    expect(loc("ABQ", "Some Affiliate LLC", "ALBUQUERQUE", "NM")).toMatchObject({ name: "Advantage Albuquerque", code: "ABQ" });
    // Never a TSD ID as the city: with nothing to go on, just "Advantage".
    expect(loc("XYZ01", "", "", "")).toMatchObject({ name: "Advantage", code: undefined });
  });

  it("still keeps the state code in a city (live: IAH is \"HOUSTON TX\")", () => {
    expect(loc("IAH", "", "HOUSTON TX", "TX").address.city).toBe("Houston TX");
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

describe("pickupPosition: terminal, shuttle or city office", () => {
  // Advantage (2026-09-30): every airport reads "Counter in terminal" or "Shuttle from terminal".
  it("follows the identity table where TSD is wrong", () => {
    expect(pickupPosition("ZTH", "city")).toBe("in");
    expect(pickupPosition("GCM", "off")).toBe("in");
    expect(pickupPosition("MCO", "in")).toBe("off");
    expect(pickupPosition("DT1", "in")).toBe("city");
    expect(pickupPosition("TIA2", "off")).toBe("city");
    // Tulum's counter is in the terminal (Advantage, 2026-10-03); TSD has no flag for it.
    expect(pickupPosition("TQO", "none")).toBe("in");
  });

  it("never shows an airport in the table as a city office", () => {
    expect(pickupPosition("IAH", "city")).toBe("off");
    expect(pickupPosition("FLL", "none")).toBe("off");
  });

  it("keeps TSD's flag for an office with no code, and for a location TSD adds later", () => {
    expect(pickupPosition("LCAC01", "none")).toBe("city");
    expect(pickupPosition("ABQ", "city")).toBe("city");
    expect(pickupPosition("MIA", "north")).toBe("north");
  });

  it("is applied when mapping a TSD location", () => {
    expect(mapLocation({ RentalLocationID: "ZTH", AirportIndicator: "0", AddressCity: "ZAKYNTHOS" }).airport).toBe("in");
  });
});

describe("mapLocation: corrections for Advantage (2026-09-30)", () => {
  it("never shows the affiliate's own phone: the site uses the 1-800 line", () => {
    expect(mapLocation({ RentalLocationID: "MIA", PhoneNumber: "305-555-0100" }).phone).toBeUndefined();
  });

  it("puts Vancouver Downtown in Canada, whatever TSD's country says", () => {
    const l = mapLocation({ RentalLocationID: "DT1", AddressCountry: "US", AddressCountryName: "United States" });
    expect(l.address).toMatchObject({ country: "CA", state: "BC", countryName: undefined });
    expect(timeZoneOf(l.address)).toBe("America/Vancouver");
  });
});
