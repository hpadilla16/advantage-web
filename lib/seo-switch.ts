import { INTERIM_PHOTOS_SERVED } from "./fleet/interim-flag";

/**
 * The one launch switch for search engines, shared by next.config.ts (which can't use path
 * aliases, so this file only uses relative, alias-free imports) and lib/seo.ts.
 *
 * Indexing needs SITE_INDEX=on AND SITE_URL on a real domain: a vercel.app copy would compete
 * with advantage.com as duplicate content (Hector, 2026-09-29), so it can't be opened by accident.
 * It also stays off while unlicensed interim car photos can be served.
 */
export function indexingEnabled(
  env: Record<string, string | undefined> = process.env,
  interimPhotos: boolean = INTERIM_PHOTOS_SERVED,
): boolean {
  if (interimPhotos || env.SITE_INDEX !== "on" || !env.SITE_URL) return false;
  try {
    return !/\.vercel\.app$/i.test(new URL(env.SITE_URL).hostname);
  } catch {
    return false;
  }
}
