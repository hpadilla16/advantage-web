import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { Icon } from "@/components/icons";
import { ResultsView } from "@/components/ResultsView";
import { SearchWidget } from "@/components/SearchWidget";
import { bookingEnabled } from "@/lib/booking/enabled";
import { formatDate, formatTime, hasMessage, isLocale, messagesFor, translator } from "@/lib/i18n";
import { RESULTS_MESSAGES, WIDGET_MESSAGES } from "@/lib/i18n/prefixes";
import { shortLabel } from "@/lib/locations/identity";
import { contextFromHeaders } from "@/lib/request";
import { activeLocations, defaultLocationId } from "@/lib/search/locations";
import { searchToParams } from "@/lib/search/params";
import { parseSearch, type SearchQuery } from "@/lib/search/query";
import { searchResults } from "@/lib/search/results";
import { NO_INDEX } from "@/lib/seo";
import { defaultSearch, todayInOrlando, toWidgetLocation } from "@/lib/search/widget";

export async function generateMetadata({ params }: PageProps<"/[lang]/results">): Promise<Metadata> {
  const { lang } = await params;
  return { title: translator(isLocale(lang) ? lang : "en")("title.results"), robots: NO_INDEX };
}

export default async function Results({ params, searchParams }: PageProps<"/[lang]/results">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const sp = await searchParams;
  // A bare /results (no search yet) goes to the search form.
  if (Object.keys(sp).length === 0) redirect(`/${lang}#search`);

  const t = translator(lang);
  const today = todayInOrlando();
  const locations = await activeLocations(lang);
  const widgetLocations = locations.map((l) => toWidgetLocation(l, lang));
  const labelOf = (id: string) => {
    const x = locations.find((l) => l.id === id);
    return x ? (x.code ?? x.name) : shortLabel(id, lang);
  };
  const widgetMessages = messagesFor(lang, WIDGET_MESSAGES);
  const parsed = parseSearch(sp);

  const editor = (defaults: Parameters<typeof SearchWidget>[0]["defaults"], key: string) => (
    <div className="widget" style={{ marginTop: 0 }}>
      <SearchWidget key={key} lang={lang} messages={widgetMessages} today={today} locations={widgetLocations} defaults={defaults} />
    </div>
  );
  const callLink = (
    <a className="btn btn-ghost btn-sm" href="tel:18007775500">
      <Icon.phone style={{ width: 16, height: 16 }} /> {t("misc.call")}
    </a>
  );

  if (!parsed.success) {
    return (
      <div className="wrap" style={{ paddingBlock: "32px 60px" }}>
        <div className="panel err-panel" role="alert">
          <h1 className="panel-h1">{t("err.title")}</h1>
          <p className="err-reason">{t("err.invalid")}</p>
          <div className="hero-actions">
            <a className="btn btn-primary btn-sm" href="#edit">
              {t("err.again")}
            </a>
            {callLink}
          </div>
        </div>
        <div id="edit">{editor(defaultSearch(today, defaultLocationId(locations)), "invalid")}</div>
      </div>
    );
  }

  const q: SearchQuery = parsed.data;
  const key = searchToParams(q).toString();
  const outcome = await searchResults(q, lang, contextFromHeaders(await headers()));
  const defaults = {
    location: q.location,
    returnLocation: q.returnLocation,
    pickupDate: q.pickupDate,
    pickupTime: q.pickupTime,
    dropoffDate: q.dropoffDate,
    dropoffTime: q.dropoffTime,
    age: q.age,
    residence: q.residence,
    floridaLocal: q.floridaLocal,
    discountCode: q.discountCode,
  };
  const days = outcome.ok ? outcome.offers.find((o) => o.estimate)?.estimate?.rentalDays : undefined;

  const trip = (
    <div className="sumbar">
      <div className="wrap">
        <p className="trip">
          <span>
            {labelOf(q.location)}
            {q.returnLocation && q.returnLocation !== q.location ? ` → ${labelOf(q.returnLocation)}` : ""}
          </span>
          <span className="sep"> · </span>
          <span>
            {formatDate(q.pickupDate, lang)} {formatTime(q.pickupTime, lang)} – {formatDate(q.dropoffDate, lang)}{" "}
            {formatTime(q.dropoffTime, lang)}
          </span>
          {days ? (
            <>
              <span className="sep"> · </span>
              <span>{t("trip.days", { n: days })}</span>
            </>
          ) : null}
        </p>
        <span className="spacer" />
        <a className="btn btn-ghost btn-sm" href="#edit">
          {t("res.edit")}
        </a>
      </div>
    </div>
  );

  if (!outcome.ok) {
    const reasonKey = `err.${outcome.error}`;
    return (
      <>
        {trip}
        <div className="wrap" style={{ paddingBlock: "24px 60px" }}>
          <div className="panel err-panel" role="alert">
            <h1 className="panel-h1">{t("err.title")}</h1>
            <p className="err-reason">{hasMessage(reasonKey) ? t(reasonKey) : t("err.generic")}</p>
            <div className="hero-actions">
              <a className="btn btn-primary btn-sm" href="#edit">
                {t("err.again")}
              </a>
              {callLink}
            </div>
          </div>
          <div id="edit">{editor(defaults, key)}</div>
        </div>
      </>
    );
  }

  return (
    <>
      {trip}
      <div className="wrap" style={{ paddingTop: 18 }}>
        {outcome.sample ? (
          <div className="banner sample">
            <Icon.info style={{ width: 18, height: 18, flex: "none" }} />
            <span>{t("sample.notice")}</span>
          </div>
        ) : null}
        <ResultsView
          key={key}
          lang={lang}
          messages={messagesFor(lang, RESULTS_MESSAGES)}
          offers={outcome.offers}
          currency={outcome.currency}
          region={outcome.region}
          pickupType={outcome.pickupType}
          rules={outcome.rules}
          locationCode={outcome.location.code ?? outcome.location.names[lang]}
          bookHref={bookingEnabled() ? `/${lang}/book?${key}` : undefined}
          policiesHref={`/${lang}/locations/${outcome.location.slug}/policies`}
        />
        <section id="edit" style={{ paddingBlock: "32px 60px" }}>
          <h2 style={{ fontSize: 20, marginBottom: 12 }}>{t("res.edit")}</h2>
          {editor(defaults, key)}
        </section>
      </div>
    </>
  );
}
