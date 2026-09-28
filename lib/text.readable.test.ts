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

  it("leaves mixed-case text alone", () => {
    expect(readable("Cancel free up to 24 hours before pickup.")).toBe("Cancel free up to 24 hours before pickup.");
  });
});
