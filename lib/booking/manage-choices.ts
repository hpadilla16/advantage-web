import { OFF_SITE_WITH_BOOKINGS } from "@/lib/locations/active";
import { advantageName, identityOf } from "@/lib/locations/identity";

export interface ManageChoice {
  id: string;
  name: string;
  code?: string;
}

/**
 * The pick-up locations Manage booking offers, sorted by the Advantage name ("Advantage Orlando"),
 * the way customers know it. The offices taken off the site can still have bookings to look up
 * (LCAC01, EEO, SMB, IAH). No live locations means the list couldn't load (activeLocations answers
 * an outage with []): then nothing is offered, rather than only the closed offices, and only a
 * known confirmation prefix can find a booking. Sorted here, on the server, so the browser renders
 * the same order.
 */
export function manageChoices(live: readonly ManageChoice[], lang: "en" | "es"): ManageChoice[] {
  if (live.length === 0) return [];
  const offSite = OFF_SITE_WITH_BOOKINGS.filter((id) => !live.some((l) => l.id === id)).map((id) => ({
    id,
    name: advantageName(identityOf(id), lang),
    code: identityOf(id).code,
  }));
  return [...live.map(({ id, name, code }) => ({ id, name, code })), ...offSite].sort((a, b) => a.name.localeCompare(b.name, lang));
}
