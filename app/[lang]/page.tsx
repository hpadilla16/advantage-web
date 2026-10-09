import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { HeroLogo } from "@/components/HeroLogo";
import { HeroPhotos } from "@/components/HeroPhotos";
import { LocationCard } from "@/components/LocationCard";
import { SearchWidget } from "@/components/SearchWidget";
import type { Location } from "@/lib/domain/types";
import { isLocale, messagesFor, translator } from "@/lib/i18n";
import { WIDGET_MESSAGES } from "@/lib/i18n/prefixes";
import { activeLocations } from "@/lib/search/locations";
import { alternates } from "@/lib/seo";
import { jsonLd, siteSchema } from "@/lib/seo-schema";
import { defaultSearch, todayInOrlando, toWidgetLocation } from "@/lib/search/widget";

/** The busiest locations first on the home page; the rest follow the location list (US, then Puerto Rico, first). */
const POPULAR = ["MCO", "MIAADV", "MIA", "FLL", "SJU", "CUN", "MBJ", "IAH"];

function popular(locations: Location[], n: number): Location[] {
  const rank = (l: Location) => {
    const i = POPULAR.indexOf(l.id);
    return i === -1 ? POPULAR.length : i;
  };
  return [...locations].sort((a, b) => rank(a) - rank(b)).slice(0, n);
}

export async function generateMetadata({ params }: PageProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { alternates: alternates(lang) } : {};
}

export default async function Home({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = translator(lang);
  const locations = await activeLocations(lang);
  const today = todayInOrlando();

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(siteSchema(lang)) }} />
      <section className="hero has-photo" id="search">
        <HeroPhotos />
        <div className="wrap">
          {/* "Book your ride with" + the logo's word, which later travels up into the bar (HeroLogo). */}
          <h1>
            <span className="pre">{t("hero.pre")}</span> <HeroLogo />
            <span className="sr">Advantage</span>
          </h1>
          <p className="lead">
            <span className="lead-1">{t("hero.lead")}</span>
          </p>
          <div className="widget">
            <SearchWidget
              lang={lang}
              messages={messagesFor(lang, WIDGET_MESSAGES)}
              today={today}
              locations={locations.map((l) => toWidgetLocation(l, lang))}
              // No location chosen for the visitor (Advantage, 2026-10-09): the box reads "Choose a location".
              defaults={defaultSearch(today, "")}
            />
          </div>
        </div>
      </section>

      {locations.length ? (
        <section className="sec">
          <div className="wrap">
            <div className="sec-head">
              <h2>{t("home.popular")}</h2>
              <Link className="btn-link" href={`/${lang}/locations`}>
                {t("loc.allLink")}
              </Link>
            </div>
            <div className="grid3">
              {popular(locations, 6).map((l) => (
                <LocationCard key={l.id} location={l} lang={lang} today={today} />
              ))}
            </div>
          </div>
        </section>
      ) : (
        <section className="sec" style={{ paddingTop: 0 }}>
          <div className="wrap">
            <p className="err-reason">{t("err.unavailable")}</p>
          </div>
        </section>
      )}
    </>
  );
}
