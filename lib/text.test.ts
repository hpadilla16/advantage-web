import { describe, expect, it } from "vitest";
import { sentenceCase } from "./text";

describe("sentenceCase", () => {
  it("turns TSD capitals into sentence case", () => {
    expect(sentenceCase("FLORIDA SURCHARGE")).toBe("Florida surcharge");
    expect(sentenceCase("TIRE AND BATTERY FEE")).toBe("Tire and battery fee");
    expect(sentenceCase("STATE TAX")).toBe("State tax");
  });

  it("keeps known acronyms", () => {
    expect(sentenceCase("IVA")).toBe("IVA");
    expect(sentenceCase("CFC SURCHARGE")).toBe("CFC surcharge");
    expect(sentenceCase("MEXICO TPL (LAW)")).toBe("Mexico TPL (law)");
  });

  it("leaves mixed-case text alone", () => {
    expect(sentenceCase("Mexico third-party liability (required by law)")).toBe("Mexico third-party liability (required by law)");
  });
});

describe("countryLabel", () => {
  it("names the country in the reader's language from TSD's code", async () => {
    const { countryLabel } = await import("./text");
    expect(countryLabel("MX", "MEXICO", "en")).toBe("Mexico");
    expect(countryLabel("MX", "MEXICO", "es")).toBe("México");
    expect(countryLabel("USA", "UNITED STATES", "es")).toBe("Estados Unidos");
    expect(countryLabel(undefined, "UNITED STATES", "en")).toBe("United States");
    expect(countryLabel("", undefined, "en")).toBe("");
  });
});
