import "server-only";
import { hoursLine, pickupLine } from "@/components/LocationCard";
import type { Policy } from "@/lib/domain/types";
import { nowIn, timeZoneOf } from "@/lib/geo";
import { hasMessage, translator, type Locale } from "@/lib/i18n";
import { fullLabel } from "@/lib/locations/identity";
import { policiesFor } from "@/lib/policies";
import { findLocation } from "@/lib/locations/find";
import { activeLocations } from "@/lib/search/locations";
import { readable, sentenceCase } from "@/lib/text";
import { getTsd } from "@/lib/tsd";
import type { HelpPayload } from "./types";

/**
 * The Help drawer's data: the location picker, and for a chosen location its answers, taken from
 * the same TSD terms (through policiesFor) as the rental-terms page the renter agrees to. Each
 * category is phrased as a question where we have one (help.q.*), else shown under its name.
 */
export async function helpFor(lang: Locale, code?: string): Promise<HelpPayload> {
  const t = translator(lang);
  const all = await activeLocations(lang);
  const locations = all
    .map((l) => ({ id: l.id, label: fullLabel(l) }))
    .sort((a, b) => a.label.localeCompare(b.label, lang));
  const l = code ? findLocation(all, code)?.location : undefined;
  if (!l) return { locations };

  const today = nowIn(timeZoneOf({ ...l.address, utcOffsetMinutes: l.utcOffsetMinutes })).date;
  const location = {
    id: l.id,
    name: l.name,
    code: l.code,
    phone: l.phone,
    meta: `${pickupLine(l, t)} · ${hoursLine(l, today, lang)}`,
    termsHref: `/${lang}/locations/${l.slug}/policies`,
  };
  const raw = await getTsd()
    .policies(l.id)
    .catch((): Policy[] | null => null);
  if (!raw) return { locations, location, answers: null };

  const answers = policiesFor(raw, lang, l.phone).map((p) => {
    const k = p.type.toUpperCase();
    const source = hasMessage(`pol.${k}`) ? t(`pol.${k}`) : sentenceCase(p.type);
    return { k, question: hasMessage(`help.q.${k}`) ? t(`help.q.${k}`) : source, answer: readable(p.text), source };
  });
  return { locations, location, answers };
}
