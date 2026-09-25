import { describe, expect, it } from "vitest";
import { classInfo, debitAllowed, sizeRank } from "./acriss";

describe("ACRISS codes", () => {
  it("groups by body type and labels by category", () => {
    expect(classInfo("ECAR")).toMatchObject({ group: "cars", label: { en: "Economy" } });
    expect(classInfo("CFAR")).toMatchObject({ group: "suvs", label: { en: "Compact SUV", es: "SUV compacto" } });
    expect(classInfo("MVAR")).toMatchObject({ group: "vans", label: { en: "Minivan" } });
    expect(classInfo("xxar").code).toBe("XXAR");
    expect(classInfo("STAR").group).toBe("cars"); // convertible
    expect(classInfo("PPAR").group).toBe("other"); // pickup
    expect(classInfo("FHAR").group).toBe("other"); // motor home
  });

  it("applies Advantage's debit rule: Economy–Full-size cars and up to Intermediate SUVs", () => {
    for (const ok of ["ECAR", "CCAR", "ICAR", "SCAR", "FCAR", "CFAR", "IFAR"]) expect(debitAllowed(ok)).toBe(true);
    for (const no of ["FFAR", "SFAR", "PFAR", "LCAR", "PCAR", "MVAR", "XXAR"]) expect(debitAllowed(no)).toBe(false);
  });

  it("orders by size", () => {
    expect(["SFAR", "ECAR", "IFAR", "CCAR"].sort((a, b) => sizeRank(a) - sizeRank(b))).toEqual(["ECAR", "CCAR", "IFAR", "SFAR"]);
  });
});
