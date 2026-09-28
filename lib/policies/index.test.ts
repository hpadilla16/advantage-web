import { describe, expect, it } from "vitest";
import type { Policy } from "@/lib/domain/types";
import { policiesFor } from ".";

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
