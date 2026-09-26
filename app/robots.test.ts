import { describe, expect, it } from "vitest";
import robots, { AI_RETRIEVAL, AI_TRAINING, LIVE_PATHS, PRE_LAUNCH, robotsFor } from "./robots";

const rulesOf = (r: ReturnType<typeof robotsFor>) => [r.rules].flat();
const groupFor = (r: ReturnType<typeof robotsFor>, agent: string) =>
  rulesOf(r).find((g) => (Array.isArray(g.userAgent) ? g.userAgent.includes(agent) : g.userAgent === agent));

describe("robots.txt", () => {
  it("keeps everyone out before launch", () => {
    expect(PRE_LAUNCH).toBe(true);
    const r = robots();
    // Every group is closed: no crawler, AI search included, gets in before launch.
    for (const g of rulesOf(r)) {
      expect(g.disallow).toBe("/");
      expect(g.allow).toBeUndefined();
    }
    for (const agent of ["*", "GPTBot", "OAI-SearchBot"]) {
      // Retrieval bots aren't named pre-launch, so the "*" group applies to them.
      expect((groupFor(r, agent) ?? groupFor(r, "*"))?.disallow).toBe("/");
    }
  });

  it("after launch: training crawlers out, AI search and search engines kept off live pages", () => {
    const r = robotsFor(false);
    expect(groupFor(r, "GPTBot")?.disallow).toBe("/");
    expect(groupFor(r, "CCBot")?.disallow).toBe("/");
    for (const agent of ["OAI-SearchBot", "PerplexityBot", "*"]) {
      const g = groupFor(r, agent)!;
      expect(g.allow).toBe("/");
      expect(g.disallow).toEqual(LIVE_PATHS);
    }
    expect(LIVE_PATHS).toEqual(expect.arrayContaining(["/api/", "/en/results", "/es/book"]));
  });

  it("never lists a bot in both groups", () => {
    expect(AI_TRAINING.filter((a) => AI_RETRIEVAL.includes(a))).toEqual([]);
  });
});
