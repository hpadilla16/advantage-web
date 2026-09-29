import { describe, expect, it } from "vitest";
import type { Policy } from "@/lib/domain/types";
import { policiesFor, withoutEmails } from ".";

const p = (type: string, language = "ENGLISH", text = type): Policy => ({ type, language, text });

describe("policiesFor", () => {
  it("puts the most-read terms first and keeps TSD's order for the rest", () => {
    const out = policiesFor([p("SHUTTLE"), p("SMOKING"), p("AGE"), p("CANCELLATION"), p("ONE WAY")], "en");
    expect(out.map((x) => x.type)).toEqual(["CANCELLATION", "AGE", "ONE WAY", "SHUTTLE", "SMOKING"]);
  });

  it("shows the renter's language, falling back to English", () => {
    const all = [p("AGE", "ENGLISH", "en"), p("AGE", "SPANISH", "es")];
    expect(policiesFor(all, "es")[0].text).toBe("es");
    expect(policiesFor([p("AGE", "ENGLISH", "en")], "es")[0].text).toBe("en");
  });

  it("keeps the first of a repeated category", () => {
    const out = policiesFor([p("AGE", "ENGLISH", "first"), p("age", "ENGLISH", "second")], "en");
    expect(out.map((x) => x.text)).toEqual(["first"]);
  });
});

describe("no email in policy text", () => {
  // Live DT1 (2026-09-29): "For more information contact us on <a personal gmail address>".
  it("points to the phone instead of any address an operator typed", () => {
    const out = policiesFor([p("ONE WAY", "ENGLISH", "For more information contact us on someone.personal@gmail.com")], "es", "360-555-0100");
    // English policy on the Spanish page: the replacement follows the policy's language.
    expect(out[0].text).toBe("For more information contact us on 360-555-0100");
    expect(withoutEmails("Escríbenos a a.b@x.mx.", "es")).toBe("Escríbenos a el 1-800-777-5500.");
  });
});
