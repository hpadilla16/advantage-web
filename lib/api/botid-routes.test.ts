import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/** Every route handler under app/api (as "/api/…"), with its source. */
function routes(dir = join(process.cwd(), "app", "api")): { path: string; src: string }[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return routes(full);
    if (name !== "route.ts") return [];
    const path = "/" + relative(join(process.cwd(), "app"), dir).replace(/\\/g, "/");
    return [{ path, src: readFileSync(full, "utf8") }];
  });
}

describe("BotID protect list", () => {
  // checkBotId() fails for a route the browser wasn't told to protect, so a guarded route missing
  // from instrumentation-client.ts would refuse every real request on Vercel.
  it("includes every route that runs the form guards", () => {
    const client = readFileSync(join(process.cwd(), "instrumentation-client.ts"), "utf8");
    const guarded = routes().filter((r) => /guard(Form)?Post\(/.test(r.src));
    expect(guarded.map((r) => r.path)).toContain("/api/affiliates");
    for (const r of guarded) expect(client, r.path).toContain(`path: "${r.path}", method: "POST"`);
  });
});
