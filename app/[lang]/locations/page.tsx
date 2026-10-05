import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Flag } from "@/components/Flag";
import { LocationCard } from "@/components/LocationCard";
import { isUsLocation, toIso2 } from "@/lib/geo";
import { isLocale, translator } from "@/lib/i18n";
import { intlLocale } from "@/lib/i18n/format";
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
  // The United States and Puerto Rico first, then "International Locations" in alphabetical order
  // with a flag shortcut to each country (Advantage, 2026-10-05).
  const countries = [...byCountry.entries()].map(([name, list]) => {
    const code = toIso2(list[0].address.country) ?? "";
    return { name, list, code, anchor: `country-${(code || name).toLowerCase().replace(/[^a-z0-9]+/g, "-")}` };
  });
  const home = countries.filter((c) => isUsLocation({ country: c.code }));
  const abroad = countries.filter((c) => !home.includes(c)).sort((a, b) => a.name.localeCompare(b.name, intlLocale(lang)));
  const abroadCount = abroad.reduce((n, c) => n + c.list.length, 0);
  // The countries under "International Locations" are h3s, below its h2.
  const section = (c: (typeof countries)[number], H: "h2" | "h3" = "h2") => (
    <section key={c.name} id={c.anchor} className="loc-country" aria-labelledby={`${c.anchor}-h`}>
      <H id={`${c.anchor}-h`} className="loc-h">
        <Flag country={c.code} size="lg" />
        {c.name}
      </H>
      <div className="grid3">
        {c.list.map((l) => (
          <LocationCard key={l.id} location={l} lang={lang} today={today} />
        ))}
      </div>
    </section>
  );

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
        {home.map((c) => section(c))}
        {abroad.length ? (
          <>
            <div className="intl-head">
              <h2>{t("loc.intlTitle")}</h2>
              <p className="muted">
                {t(abroad.length === 1 ? "loc.nCountry" : "loc.nCountries", { n: abroad.length })} ·{" "}
                {t(abroadCount === 1 ? "loc.nLocation" : "loc.nLocations", { n: abroadCount })}
              </p>
              <nav aria-label={t("loc.jump")}>
                <ul className="jump">
                  {abroad.map((c) => (
                    <li key={c.anchor}>
                      <a href={`#${c.anchor}`}>
                        <Flag country={c.code} />
                        {c.name}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            </div>
            {abroad.map((c) => section(c, "h3"))}
          </>
        ) : null}
      </div>
    </>
  );
}
