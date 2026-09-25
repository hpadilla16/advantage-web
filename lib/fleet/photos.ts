import { classInfo, sizeRank } from "./acriss";

/**
 * A class's photo and where it came from. "interim" photos are white-background studio
 * shots the site blends onto a plate and labels "Representative photo"; "class" photos
 * will be Advantage's own, shown as they are.
 */
export interface ClassPhoto {
  src: string;
  kind: "interim" | "class";
}

/**
 * INTERIM: stand-in photos, one per body type, until Advantage's own class photos arrive
 * through TSD. They come from an earlier RideFleet project and are not licensed for
 * Advantage's public site: replace them before launch. photos.test.ts fails if the site
 * stops being noindexed while they are in use.
 *
 * TODO(TSD photos): TSD sends relative paths (ClassImageURL, e.g. "carimages/ECAR.jpg",
 * already mapped to Offer.images / CarClass.images). Once the base URL is known: add it to
 * config, allow its host in next.config.ts images.remotePatterns, and resolve
 * `tsdPhoto(offer.images, cls.images) ?? classPhoto(code)` with kind "class".
 */
export const INTERIM_DIR = "/fleet/interim";

const interim = (file: string): ClassPhoto => ({ src: `${INTERIM_DIR}/${file}`, kind: "interim" });

/** A representative photo for a class, or undefined to keep the drawn placeholder. */
export function classPhoto(code: string): ClassPhoto | undefined {
  const { group, category } = classInfo(code);
  // Specials are "compact or larger, chosen at pickup": no one body to show.
  if (category === "X") return undefined;
  const type = code[1]?.toUpperCase();
  if (group === "cars") {
    // Convertibles and roadsters look nothing like a sedan.
    if (type === "T" || type === "N") return undefined;
    return interim("sedan.jpg");
  }
  if (group === "suvs") {
    const rank = sizeRank(code);
    if (rank <= sizeRank("D")) return interim("small-suv.jpg");
    if (rank <= sizeRank("J")) return interim("suv.jpg");
    return interim("large-suv.jpg");
  }
  if (group === "vans") {
    // Commercial vans (K) have no stand-in: better the placeholder than a people-mover.
    if (type === "K") return undefined;
    // Full-size (F/G) V codes are 12–15 seat passenger vans; the rest (MVAR, IVAR, PVAR...)
    // are minivans in US fleets.
    return type === "V" && (category === "F" || category === "G") ? interim("passenger-van.jpg") : interim("minivan.jpg");
  }
  return undefined;
}
