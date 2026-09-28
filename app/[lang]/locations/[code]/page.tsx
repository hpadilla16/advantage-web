import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/icons";
import { hoursLine, pickupLine } from "@/components/LocationCard";
import { SearchWidget } from "@/components/SearchWidget";
import { locationContent } from "@/lib/content/locations";
import type { Policy } from "@/lib/domain/types";
import { nowIn, regionOf, timeZoneOf } from "@/lib/geo";
import { addDays } from "@/lib/hours";
import { formatMoney, hasMessage, intlLocale, isLocale, messagesFor, translator } from "@/lib/i18n";
import { WIDGET_MESSAGES } from "@/lib/i18n/prefixes";
import { activeLocations } from "@/lib/search/locations";
import { defaultSearch, toWidgetLocation } from "@/lib/search/widget";
import { countryLabel, sentenceCase } from "@/lib/text";
import { getTsd } from "@/lib/tsd";

export async function generateMetadata({ params }: PageProps<"/[lang]/locations/[code]">): Promise<Metadata> {
  const { code } = await params;
  const l = (await activeLocations()).find((x) => x.id === code.toUpperCase());
  return { title: l ? `${l.name} (${l.id})` : code.toUpperCase() };
}

export default async function LocationPage({ params }: PageProps<"/[lang]/locations/[code]">) {
  const { lang, code } = await params;
  if (!isLocale(lang)) notFound();
  const t = translator(lang);
  const tsd = getTsd();
  const locations = await activeLocations();
  const l = locations.find((x) => x.id === code.toUpperCase());
  if (!l) notFound();

  const zone = timeZoneOf({ ...l.address, utcOffsetMinutes: l.utcOffsetMinutes });
  const today = nowIn(zone).date;
  const content = locationContent(l.id, { includeSample: tsd.mode === "mock", lang });
  const [policies, cards] = await Promise.all([
    tsd.policies(l.id).catch((): Policy[] => []),
    tsd.cards(l.id).catch(() => []),
  ]);
  const wanted = lang === "es" ? "SPANISH" : "ENGLISH";
  const shownPolicies = policies.some((p) => p.language === wanted)
    ? policies.filter((p) => p.language === wanted)
    : policies.filter((p) => p.language === "ENGLISH");
  const money = (c: number) => formatMoney(c, l.currency, lang);
  const region = regionOf(l.address);
  const insurance = t(region === "FL" ? "ins.FL" : region === "MX" ? "ins.MX" : region === "CR" ? "ins.CR" : "ins.none");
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
      <section className="hero-min">
        <div className="wrap">
          <div className="eyebrow">
            {t("loc.ey")} · {l.id}
          </div>
          <h1>{l.name}</h1>
          <p>{[l.address.city, country].filter(Boolean).join(" · ")}</p>
          <div className="loc-meta" style={{ borderTopColor: "rgba(255,255,255,.12)", color: "rgba(255,255,255,.78)" }}>
            <span>
              {l.airport === "in" || l.airport === "city" ? <Icon.pin /> : <Icon.bus />}
              {pickupLine(l, t)}
            </span>
            <span>
              <Icon.clock />
              {t("loc.today")}: {hoursLine(l, today, lang)}
            </span>
            <span>
              {t("loc.operated")}: {content?.operator ?? (l.type === "affiliate" ? t("loc.affiliate") : "Advantage Rent A Car")}
            </span>
          </div>
          <div className="hero-actions">
            <a className="btn btn-primary" href="#book">
              {t("loc.showCars")}
            </a>
            <a className="btn btn-ghost" style={{ color: "#fff", borderColor: "rgba(255,255,255,.3)" }} href={phoneHref}>
              <Icon.phone style={{ width: 18, height: 18 }} /> {l.phone ?? "1-800-777-5500"}
            </a>
          </div>
        </div>
      </section>

      <div className="wrap stack" style={{ paddingBlock: "24px 60px" }}>
        {tsd.mode === "mock" ? (
          <div className="banner sample">
            <Icon.info style={{ width: 18, height: 18, flex: "none" }} />
            <span>{t("sample.notice")}</span>
          </div>
        ) : null}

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
              {content?.afterHoursReturns ? (
                <p className="muted" style={{ fontSize: 14, marginTop: 10 }}>
                  <b>{t("loc.returns")}:</b> {content.afterHoursReturns.how}
                  {content.afterHoursReturns.fee ? ` (${money(content.afterHoursReturns.fee)})` : ""}
                </p>
              ) : null}
              {l.email ? (
                <p style={{ fontSize: 14, marginTop: 10 }}>
                  <a href={`mailto:${l.email}`}>{l.email}</a>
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
                        {new Intl.DateTimeFormat(intlLocale(lang), { weekday: "long", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`))}
                        {i === 0 ? ` (${t("loc.today")})` : ""}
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
          <h2 id="at-counter">{t("loc.atCounter")}</h2>
          {content ? (
            <div className="two-col" style={{ marginTop: 10 }}>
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
          ) : (
            <p className="muted" style={{ fontSize: 14, marginTop: 6 }}>
              {t("loc.notConfirmed")}
            </p>
          )}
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

        <section className="panel" aria-labelledby="bring">
          <h2 id="bring">{t("loc.bring")}</h2>
          <ul style={{ fontSize: 14, paddingLeft: 18, margin: "6px 0 0", display: "grid", gap: 6 }}>
            <li>{t("loc.bring1")}</li>
            <li>{content?.deposit.debitAccepted === "no" ? t("loc.bring2Credit") : t("loc.bring2")}</li>
            <li>{t("loc.bring3")}</li>
          </ul>
          {shownPolicies.length ? (
            <>
              <h3 style={{ marginTop: 16 }}>{t("loc.policies")}</h3>
              <p style={{ marginTop: 6 }}>
                <Link href={`/${lang}/locations/${l.id}/policies`}>{t("pol.viewAll")} →</Link>
              </p>
              {shownPolicies.map((p, i) => {
                const key = `pol.${p.type.toUpperCase()}`;
                return (
                  <details key={`${p.type}-${i}`}>
                    <summary>{hasMessage(key) ? t(key) : sentenceCase(p.type)}</summary>
                    <p className="muted" style={{ fontSize: 14, marginTop: 6 }}>
                      {p.text}
                    </p>
                  </details>
                );
              })}
            </>
          ) : null}
        </section>

        <section className="panel" id="book" aria-labelledby="book-h">
          <h2 id="book-h">{t("loc.book")}</h2>
          <div className="widget" style={{ marginTop: 12, boxShadow: "none", padding: 0, background: "transparent" }}>
            <SearchWidget
              lang={lang}
              messages={messagesFor(lang, WIDGET_MESSAGES)}
              today={today}
              locations={locations.map((x) => toWidgetLocation(x, lang))}
              defaults={defaultSearch(today, l.id)}
            />
          </div>
        </section>

        <section className="panel" aria-labelledby="nearby">
          <h2 id="nearby" style={{ fontSize: 17 }}>
            {nearby.length ? t("loc.moreIn", { c: country }) : t("loc.allLink")}
          </h2>
          <div className="badges">
            {nearby.map((x) => (
              <Link key={x.id} className="chip" href={`/${lang}/locations/${x.id}`}>
                {x.id} · {x.address.city}
              </Link>
            ))}
            <Link className="chip" href={`/${lang}/locations`}>
              {t("loc.allLink")} →
            </Link>
          </div>
        </section>
      </div>
    </>
  );
}
