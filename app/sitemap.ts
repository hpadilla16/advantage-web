import type { MetadataRoute } from "next";
import { LOCALES } from "@/lib/i18n/format";
import { activeLocations } from "@/lib/search/locations";
import { alternates, SITE_URL } from "@/lib/seo";

/**
 * The public pages worth indexing, each with its other-language version. Search results, booking,
 * manage and terms copies are left out (they're noindex). Robots.txt points here once indexing is on.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const locations = await activeLocations();
  const paths = ["", "/locations", "/affiliates", "/privacy-policy", ...locations.map((l) => `/locations/${l.slug}`)];
  return paths.flatMap((path) =>
    LOCALES.map((lang) => ({
      url: `${SITE_URL}/${lang}${path}`,
      changeFrequency: path.startsWith("/locations/") ? ("weekly" as const) : ("monthly" as const),
      priority: path === "" ? 1 : path.startsWith("/locations/") ? 0.8 : 0.5,
      alternates: { languages: alternates(lang, path)!.languages as Record<string, string> },
    })),
  );
}
