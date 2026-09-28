import { describe, expect, it } from "vitest";
import { termsFingerprint } from "./consent";

const p = (type: string, text: string, language = "ENGLISH") => ({ type, text, language });

describe("termsFingerprint", () => {
  it("ignores order and whitespace", () => {
    const a = termsFingerprint([p("AGE", "Must be 21."), p("CANCELLATION", "72 hours.")]);
    const b = termsFingerprint([p("CANCELLATION", "72   hours.\n"), p("age", "Must be 21.")]);
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{12}$/);
  });

  it("changes when the terms text changes", () => {
    expect(termsFingerprint([p("CANCELLATION", "72 hours.")])).not.toBe(termsFingerprint([p("CANCELLATION", "24 hours.")]));
  });
});
