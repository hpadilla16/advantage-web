import { describe, expect, it } from "vitest";
import { affiliateFormEnabled } from "./delivery";

describe("affiliateFormEnabled", () => {
  it("stays off while no email service is set up, even if switched on", () => {
    expect(affiliateFormEnabled({})).toBe(false);
    expect(affiliateFormEnabled({ AFFILIATE_FORM: "on" })).toBe(false);
  });
});
