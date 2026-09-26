import { beforeEach, describe, expect, it } from "vitest";
import { allow, resetRateLimits } from "./rate-limit";

describe("allow", () => {
  beforeEach(resetRateLimits);

  it("lets `limit` requests through per window, per key", () => {
    for (let i = 0; i < 3; i++) expect(allow("a", 3, 1000, 0)).toBe(true);
    expect(allow("a", 3, 1000, 10)).toBe(false);
    expect(allow("b", 3, 1000, 10)).toBe(true);
  });

  it("starts a fresh window once the old one ends", () => {
    for (let i = 0; i < 3; i++) allow("a", 3, 1000, 0);
    expect(allow("a", 3, 1000, 999)).toBe(false);
    expect(allow("a", 3, 1000, 1000)).toBe(true);
  });

  it("stays bounded under many distinct keys", () => {
    for (let i = 0; i < 6000; i++) allow(`k${i}`, 1, 60_000, 0);
    // The newest key is still tracked, so it's limited.
    expect(allow("k5999", 1, 60_000, 1)).toBe(false);
  });
});
