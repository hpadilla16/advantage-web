import type { MetadataRoute } from "next";
import { indexingEnabled, SITE_URL } from "@/lib/seo";

/**
 * Pre-launch the whole site stays out of every crawler. One switch opens it (lib/seo.ts
 * indexingEnabled: SITE_INDEX=on): this file, the X-Robots-Tag header in next.config.ts and every
 * page's robots tag all follow it.
 */
export const PRE_LAUNCH = !indexingEnabled();

/**
 * AI crawlers that collect content to train models: kept out of the whole site (Hector,
 * 2026-09-25: "block training, allow AI search"). robots.txt is a request; a Vercel Firewall
 * custom rule denying these user agents should enforce it (set in the dashboard).
 */
export const AI_TRAINING = [
  "GPTBot", "ClaudeBot", "anthropic-ai" /* deprecated token, harmless */, "Google-Extended", "Google-CloudVertexBot",
  "Applebot-Extended", "CCBot", "Bytespider", "meta-externalagent", "FacebookBot", "Amazonbot",
  "cohere-ai", "cohere-training-data-crawler", "Diffbot", "Omgilibot", "ImagesiftBot", "Timpibot", "AI2Bot", "PanguBot",
];

/**
 * AI search and assistant fetchers: they answer customers' questions ("deposit at MCO?"), so they
 * may read public pages, but never run live searches, bookings or the API (each is a TSD call).
 */
export const AI_RETRIEVAL = [
  "OAI-SearchBot", "ChatGPT-User", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Perplexity-User",
  "DuckAssistBot", "YouBot", "MistralAI-User", "Meta-ExternalFetcher", "meta-webindexer",
];

/** Pages that run a live TSD call per request, plus the API: no crawler needs them. */
export const LIVE_PATHS = ["/api/", "/en/results", "/es/results", "/en/book", "/es/book"];

export function robotsFor(preLaunch: boolean): MetadataRoute.Robots {
  if (preLaunch) {
    // One rule for all: nothing is crawled yet, AI search included.
    return { rules: [{ userAgent: AI_TRAINING, disallow: "/" }, { userAgent: "*", disallow: "/" }] };
  }
  return {
    rules: [
      { userAgent: AI_TRAINING, disallow: "/" },
      { userAgent: AI_RETRIEVAL, allow: "/", disallow: LIVE_PATHS },
      { userAgent: "*", allow: "/", disallow: LIVE_PATHS },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}

export default function robots(): MetadataRoute.Robots {
  return robotsFor(PRE_LAUNCH);
}
