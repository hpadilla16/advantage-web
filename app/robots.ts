import type { MetadataRoute } from "next";

/**
 * AI crawlers (model training and AI answer engines). They stay out even after launch opens the
 * site to search engines. robots.txt is only a request; the Vercel Firewall's "AI Bots" managed
 * rule is what actually blocks them.
 */
export const AI_CRAWLERS = [
  "GPTBot", "ChatGPT-User", "OAI-SearchBot",
  "ClaudeBot", "Claude-User", "Claude-SearchBot", "anthropic-ai",
  "Google-Extended", "Applebot-Extended",
  "PerplexityBot", "Perplexity-User",
  "CCBot", "Bytespider", "Amazonbot",
  "meta-externalagent", "Meta-ExternalFetcher", "FacebookBot",
  "cohere-ai", "MistralAI-User", "DuckAssistBot", "YouBot",
  "Diffbot", "Omgilibot", "ImagesiftBot", "Timpibot", "AI2Bot",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: AI_CRAWLERS, disallow: "/" },
      // Pre-launch: nobody indexes the site yet.
      { userAgent: "*", disallow: "/" },
    ],
  };
}
