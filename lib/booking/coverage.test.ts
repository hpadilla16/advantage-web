import { describe, expect, it } from "vitest";
import { coverageKeys } from "./coverage";

describe("coverageKeys", () => {
  it("states the law where it requires coverage, and always that optional coverage is sold at the counter", () => {
    expect(coverageKeys("FL")).toEqual(["ins.FL", "ins.optional"]);
    expect(coverageKeys("MX")).toEqual(["ins.MX", "ins.optional"]);
    expect(coverageKeys("CR")).toEqual(["ins.CR", "ins.optional"]);
    expect(coverageKeys("other")).toEqual(["ins.optional"]);
    expect(coverageKeys(undefined)).toEqual(["ins.optional"]);
  });
});
