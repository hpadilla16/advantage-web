import { describe, expect, it } from "vitest";
import { classifyReject, TsdError } from "./errors";

describe("classifyReject", () => {
  it.each([
    ["CLOSED ON PICKUP DATE OR TIME", "closed"],
    ["CLOSED ON RETURN DATE OR TIME ", "closed"],
    ["BOOKING MUST BE MADE 24 HOURS IN ADVANCE", "lead_time"],
    ["ONE WAY NOT ALLOWED", "one_way_not_allowed"],
    ["NO RATES FOUND", "no_rates"],
    ["NO RATES AVAILABLE", "no_rates"],
    ["RATES BLOCKED (HOURLY)", "no_rates"],
    ["CLASS BLOCKED FOR THIS TIME PERIOD", "class_unavailable"],
    ["RATE CODE INVALID", "invalid_code"],
    ["CID IS NOT VALID", "invalid_code"],
    ["CREDIT CARD REQUIRED", "card_required"],
    ["DUPLICATE BOOKING FOUND ", "duplicate"],
    // Live TSD, REQREZ for a number that doesn't exist (MCO, 2026-09-26).
    ["REQREZ- No Match Found", "not_found"],
    ["THE RESERVATION IS ALREADY CANCELLED", "already_cancelled"],
    ["THE RESERVATION HAS BEEN OPENED INTO AN AGREEMENT AND CANNOT BE CANCELLED", "opened_into_agreement"],
    ["051 - DECLINED", "card_declined"],
    ["00E - CARD EXPIRED", "card_declined"],
    ["TOO FAR INTO THE FUTURE", "too_far"],
    ["PICKUP TIME HAS PASSED", "pickup_passed"],
    ["RESERVATION NOT FOUND", "not_found"],
    ["INVALID CUSTOMER NUMBER OR PASSCODE", "auth"],
    ["Cannot Validate Sender Profile", "auth"],
    ["LOCATION NOT OFFERED: TPAADV", "location_unavailable"],
    // Live TSD wording, 2026-09-25, and the spec's phrases behind TSD's prefixes.
    ["ERROR: BOOKING MUST BE MADE 24 HOURS IN ADVANCE", "lead_time"],
    ["REQRAT - PICKUP TIME HAS PASSED", "pickup_passed"],
    ["ADDREZ - DUPLICATE BOOKING FOUND", "duplicate"],
    ["051 - DECLINE", "card_declined"],
    ["REQRAT - No rates found.", "no_rates"],
    ["ERROR: PICKUP DATE HOURS: CLOSED.", "closed"],
    ["ERROR: RETURN DATE HOURS: CLOSED.", "closed"],
    ["Company Not Found", "invalid_code"],
    ["ERROR: Company Not Found", "invalid_code"],
    // Live TSD, 2026-09-30: a dash after ERROR (it showed "system down").
    ["ERROR - One way not allowed.", "one_way_not_allowed"],
    ["SOMETHING NEW FROM TSD", "unknown"],
  ])("%s → %s", (reason, kind) => {
    expect(classifyReject(reason)).toBe(kind);
  });
});

describe("TsdError: 'No Match Found'", () => {
  it("means no such reservation only on a lookup or cancel", () => {
    expect(new TsdError("REQREZ", "REQREZ- No Match Found").kind).toBe("not_found");
    expect(new TsdError("REQCAN", "REQCAN- No Match Found").kind).toBe("not_found");
    expect(new TsdError("REQRAT", "REQRAT - No Match Found").kind).toBe("unknown");
    expect(new TsdError("ADDREZ", "ADDREZ - No Match Found").kind).toBe("unknown");
  });
});
