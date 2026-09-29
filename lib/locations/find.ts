import type { Location } from "@/lib/domain/types";

/**
 * The location a URL names: by its slug ("mia"), or by TSD's ID (MIAADV) for links made before
 * slugs (the page then redirects to /locations/<slug>). Slugs are unique (withUniqueSlugs).
 */
export function findLocation(list: Location[], code: string): { location: Location } | undefined {
  const c = code.toLowerCase();
  const location = list.find((l) => l.slug === c) ?? list.find((l) => l.id.toLowerCase() === c);
  return location ? { location } : undefined;
}

/**
 * Two offered locations can share a slug (MIA and MIAADV both "mia"; two offices in one city).
 * The one whose TSD ID is the slug keeps it; the others fall back to their own ID ("miaadv"), so
 * a URL or a Help lookup never lands on the wrong location's terms, whatever TSD's order.
 */
export function withUniqueSlugs(list: Location[]): Location[] {
  const bySlug = new Map<string, Location[]>();
  for (const l of list) bySlug.set(l.slug, [...(bySlug.get(l.slug) ?? []), l]);
  return list.map((l) => {
    const same = bySlug.get(l.slug)!;
    if (same.length === 1) return l;
    const owner = same.find((x) => x.id.toLowerCase() === l.slug) ?? [...same].sort((a, b) => a.id.localeCompare(b.id))[0];
    return owner === l ? l : { ...l, slug: l.id.toLowerCase() };
  });
}
