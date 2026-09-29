import Link from "next/link";
import { notFound } from "next/navigation";
import { HeroPhotos } from "@/components/HeroPhotos";
import { Icon } from "@/components/icons";
import { LocationCard } from "@/components/LocationCard";
import { SearchWidget } from "@/components/SearchWidget";
import { isLocale, messagesFor, translator } from "@/lib/i18n";
import { WIDGET_MESSAGES } from "@/lib/i18n/prefixes";
import { activeLocations, defaultLocationId } from "@/lib/search/locations";
import { defaultSearch, todayInOrlando, toWidgetLocation } from "@/lib/search/widget";

export default async function Home({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = translator(lang);
  const locations = await activeLocations(lang);
  const today = todayInOrlando();

  return (
    <>
      <section className="hero has-photo" id="search">
        <HeroPhotos />
        <div className="wrap">
          <div className="eyebrow">{t("hero.eyebrow")}</div>
          <h1>
            {t("hero.h1a")} <span className="accent">{t("hero.h1b")}</span>
          </h1>
          <p className="lead">{t("hero.lead")}</p>
          <div className="widget">
            <SearchWidget
              lang={lang}
              messages={messagesFor(lang, WIDGET_MESSAGES)}
              today={today}
              locations={locations.map((l) => toWidgetLocation(l, lang))}
              defaults={defaultSearch(today, defaultLocationId(locations))}
            />
          </div>
          <div className="reassure">
            <span>{t("reas.1")}</span>
            <span>{t("reas.2")}</span>
            <span>{t("reas.3")}</span>
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap grid3">
          {[
            { icon: <Icon.check />, title: t("why.1t"), body: t("why.1d") },
            { icon: <Icon.refresh />, title: t("why.2t"), body: t("why.2d") },
            { icon: <Icon.help />, title: t("why.3t"), body: t("why.3d") },
          ].map((w) => (
            <div className="tile" key={w.title}>
              <div className="ic">{w.icon}</div>
              <h2 className="tile-h">{w.title}</h2>
              <p>{w.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="affil">
        <div className="wrap">
          <div>
            <h2>{t("affil.t")}</h2>
            <p>{t("affil.d")}</p>
          </div>
          <Link className="btn btn-light" href={`/${lang}/affiliates`}>
            {t("affil.cta")} <span aria-hidden="true">→</span>
          </Link>
        </div>
      </section>

      {locations.length ? (
        <section className="sec">
          <div className="wrap">
            <div className="sec-head">
              <div>
                <div className="eyebrow">{t("home.popularEy")}</div>
                <h2>{t("home.popular")}</h2>
                <p>{t("home.popularSub")}</p>
              </div>
            </div>
            <div className="grid3">
              {locations.slice(0, 6).map((l) => (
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
