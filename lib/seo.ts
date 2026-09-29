import type { Metadata } from "next";
import { LOCALES, type Locale } from "@/lib/i18n/format";

/**
 * Where the site lives. Canonical links, hreflang alternates, the sitemap and structured data are
 * built on it. Set SITE_URL when the site moves to Advantage's own domain.
 */
export const SITE_URL = (process.env.SITE_URL || "https://advantage-web-dun.vercel.app").replace(/\/+$/, "");

/**
 * The one launch switch for search engines. Pre-launch (and while the site lives on a vercel.app
 * address, which would compete with advantage.com as duplicate content) everything stays out of
 * search. SITE_INDEX=on, together with SITE_URL on Advantage's domain, opens it: robots.txt, the
 * X-Robots-Tag header and every page's robots tag follow this. Interim fleet photos also keep it
 * off (lib/fleet/photos.test.ts fails if they could still be served).
 */
export function indexingEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.SITE_INDEX === "on";
}

/** Canonical URL and the other language's URL for a page (`path` without the /en|/es prefix). */
export function alternates(lang: Locale, path = ""): Metadata["alternates"] {
  const url = (l: Locale) => `${SITE_URL}/${l}${path}`;
  return {
    canonical: url(lang),
    languages: { ...Object.fromEntries(LOCALES.map((l) => [l === "es" ? "es" : "en", url(l)])), "x-default": url("en") },
  };
}

/** Pages that never belong in search (live TSD calls, a person's booking, terms copies). */
export const NO_INDEX: Metadata["robots"] = { index: false, follow: false };
