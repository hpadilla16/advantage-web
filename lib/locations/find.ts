import type { Location } from "@/lib/domain/types";

/**
 * The location a URL names: by its slug ("mia"), or by TSD's ID (MIAADV) for links made before
 * slugs. `canonical` is false when the URL should redirect to /locations/<slug>.
 */
export function findLocation(list: Location[], code: string): { location: Location; canonical: boolean } | undefined {
  const c = code.toLowerCase();
  const bySlug = list.find((l) => l.slug === c);
  if (bySlug) return { location: bySlug, canonical: true };
  const byId = list.find((l) => l.id.toLowerCase() === c);
  return byId ? { location: byId, canonical: byId.slug === c } : undefined;
}
