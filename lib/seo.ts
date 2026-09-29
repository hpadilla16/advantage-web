import type { Metadata } from "next";
import { LOCALES, type Locale } from "@/lib/i18n/format";

/**
 * Where the site lives. Canonical links, hreflang alternates, the sitemap and structured data are
 * built on it. Set SITE_URL when the site moves to Advantage's own domain.
 */
export const SITE_URL = (process.env.SITE_URL || "https://advantage-web-dun.vercel.app").replace(/\/+$/, "");

/** The launch switch (lib/seo-switch.ts): SITE_INDEX=on with SITE_URL on Advantage's domain. */
export { indexingEnabled } from "./seo-switch";

/** Canonical URL and the other language's URL for a page (`path` without the /en|/es prefix). */
export function alternates(lang: Locale, path = ""): Metadata["alternates"] {
  const url = (l: Locale) => `${SITE_URL}/${l}${path}`;
  return {
    canonical: url(lang),
    languages: { ...Object.fromEntries(LOCALES.map((l) => [l, url(l)])), "x-default": url("en") },
  };
}

/** Pages that never belong in search (live TSD calls, a person's booking, terms copies). */
export const NO_INDEX: Metadata["robots"] = { index: false, follow: false };
