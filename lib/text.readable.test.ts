import { describe, expect, it } from "vitest";
import { readable } from "./text";

describe("readable", () => {
  it("turns TSD's capitals into sentences", () => {
    expect(readable("72 HOUR ADVANCE CANCELLATION REQUIRED TO AVOID A $50.00 FEE. PLEASE CALL AHEAD.")).toBe(
      "72 hour advance cancellation required to avoid a $50.00 fee. Please call ahead.",
    );
  });

  it("keeps rental acronyms and starts a sentence after a line break", () => {
    expect(readable("OUR MLI AND CDW ARE MANDATORY.\nPROOF OF COVERAGE IS REQUIRED")).toBe(
      "Our MLI and CDW are mandatory.\nProof of coverage is required",
    );
  });

  // Real SJU text (fleet master, 2026-09-28).
  it("keeps the brand, card networks and days capitalised", () => {
    expect(readable("VISA, MASTER CARD AND AMERICAN EXPRESS CREDIT CARDS ACCEPTED.")).toBe(
      "Visa, Master card and American Express credit cards accepted.",
    );
    expect(readable("HOURS OF OPERATION ARE FROM 8AM TO 8PM MONDAY TO SUNDAY.")).toBe(
      "Hours of operation are from 8AM to 8PM Monday to Sunday.",
    );
    expect(readable("A BRANDED ADVANTAGE VAN WILL WAIT FOR YOU. THANK YOU FOR BOOKING ADVANTAGE.")).toBe(
      "A branded Advantage van will wait for you. Thank you for booking Advantage.",
    );
  });

  it("keeps currencies, dotted abbreviations and codes in parentheses; 'us' stays a pronoun", () => {
    expect(readable("8EUR PER DAY WITHIN THE U.S. ONLY. CALL US AT THE COUNTER (SJU).")).toBe(
      "8EUR per day within the U.S. only. Call us at the counter (SJU).",
    );
  });

  it("handles accented capitals", () => {
    expect(readable("CANCELACIÓN CON 72 HORAS.")).toBe("Cancelación con 72 horas.");
  });

  it("leaves mixed-case text alone", () => {
    expect(readable("Cancel free up to 24 hours before pickup.")).toBe("Cancel free up to 24 hours before pickup.");
  });
});
