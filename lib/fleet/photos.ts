import { classInfo, sizeRank } from "./acriss";
import { INTERIM_PHOTOS_SERVED } from "./interim-flag";
import { toIso2 } from "@/lib/geo";
import AU_PHOTOS from "./au-photos.json";
import CLASS_PHOTOS from "./class-photos.json";

/**
 * A class's photo and where it came from. "class" photos are Advantage's own, licensed fleet
 * photos, shown as a representative photo of the class. "interim" photos are white-background
 * stand-ins from an earlier RideFleet project (not licensed for the public site), kept only as a
 * fallback for the few classes Advantage's set doesn't cover.
 */
export interface ClassPhoto {
  src: string;
  kind: "interim" | "class";
}

/**
 * Advantage's own fleet photos, one representative image per ACRISS class, extracted from the
 * fleet master (2026-09-28) and deduplicated (identical images shared between classes are stored
 * once). code → file under /fleet/classes. These are licensed; they need no noindex guard.
 */
const classFile: Record<string, string> = CLASS_PHOTOS;
export const CLASSES_DIR = "/fleet/classes";

/**
 * Australia's own fleet (Advantage, 2026-10-04): the same class codes are different cars there, so
 * Australian locations show these first. Keyed by country because today every AU location is one
 * operator; a second AU operator with another fleet would key this by the location's operator.
 * Left out: every photo in the local operator's livery (Hector, 2026-10-05: no other brand on the
 * site; its utes, Prados, HiAces and Corollas need unbranded photos), CDAR (a painted-in black
 * shadow), SFAH (a stock agency's watermark), and the specials XFAX, XCAE/XCAC, XXAR: a special
 * reads "assigned at pickup", which one specific car's photo would contradict.
 */
const auFile: Record<string, string> = AU_PHOTOS;
export const AU_DIR = "/fleet/au";

/**
 * INTERIM: body-type stand-ins for classes Advantage's set doesn't cover. From an earlier
 * RideFleet project and not licensed for the public site — photos.test.ts keeps the site
 * noindexed while any of these can still be served.
 */
export const INTERIM_DIR = "/fleet/interim";
const interim = (file: string): ClassPhoto => ({ src: `${INTERIM_DIR}/${file}`, kind: "interim" });

/** The body-type stand-in for a class, or undefined to keep the drawn placeholder. */
function interimPhoto(code: string): ClassPhoto | undefined {
  const { group, category } = classInfo(code);
  if (category === "X") return undefined;
  const type = code[1]?.toUpperCase();
  if (group === "cars") {
    if (type === "T" || type === "N") return undefined; // convertibles/roadsters: not a sedan
    return interim("sedan.jpg");
  }
  if (group === "suvs") {
    const rank = sizeRank(code);
    if (rank <= sizeRank("D")) return interim("small-suv.jpg");
    if (rank <= sizeRank("J")) return interim("suv.jpg");
    return interim("large-suv.jpg");
  }
  if (group === "vans") {
    if (type === "K") return undefined; // commercial vans: better the placeholder than a people-mover
    return type === "V" && (category === "F" || category === "G") ? interim("passenger-van.jpg") : interim("minivan.jpg");
  }
  return undefined;
}

/**
 * A representative photo for a class at a location in `country`: Australia's own where it has one,
 * then Advantage's own where we have it, otherwise a body-type
 * stand-in, otherwise undefined to keep the drawn placeholder. Specials ("compact or larger,
 * chosen at pickup") keep the placeholder even if the master lists an image, since no one car
 * represents them.
 */
export function classPhoto(code: string, country?: string): ClassPhoto | undefined {
  const c = code?.toUpperCase();
  if (classInfo(c).category === "X") return undefined;
  const au = toIso2(country) === "AU" ? auFile[c] : undefined;
  if (au) return { src: `${AU_DIR}/${au}`, kind: "class" };
  const own = classFile[c];
  if (own) return { src: `${CLASSES_DIR}/${own}`, kind: "class" };
  // No unlicensed stand-ins on advantage.com (Hector, 2026-10-07): the drawn placeholder instead.
  return INTERIM_PHOTOS_SERVED ? interimPhoto(c) : undefined;
}
