import { describe, expect, it } from "vitest";
import { modelName, sentenceCase } from "./text";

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

describe("modelName", () => {
  it("drops TSD's own 'or similar', typos included", () => {
    expect(modelName("Nissan Versa or similar")).toBe("Nissan Versa");
    expect(modelName("Nissan Altima or simliar")).toBe("Nissan Altima");
    expect(modelName("Nissan Rogue or Similar")).toBe("Nissan Rogue");
    expect(modelName("Volkswagon Jetta or simliar")).toBe("Volkswagon Jetta");
    expect(modelName("Toyota RAV 4")).toBe("Toyota RAV 4");
    expect(modelName("Nissan Versa o similar")).toBe("Nissan Versa");
    expect(modelName("Nissan Versa (or similar)")).toBe("Nissan Versa");
    expect(modelName("Kia Rio, or similar.")).toBe("Kia Rio");
    // Not a trailing "or similar": leave it alone.
    expect(modelName("Similar Motors Roadster")).toBe("Similar Motors Roadster");
    expect(modelName(" or similar")).toBeUndefined();
    expect(modelName(undefined)).toBeUndefined();
  });
});
