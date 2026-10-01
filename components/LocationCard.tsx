import Link from "next/link";
import type { Location } from "@/lib/domain/types";
import { hoursUnknown, intervalsOn } from "@/lib/hours";
import { formatTime, translator, type Locale } from "@/lib/i18n";
import { pickupKind } from "@/lib/locations/pickup";
import { countryLabel } from "@/lib/text";
import { Icon } from "./icons";

const PICKUP_TEXT = { terminal: "loc.metaTerminal", city: "loc.metaCity", shuttle: "loc.metaShuttle" } as const;

/** One wording for every airport (Advantage, 2026-09-30): no shuttle minutes. */
export function pickupLine(l: Location, t: ReturnType<typeof translator>): string {
  return t(PICKUP_TEXT[pickupKind(l)]);
}

export function hoursLine(l: Location, date: string, lang: Locale): string {
  const t = translator(lang);
  if (l.pickup24h) return t("loc.24h");
  if (hoursUnknown({ hours: l.hours })) return t("loc.hoursUnknown");
  const iv = intervalsOn({ hours: l.hours }, date);
  return iv.length ? iv.map((i) => `${formatTime(i.open, lang)} – ${formatTime(i.close, lang)}`).join(", ") : t("loc.closed");
}

export function LocationCard({ location: l, lang, today }: { location: Location; lang: Locale; today: string }) {
  const t = translator(lang);
  return (
    <Link className="loc-card" href={`/${lang}/locations/${l.slug}`}>
      {l.code ? <span className="code">{l.code}</span> : null}
      <h3>{l.name}</h3>
      <p>{countryLabel(l.address.country, l.address.countryName, lang)}</p>
      <div className="loc-meta">
        <span>
          {pickupKind(l) === "shuttle" ? <Icon.bus /> : <Icon.pin />}
          {pickupLine(l, t)}
        </span>
        <span>
          <Icon.clock />
          {hoursLine(l, today, lang)}
        </span>
      </div>
    </Link>
  );
}
