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

/**
 * INTERIM model photos: white-background studio shots for the exact models TSD names, so a
 * "Nissan Kicks or similar" card shows a Kicks rather than a generic body-type stand-in. Same
 * licensing status and noindex guard as the body-type interims above (see photos.test.ts).
 *
 * Keyed by the model name reduced to lowercase letters+digits, matched as a substring of TSD's
 * model string (which carries a trailing "or similar" and, at some locations, misspellings like
 * "Volkswagon" or "Nissan Kick"). Longest keys first so a specific model wins.
 */
const MODEL_PHOTOS = (
  [
    ["chryslervoyager", "chrysler-voyager.jpg"],
    ["toyotahighlander", "toyota-highlander.jpg"],
    ["volkswagenjetta", "volkswagen-jetta.jpg"],
    ["volkswagonjetta", "volkswagen-jetta.jpg"],
    ["toyotacorolla", "toyota-corolla.jpg"],
    ["nissanaltima", "nissan-altima.jpg"],
    ["toyotarav4", "toyota-rav4.jpg"],
    ["toyotayaris", "toyota-yaris.jpg"],
    ["nissanversa", "nissan-versa.jpg"],
    ["nissankick", "nissan-kicks.jpg"],
  ] as [key: string, file: string][]
).sort((a, b) => b[0].length - a[0].length);

/** A photo of the exact model TSD names, or undefined to fall back to the body-type photo. */
export function modelPhoto(model: string | undefined): ClassPhoto | undefined {
  const key = (model ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!key) return undefined;
  const hit = MODEL_PHOTOS.find(([k]) => key.includes(k));
  return hit ? interim(`models/${hit[1]}`) : undefined;
}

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
