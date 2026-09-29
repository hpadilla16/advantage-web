import Link from "next/link";
import type { Location } from "@/lib/domain/types";
import { hoursUnknown, intervalsOn } from "@/lib/hours";
import { formatTime, translator, type Locale } from "@/lib/i18n";
import { countryLabel } from "@/lib/text";
import { Icon } from "./icons";

export function pickupLine(l: Location, t: ReturnType<typeof translator>): string {
  if (l.airport === "in") return t("loc.metaTerminal");
  if (l.airport === "city" || l.airport === "none") return t("loc.metaCity");
  return l.shuttle?.minutes ? t("loc.metaShuttleMin", { n: l.shuttle.minutes }) : t("loc.metaShuttle");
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
    <Link className="loc-card" href={`/${lang}/locations/${l.id}`}>
      {l.code ? <span className="code">{l.code}</span> : null}
      <h3>{l.name}</h3>
      <p>{[l.address.city, countryLabel(l.address.country, l.address.countryName, lang)].filter(Boolean).join(" · ")}</p>
      <div className="loc-meta">
        <span>
          {l.airport === "in" || l.airport === "city" ? <Icon.pin /> : <Icon.bus />}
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
