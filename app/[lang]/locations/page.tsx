import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LocationCard } from "@/components/LocationCard";
import type { Location } from "@/lib/domain/types";
import { isLocale, translator } from "@/lib/i18n";
import { todayInOrlando } from "@/lib/search/widget";
import { countryLabel } from "@/lib/text";
import { getTsd } from "@/lib/tsd";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Locations" };

export default async function Locations({ params }: PageProps<"/[lang]/locations">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = translator(lang);
  const today = todayInOrlando();
  let locations: Location[] = [];
  try {
    locations = (await getTsd().locations()).filter((l) => l.status === "active");
  } catch {
    /* empty list with the help line below */
  }
  const byCountry = new Map<string, Location[]>();
  for (const l of locations) {
    const k = countryLabel(l.address.country, l.address.countryName, lang);
    byCountry.set(k, [...(byCountry.get(k) ?? []), l]);
  }

  return (
    <>
      <section className="hero-min">
        <div className="wrap">
          <h1>{t("loc.allTitle")}</h1>
          <p>{t("loc.allSub")}</p>
        </div>
      </section>
      <div className="wrap" style={{ paddingBlock: "24px 60px" }}>
        {locations.length === 0 ? <p className="muted">{t("err.unavailable")}</p> : null}
        {[...byCountry.entries()].map(([country, list]) => (
          <section key={country} style={{ marginBottom: 28 }}>
            <h2 style={{ fontSize: 20, marginBottom: 12 }}>{country}</h2>
            <div className="grid3">
              {list.map((l) => (
                <LocationCard key={l.id} location={l} lang={lang} today={today} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
