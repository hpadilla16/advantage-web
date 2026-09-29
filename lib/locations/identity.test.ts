import { describe, expect, it } from "vitest";
import { ALWAYS_HIDDEN, advantageName, fullLabel, identityOf, shortLabel } from "./identity";

// The 31 active TSD locations on 2026-09-29 (live /api/locations).
const LIVE = [
  "TIA", "CED", "OLP", "PHE", "ZNE", "KTA", "YVR", "YYZ", "GCM", "EEO", "SMB", "LIR", "SJO", "LCA", "LCAC01", "ZTH",
  "GUA", "MBJ", "CUN", "MEX", "TQO", "SJD", "GDL", "PVR", "SJU", "OTP", "DT1", "MIAADV", "MCO", "FLL", "IAH",
];

describe("location identity (Hector-approved table, 2026-09-29)", () => {
  it("covers every live location, so none falls back to TSD's name", () => {
    for (const id of LIVE) expect(identityOf(id, "__fallback__").city.en, id).not.toBe("__fallback__");
  });

  it("uses IATA codes, never TSD IDs, and no code for city offices", () => {
    expect(identityOf("MIAADV").code).toBe("MIA");
    expect(identityOf("LCAC01").code).toBeUndefined();
    expect(identityOf("SMB").code).toBeUndefined();
    for (const id of LIVE) {
      const code = identityOf(id).code;
      if (code) expect(code, id).toMatch(/^[A-Z]{3}$/);
    }
  });

  it("gives every live location a label no other shares, in both languages", () => {
    for (const lang of ["en", "es"] as const) {
      const labels = LIVE.filter((id) => !ALWAYS_HIDDEN.includes(id)).map((id) => {
        const i = identityOf(id);
        return fullLabel({ code: i.code, name: advantageName(i, lang) });
      });
      expect(new Set(labels).size, lang).toBe(labels.length);
    }
  });

  it("keeps DT1 off the site", () => {
    expect(ALWAYS_HIDDEN).toEqual(["DT1"]);
  });

  it("writes a trip line with the code, or the name where there is none", () => {
    expect(shortLabel("MIAADV", "en")).toBe("MIA");
    expect(shortLabel("EEO", "es")).toBe("Advantage East End");
  });
});
