/**
 * ACRISS (SIPP) car-class codes, the industry standard TSD uses: ECAR, CFAR, MVAR...
 * 1st letter = category (size/price), 2nd = body type. We derive grouping and the
 * debit-card rule from the code instead of keeping a hand-made list per class.
 */

const CATEGORY_ORDER = "MNEHCDIJSRFGPUL"; // mini → luxury (X = special, handled separately)

const CATEGORY: Record<string, { en: string; es: string }> = {
  M: { en: "Mini", es: "Mini" },
  N: { en: "Mini Elite", es: "Mini Elite" },
  E: { en: "Economy", es: "Económico" },
  H: { en: "Economy Elite", es: "Económico Elite" },
  C: { en: "Compact", es: "Compacto" },
  D: { en: "Compact Elite", es: "Compacto Elite" },
  I: { en: "Midsize", es: "Mediano" },
  J: { en: "Midsize Elite", es: "Mediano Elite" },
  S: { en: "Standard", es: "Estándar" },
  R: { en: "Standard Elite", es: "Estándar Elite" },
  F: { en: "Full-size", es: "Grande" },
  G: { en: "Full-size Elite", es: "Grande Elite" },
  P: { en: "Premium", es: "Premium" },
  U: { en: "Premium Elite", es: "Premium Elite" },
  L: { en: "Luxury", es: "Lujo" },
  X: { en: "Manager's special", es: "Especial del gerente" },
};

export type BodyGroup = "cars" | "suvs" | "vans" | "other";

export interface ClassInfo {
  code: string;
  category: string;
  group: BodyGroup;
  label: { en: string; es: string };
}

/**
 * 2nd letter (ACRISS car type): B/C/D 2-5 door, W wagon, S sport, E coupe, T convertible,
 * N roadster → cars; F/G/J SUV, crossover, open-air all-terrain → SUVs; V/K/M passenger van,
 * commercial van, monospace → vans. Pickups (P, Q), motor homes (H) and others → "other".
 */
function group(type: string): BodyGroup {
  if (type.length !== 1) return "other";
  if ("BCDWSETN".includes(type)) return "cars";
  if ("FGJ".includes(type)) return "suvs";
  if ("VKM".includes(type)) return "vans";
  return "other";
}

export function classInfo(code: string): ClassInfo {
  const c = code.toUpperCase();
  const category = c[0] ?? "";
  const g = group(c[1] ?? "");
  const base = CATEGORY[category] ?? { en: c, es: c };
  const suffix = g === "suvs" ? { en: " SUV", es: "" } : g === "vans" ? { en: " van", es: "" } : { en: "", es: "" };
  const label =
    g === "suvs"
      ? { en: `${base.en}${suffix.en}`, es: `SUV ${base.es.toLowerCase()}` }
      : g === "vans"
        ? { en: category === "M" ? "Minivan" : `${base.en}${suffix.en}`, es: category === "M" ? "Minivan" : `Van ${base.es.toLowerCase()}` }
        : base;
  return { code: c, category, group: g, label };
}

/**
 * Advantage's terms: debit-card renters are limited to Economy through Full-size cars and
 * Intermediate SUVs (compact SUVs included, confirmed by Advantage). Minivans, larger SUVs,
 * premium/luxury and specials need a credit card.
 */
export function debitAllowed(code: string): boolean {
  const { category, group: g } = classInfo(code);
  const rank = CATEGORY_ORDER.indexOf(category);
  if (rank < 0) return false;
  if (g === "cars") return rank <= CATEGORY_ORDER.indexOf("G");
  if (g === "suvs") return rank <= CATEGORY_ORDER.indexOf("J");
  return false;
}

/** Smallest first, for "largest first" sorting and grouping. */
export function sizeRank(code: string): number {
  const r = CATEGORY_ORDER.indexOf(code[0]?.toUpperCase() ?? "");
  return r < 0 ? 99 : r;
}
