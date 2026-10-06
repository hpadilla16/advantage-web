import { describe, expect, it } from "vitest";
import en from "./en.json";
import es from "./es.json";
import { faqFor, formatDate, formatMoney, formatTime, translator } from "./index";

describe("i18n", () => {
  it("has the same keys in English and Spanish", () => {
    expect(Object.keys(es).sort()).toEqual(Object.keys(en).sort());
  });

  it("translates with variables and falls back to the key", () => {
    const t = translator("es");
    expect(t("res.count", { n: 3, loc: "CUN" })).toBe("3 autos en CUN");
    expect(t("no.such.key")).toBe("no.such.key");
  });

  it("formats money in cents for each locale", () => {
    expect(formatMoney(5743, "USD", "en")).toBe("$57.43");
    expect(formatMoney(5743, "USD", "es")).toBe("$57.43");
    expect(formatMoney(100000, "USD", "es", true)).toBe("$1,000");
    expect(formatMoney(-550, "USD", "en")).toBe("-$5.50");
    // Advantage's choice: a plain "$" whatever the location's currency, as advantage.com does.
    expect(formatMoney(123456, "EUR", "en")).toBe("$1,234.56");
    expect(formatMoney(6699, "CAD", "en")).toBe("$66.99");
    expect(formatMoney(24958, "AUD", "es")).toBe("$249.58");
  });

  it("formats dates without shifting the day", () => {
    expect(formatDate("2026-10-17", "en")).toBe("Sat, Oct 17");
    expect(formatTime("13:30", "en")).toBe("1:30 PM");
    expect(formatTime(600, "es")).toBe("10:00");
    // A whole day reads "12:00 AM – 11:59 PM", not "12:00 AM – 12:00 AM" (Advantage, 2026-10-06).
    expect(formatTime(0, "en")).toBe("12:00 AM");
    expect(formatTime(1439, "en")).toBe("11:59 PM");
    expect(formatTime("24:00", "en")).toBe("11:59 PM");
    expect(formatTime(1439, "es")).toBe("23:59");
  });

  it("serves the FAQ in both languages", () => {
    expect(faqFor("en").length).toBe(faqFor("es").length);
    expect(faqFor("es")[0].question).toMatch(/¿/);
  });
});
