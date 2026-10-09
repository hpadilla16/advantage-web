import { describe, expect, it } from "vitest";
import { coverageKeys } from "./coverage";

describe("coverageKeys", () => {
  it('states the law where it requires coverage, and always that optional coverage is sold at the counter ("also" after a legal line)', () => {
    expect(coverageKeys("FL")).toEqual(["ins.FL", "ins.optionalAlso"]);
    expect(coverageKeys("MX")).toEqual(["ins.MX", "ins.optionalAlso"]);
    expect(coverageKeys("CR")).toEqual(["ins.CR", "ins.optionalAlso"]);
    expect(coverageKeys("other")).toEqual(["ins.optional"]);
    expect(coverageKeys(undefined)).toEqual(["ins.optional"]);
  });
});
