import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LocationCard } from "@/components/LocationCard";
import { isLocale, translator } from "@/lib/i18n";
import { activeLocations } from "@/lib/search/locations";
import { todayInOrlando } from "@/lib/search/widget";
import { alternates } from "@/lib/seo";
import { countryLabel } from "@/lib/text";

export async function generateMetadata({ params }: PageProps<"/[lang]/locations">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const t = translator(lang);
  return { title: t("seo.locationsTitle"), description: t("loc.allSub"), alternates: alternates(lang, "/locations") };
}

export default async function Locations({ params }: PageProps<"/[lang]/locations">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = translator(lang);
  const today = todayInOrlando();
  const locations = await activeLocations(lang);
  const byCountry = new Map<string, typeof locations>();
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
