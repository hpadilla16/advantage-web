import { describe, expect, it } from "vitest";
import type { Policy } from "@/lib/domain/types";
import { policiesFor, reflow, withoutEmails } from ".";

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
    expect(withoutEmails("Escríbenos a a.b@x.mx.", "es")).toBe("Escríbenos a 1-800-777-5500.");
  });
});

describe("reflow: policy text pasted with a break on every line", () => {
  it("makes the Cleaning policy one paragraph (Advantage, 2026-10-06)", () => {
    const pasted = [
      "You must return the vehicle in the same condition",
      "as it was in when you received it. The Supplier will",
      "charge you at their own rates for any excessive",
      "staining/soiling.",
    ].join("\n\n");
    expect(reflow(pasted)).toBe(
      "You must return the vehicle in the same condition as it was in when you received it. The Supplier will charge you at their own rates for any excessive staining/soiling.",
    );
    expect(reflow(["Windows line endings join the same way, as", "this line shows"].join("\r\n"))).toBe(
      "Windows line endings join the same way, as this line shows",
    );
  });

  it("joins after a line of 30+ characters only, and stays fast on a huge line", () => {
    expect(reflow(`${"a".repeat(30)}\nb`)).toBe(`${"a".repeat(30)} b`);
    expect(reflow(`${"a".repeat(29)}\nb`)).toBe(`${"a".repeat(29)}\nb`);
    const start = performance.now();
    reflow(`${"word ".repeat(40_000)}\nmore`);
    expect(performance.now() - start).toBeLessThan(500);
  });

  it("keeps real paragraphs and lists", () => {
    const keep = (lines: string[], sep = "\n") => expect(reflow(lines.join(sep))).toBe(lines.join(sep));
    keep(["First rule.", "Second rule."], "\n\n");
    keep(["Bring:", "- a licence", "- a card"]);
    keep(["Steps", "1. Call us", "2. Wait"]);
    // Breaks the live policies make on purpose (2026-10-06): a heading, a price list.
    keep(["CANCELLATION POLICY", "If your reservation is cancelled"]);
    keep(["Underage 20EUR per day", "75-85 Years 10EUR per day"]);
    keep(["Areas not allowed:", "Bovilla Lake", "Osumi Canyon"]);
    // Short lowercase list items aren't a wrapped line.
    keep(["Documents", "passport", "driver's licence", "credit card"]);
    keep(["Documentos", "pasaporte", "licencia de conducir"]);
  });
});
