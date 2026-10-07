import type { Metadata } from "next";
import { coverageKeys } from "@/lib/booking/coverage";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { Icon } from "@/components/icons";
import { hoursLine, pickupLine } from "@/components/LocationCard";
import { SearchWidget } from "@/components/SearchWidget";
import { locationContent } from "@/lib/content/locations";
import { nowIn, regionOf, timeZoneOf } from "@/lib/geo";
import { addDays } from "@/lib/hours";
import { formatMoney, intlLocale, isLocale, messagesFor, translator } from "@/lib/i18n";
import { WIDGET_MESSAGES } from "@/lib/i18n/prefixes";
import { fullLabel } from "@/lib/locations/identity";
import { findLocation } from "@/lib/locations/find";
import { activeLocations } from "@/lib/search/locations";
import { defaultSearch, toWidgetLocation } from "@/lib/search/widget";
import { countryLabel, sentenceCase } from "@/lib/text";
import { alternates } from "@/lib/seo";
import { jsonLd, locationSchema } from "@/lib/seo-schema";
import { getTsd } from "@/lib/tsd";

export async function generateMetadata({ params }: PageProps<"/[lang]/locations/[code]">): Promise<Metadata> {
  const { lang, code } = await params;
  if (!isLocale(lang)) return {};
  const t = translator(lang);
  const l = findLocation(await activeLocations(lang), code)?.location;
  if (!l) return { title: t("title.notFound") };
  const label = l.code ? `${l.name} (${l.code})` : l.name;
  return {
    title: t("seo.locTitle", { loc: label }),
    description: t("seo.locDesc", { loc: label, pickup: pickupLine(l, t) }),
    alternates: alternates(lang, `/locations/${l.slug}`),
  };
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default async function LocationPage({ params }: PageProps<"/[lang]/locations/[code]">) {
  const { lang, code } = await params;
  if (!isLocale(lang)) notFound();
  const t = translator(lang);
  const tsd = getTsd();
  const locations = await activeLocations(lang);
  // No list means TSD is down (activeLocations answers an outage with []): a 500 tells search
  // engines to retry; a 404 would drop the page that advantage.com's old URLs now redirect to.
  if (!locations.length) throw new Error("locations unavailable");
  const found = findLocation(locations, code);
  if (!found) notFound();
  // Old links used TSD's ID (/locations/MIAADV, /locations/MCO): send them, and search engines,
  // to the one URL (/locations/mia). A 308 only while nothing above this page suspends (a
  // loading.tsx or <Suspense> would turn it into a 200 with a client redirect).
  if (code !== found.location.slug) permanentRedirect(`/${lang}/locations/${found.location.slug}`);
  const l = found.location;

  const zone = timeZoneOf({ ...l.address, utcOffsetMinutes: l.utcOffsetMinutes });
  const today = nowIn(zone).date;
  const content = locationContent(l.id, { includeSample: tsd.mode === "mock", lang });
  // The full terms live on their own page (linked below), so only the cards are loaded here.
  const cards = await tsd.cards(l.id).catch(() => []);
  const money = (c: number) => formatMoney(c, l.currency, lang);
  const region = regionOf(l.address);
  const insurance = coverageKeys(region).map((k) => t(k)).join(" ");
  const country = countryLabel(l.address.country, l.address.countryName, lang);
  const phoneHref = l.phone ? `tel:${l.phone.replace(/[^\d+]/g, "")}` : "tel:18007775500";
  const nearby = locations.filter((x) => x.id !== l.id && x.address.country === l.address.country);
  const always = content?.counterCharges.filter((c) => c.always) ?? [];
  const maybe = content?.counterCharges.filter((c) => !c.always) ?? [];
  const chargeAmount = (c: (typeof always)[number]) =>
    c.basis === "percent-of-rate"
      ? `${c.percent}%`
      : `${money(c.amount ?? 0)}${c.basis === "per-day" ? t("loc.perDay") : ` ${t("loc.perRental")}`}`;

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(locationSchema(l, lang, today)) }} />
      <section className="hero-min">
        <div className="wrap">
          <h1>{l.code ? `${l.name} (${l.code})` : l.name}</h1>
          <p>
            {country} · {pickupLine(l, t)}
          </p>
        </div>
      </section>

      <div className="wrap stack" style={{ paddingBlock: "20px 60px" }}>
        {tsd.mode === "mock" ? (
          <div className="banner sample">
            <Icon.info style={{ width: 18, height: 18, flex: "none" }} />
            <span>{t("sample.notice")}</span>
          </div>
        ) : null}

        <section className="panel" id="book" aria-labelledby="book-h">
          <h2 id="book-h" className="sr">
            {t("loc.book")}
          </h2>
          <div className="widget widget-inline">
            <SearchWidget
              lang={lang}
              messages={messagesFor(lang, WIDGET_MESSAGES)}
              today={today}
              locations={locations.map((x) => toWidgetLocation(x, lang))}
              defaults={defaultSearch(today, l.id)}
            />
          </div>
        </section>

        <section className="panel" aria-labelledby="getting-there">
          <h2 id="getting-there">{t("loc.gettingThere")}</h2>
          <div className="two-col" style={{ marginTop: 10 }}>
            <div>
              <p style={{ fontSize: 15 }}>{content?.directions ?? pickupLine(l, t)}</p>
              {l.address.line1 ? (
                <p className="muted" style={{ fontSize: 14, marginTop: 8 }}>
                  {[l.address.line1, l.address.city, l.address.state, l.address.postalCode].filter(Boolean).join(", ")}
                </p>
              ) : null}
              <p style={{ marginTop: 10 }}>
                <a className="call-inline" href={phoneHref}>
                  <Icon.phone style={{ width: 16, height: 16, verticalAlign: "-3px" }} /> {l.phone ?? "1-800-777-5500"}
                </a>
              </p>
              {content?.afterHoursReturns ? (
                <p className="muted" style={{ fontSize: 14, marginTop: 10 }}>
                  <b>{t("loc.returns")}:</b> {content.afterHoursReturns.how}
                  {content.afterHoursReturns.fee ? ` (${money(content.afterHoursReturns.fee)})` : ""}
                </p>
              ) : null}
            </div>
            <table className="hours">
              <caption className="sr">{t("loc.hours")}</caption>
              <tbody>
                {[...Array(7)].map((_, i) => {
                  const d = addDays(today, i);
                  return (
                    <tr key={d} className={i === 0 ? "today" : undefined}>
                      <td>
                        {capitalize(new Intl.DateTimeFormat(intlLocale(lang), { weekday: "long", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`)))}
                        {i === 0 ? ` (${t("loc.today").toLowerCase()})` : ""}
                      </td>
                      <td>{hoursLine(l, d, lang)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="panel" aria-labelledby="at-counter">
          {/* Not shown (Advantage, 2026-10-06), still the section's name for screen readers. */}
          <h2 id="at-counter" className="sr">
            {t("loc.atCounter")}
          </h2>
          {content ? (
            <div className="two-col">
              <div>
                <h3>{t("loc.charges")}</h3>
                {always.length || maybe.length ? (
                  <div className="breakdown">
                    {always.map((c) => (
                      <div className="bl" key={c.name}>
                        <span>{sentenceCase(c.name)}</span>
                        <span className="tnum">{chargeAmount(c)}</span>
                      </div>
                    ))}
                    {maybe.length ? <p className="est-sub">{t("est.notInTotal")}</p> : null}
                    {maybe.map((c) => (
                      <div className="bl maybe" key={c.name}>
                        <span>
                          {sentenceCase(c.name)}
                          {c.appliesWhen ? ` (${c.appliesWhen})` : ""}
                        </span>
                        <span className="tnum">+{chargeAmount(c)}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="muted" style={{ fontSize: 14 }}>—</p>
                )}
              </div>
              <div>
                <h3>{t("loc.deposit")}</h3>
                <p style={{ fontSize: 14 }}>{t("loc.dep1", { v: money(content.deposit.credit) })}</p>
                {content.deposit.debitAccepted !== "no" && content.deposit.debit ? (
                  <p style={{ fontSize: 14, marginTop: 6 }}>{t("loc.dep2", { d: money(content.deposit.debit) })}</p>
                ) : null}
                {content.localRenter ? (
                  <p className="muted" style={{ fontSize: 14, marginTop: 6 }}>
                    {content.localRenter.description}{" "}
                    {t("loc.localTerms", {
                      terms: [
                        content.localRenter.creditOnly ? t("req.creditOnly") : null,
                        content.localRenter.deposit ? t("req.deposit", { v: money(content.localRenter.deposit) }) : null,
                        content.localRenter.milesPerDay ? t("req.miles", { n: content.localRenter.milesPerDay }) : null,
                      ]
                        .filter(Boolean)
                        .join(" · "),
                    })}
                  </p>
                ) : null}
                <h3 style={{ marginTop: 14 }}>{t("loc.cards")}</h3>
                {cards.length ? (
                  <div className="wallets">
                    {cards.map((c) => (
                      <span key={c.code}>{c.name}</span>
                    ))}
                  </div>
                ) : (
                  <p className="muted" style={{ fontSize: 14 }}>
                    {t("loc.notConfirmed")}
                  </p>
                )}
              </div>
            </div>
          ) : null}
          <h3 style={{ marginTop: content ? 16 : 0 }}>{t("loc.bring")}</h3>
          <ul style={{ fontSize: 14, paddingLeft: 18, margin: "6px 0 0", display: "grid", gap: 4 }}>
            <li>{t("loc.bring1")}</li>
            <li>{content?.deposit.debitAccepted === "no" ? t("loc.bring2Credit") : t("loc.bring2")}</li>
            <li>{t("loc.bring3")}</li>
          </ul>
          <p style={{ marginTop: 12 }}>
            <Link className="text-link solo" href={`/${lang}/locations/${l.slug}/policies`}>
              {t("pol.viewAll")}
            </Link>
          </p>
        </section>

        <section className="panel" aria-labelledby="protection">
          <h2 id="protection">{t("loc.protectIns")}</h2>
          <p style={{ fontSize: 14, marginTop: 6 }}>{insurance}</p>
          {content?.protection.length ? (
            <div className="stack" style={{ gap: 10, marginTop: 12 }}>
              {content.protection.map((p) => (
                <div key={p.name}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontWeight: 700, fontSize: 14 }}>
                    <span>{p.name}</span>
                    <span className="tnum">
                      {money(p.amount)}
                      {p.per === "day" ? t("loc.perDay") : ` ${t("loc.perRental")}`}
                    </span>
                  </div>
                  <p className="muted" style={{ fontSize: 13 }}>
                    {p.covers}
                  </p>
                </div>
              ))}
            </div>
          ) : null}
        </section>

        <section className="panel" aria-labelledby="nearby">
          <h2 id="nearby" style={{ fontSize: 17 }}>
            {nearby.length ? t("loc.moreIn", { c: country }) : t("loc.allLink")}
          </h2>
          <div className="badges">
            {nearby.map((x) => (
              <Link key={x.id} className="chip" href={`/${lang}/locations/${x.slug}`}>
                {fullLabel(x)}
              </Link>
            ))}
            <Link className="chip" href={`/${lang}/locations`}>
              {t("loc.allLink")}
            </Link>
          </div>
        </section>
      </div>
    </>
  );
}
