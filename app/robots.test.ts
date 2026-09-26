import { describe, expect, it } from "vitest";
import robots, { AI_CRAWLERS } from "./robots";

describe("robots.txt", () => {
  it("keeps AI crawlers out by name, apart from the pre-launch rule for everyone", () => {
    const rules = [robots().rules].flat();
    const ai = rules.find((r) => Array.isArray(r.userAgent));
    expect(ai?.disallow).toBe("/");
    for (const bot of ["GPTBot", "ClaudeBot", "CCBot", "Google-Extended", "PerplexityBot", "Bytespider"]) {
      expect(AI_CRAWLERS).toContain(bot);
    }
    expect(rules.find((r) => r.userAgent === "*")?.disallow).toBe("/");
  });
});
