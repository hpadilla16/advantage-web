import { notFound } from "next/navigation";
import { Icon } from "@/components/icons";
import { LocationCard } from "@/components/LocationCard";
import { SearchWidget } from "@/components/SearchWidget";
import type { Location } from "@/lib/domain/types";
import { isLocale, translator } from "@/lib/i18n";
import { defaultSearch, todayInOrlando, toWidgetLocation } from "@/lib/search/widget";
import { getTsd } from "@/lib/tsd";

// Rendered per request: locations come from TSD and "today" moves.
export const dynamic = "force-dynamic";

export default async function Home({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = translator(lang);
  const today = todayInOrlando();
  let locations: Location[] = [];
  try {
    locations = (await getTsd().locations()).filter((l) => l.status === "active");
  } catch {
    // The page still renders; the widget shows no locations and help is one tap away.
  }
  const first = locations.find((l) => l.id === "MCO") ?? locations[0];

  return (
    <>
      <section className="hero" id="search">
        <div className="wrap">
          <div className="eyebrow">{t("hero.eyebrow")}</div>
          <h1>
            {t("hero.h1a")} <span className="accent">{t("hero.h1b")}</span>
          </h1>
          <p className="lead">{t("hero.lead")}</p>
          <div className="widget">
            <SearchWidget
              lang={lang}
              today={today}
              locations={locations.map((l) => toWidgetLocation(l, lang))}
              defaults={defaultSearch(today, first?.id ?? "")}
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
            { icon: <Icon.lock />, title: t("why.1t"), body: t("why.1d") },
            { icon: <Icon.refresh />, title: t("why.2t"), body: t("why.2d") },
            { icon: <Icon.gear />, title: t("why.3t"), body: t("why.3d") },
          ].map((w) => (
            <div className="tile" key={w.title}>
              <div className="ic">{w.icon}</div>
              <h3>{w.title}</h3>
              <p>{w.body}</p>
            </div>
          ))}
        </div>
      </section>

      {locations.length ? (
        <section className="sec" style={{ paddingTop: 0 }}>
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
      ) : null}

      <section className="affil">
        <div className="wrap">
          <div>
            <h2>{t("affil.t")}</h2>
            <p>{t("affil.d")}</p>
          </div>
          <a className="btn btn-ghost" style={{ color: "#fff", borderColor: "rgba(255,255,255,.3)" }} href="tel:18007775500">
            {t("affil.cta")}
          </a>
        </div>
      </section>
    </>
  );
}
