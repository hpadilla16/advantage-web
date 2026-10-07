import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// The policy is rendered as HTML: a future re-import must stay plain text, headings, lists and links.
describe("content/legal/privacy-policy.html", () => {
  const html = readFileSync(path.join(process.cwd(), "content", "legal", "privacy-policy.html"), "utf8");
  it("has no script, styles, frames, forms, event handlers or javascript: links", () => {
    expect(html).not.toMatch(/<\s*(script|style|iframe|object|embed|form|img|svg)\b/i);
    expect(html).not.toMatch(/\son\w+\s*=/i);
    expect(html).not.toMatch(/javascript:/i);
  });
  it("is the policy", () => {
    expect(html).toContain("Privacy Notice");
    expect(html.length).toBeGreaterThan(20000);
  });
});
