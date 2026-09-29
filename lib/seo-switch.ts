/**
 * The one launch switch for search engines, shared by next.config.ts (which can't use path
 * aliases, so this file imports nothing) and lib/seo.ts.
 *
 * Indexing needs SITE_INDEX=on AND SITE_URL on a real domain: a vercel.app copy would compete
 * with advantage.com as duplicate content (Hector, 2026-09-29), so it can't be opened by accident.
 */
export function indexingEnabled(env: Record<string, string | undefined> = process.env): boolean {
  if (env.SITE_INDEX !== "on" || !env.SITE_URL) return false;
  try {
    return !/\.vercel\.app$/i.test(new URL(env.SITE_URL).hostname);
  } catch {
    return false;
  }
}
