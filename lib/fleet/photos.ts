import { classInfo, sizeRank } from "./acriss";

/**
 * INTERIM: stand-in photos, one per body type, until Advantage's own class photos arrive
 * through TSD (ClassImageURL; base URL still unknown). They come from an earlier RideFleet
 * project and are not licensed for Advantage's public site: replace them before launch.
 * The site is login-protected and noindexed while they are in use.
 */
const INTERIM = "/fleet/interim";

/** A representative photo for a class, or undefined to keep the drawn placeholder. */
export function classPhoto(code: string): string | undefined {
  const { group, category } = classInfo(code);
  const type = code[1]?.toUpperCase();
  if (group === "cars") return `${INTERIM}/sedan.jpg`;
  if (group === "suvs") {
    const rank = sizeRank(code);
    if (rank <= sizeRank("D")) return `${INTERIM}/small-suv.jpg`;
    if (rank <= sizeRank("J")) return `${INTERIM}/suv.jpg`;
    return `${INTERIM}/large-suv.jpg`;
  }
  if (group === "vans") {
    // Commercial vans (K) have no stand-in: better the placeholder than a people-mover.
    if (type === "K") return undefined;
    return category === "M" || type === "M" ? `${INTERIM}/minivan.jpg` : `${INTERIM}/passenger-van.jpg`;
  }
  return undefined;
}
