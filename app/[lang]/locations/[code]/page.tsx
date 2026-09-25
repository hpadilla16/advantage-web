import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/icons";
import { hoursLine, pickupLine } from "@/components/LocationCard";
import { SearchWidget } from "@/components/SearchWidget";
import { locationContent } from "@/lib/content/locations";
import type { Location, Policy } from "@/lib/domain/types";
import { addDays } from "@/lib/hours";
import { formatMoney, isLocale, translator } from "@/lib/i18n";
import { countryLabel, sentenceCase } from "@/lib/text";
import { defaultSearch, todayInOrlando, toWidgetLocation } from "@/lib/search/widget";
import { getTsd } from "@/lib/tsd";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/locations/[code]">): Promise<Metadata> {
  const { code } = await params;
  return { title: code.toUpperCase() };
}

export default async function LocationPage({ params }: PageProps<"/[lang]/locations/[code]">) {
  const { lang, code } = await params;
  if (!isLocale(lang)) notFound();
  const t = translator(lang);
  const tsd = getTsd();
  let locations: Location[] = [];
  try {
    locations = (await tsd.locations()).filter((l) => l.status === "active");
  } catch {
    /* rendered below as not found / unavailable */
  }
  const l = locations.find((x) => x.id === code.toUpperCase());
  if (!l) notFound();

  const today = todayInOrlando();
  const content = locationContent(l.id, { includeSample: tsd.mode === "mock" });
  const [policies, cards] = await Promise.all([
    tsd.client.getPolicies(l.id).catch((): Policy[] => []),
    tsd.client.getAcceptedCards(l.id).catch(() => []),
  ]);
  const wanted = lang === "es" ? "SPANISH" : "ENGLISH";
  const shownPolicies = policies.filter((p) => p.language === wanted).length
    ? policies.filter((p) => p.language === wanted)
    : policies.filter((p) => p.language === "ENGLISH");
  const money = (c: number) => formatMoney(c, l.currency, lang);
  const weekDates = [...Array(7)].map((_, i) => addDays(today, i));
  const florida = l.address.country === "US" && l.address.state === "FL";
  const insurance = florida ? t("ins.FL") : l.address.country === "MX" ? t("ins.MX") : l.address.country === "CR" ? t("ins.CR") : t("ins.none");

  return (
    <>
      <section className="hero-min">
        <div className="wrap">
          <div className="eyebrow" style={{ color: "var(--teal)" }}>
            {t("loc.ey")} · {l.id}
          </div>
          <h1>{l.name}</h1>
          <p>{[l.address.city, countryLabel(l.address.country, l.address.countryName, lang)].filter(Boolean).join(" · ")}</p>
          <div className="loc-meta" style={{ borderTopColor: "rgba(255,255,255,.12)", color: "rgba(255,255,255,.78)" }}>
            <span>
              {l.airport === "in" || l.airport === "city" ? <Icon.pin /> : <Icon.bus />}
              {pickupLine(l, t)}
            </span>
            <span>
              <Icon.clock />
              {hoursLine(l, today, lang)}
            </span>
            <span>
              {t("loc.operated")}: {content?.operator ?? (l.type === "affiliate" ? "Advantage affiliate" : "Advantage Rent A Car")}
            </span>
          </div>
        </div>
      </section>

      <div className="wrap stack" style={{ paddingBlock: "24px 60px" }}>
        <div className="panel">
          <h2>{t("loc.book")}</h2>
          <div className="widget" style={{ marginTop: 12, boxShadow: "none", padding: 0, background: "transparent" }}>
            <SearchWidget lang={lang} today={today} locations={locations.map((l) => toWidgetLocation(l, lang))} defaults={defaultSearch(today, l.id)} />
          </div>
        </div>

        <div className="grid3">
          <div className="panel">
            <h3>{t("loc.pickup")}</h3>
            <p className="muted" style={{ fontSize: 14 }}>
              {content?.directions ?? pickupLine(l, t)}
            </p>
            {l.address.line1 ? (
              <p className="muted" style={{ fontSize: 14, marginTop: 8 }}>
                {[l.address.line1, l.address.city, l.address.state, l.address.postalCode].filter(Boolean).join(", ")}
              </p>
            ) : null}
          </div>
          <div className="panel">
            <h3>{t("loc.hours")}</h3>
            <table className="hours">
              <tbody>
                {weekDates.map((d) => (
                  <tr key={d}>
                    <td>{new Intl.DateTimeFormat(lang === "es" ? "es-MX" : "en-US", { weekday: "long", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`))}</td>
                    <td>{hoursLine(l, d, lang)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="panel">
            <h3>{t("loc.contact")}</h3>
            {l.phone ? (
              <a className="call" href={`tel:${l.phone.replace(/[^\d+]/g, "")}`}>
                <Icon.phone style={{ width: 18, height: 18 }} /> <b>{l.phone}</b>
              </a>
            ) : null}
            {l.email ? (
              <p className="muted" style={{ fontSize: 14, marginTop: 8 }}>
                {l.email}
              </p>
            ) : null}
            {content?.afterHoursReturns ? (
              <>
                <h3 style={{ marginTop: 14 }}>{t("loc.returns")}</h3>
                <p className="muted" style={{ fontSize: 14 }}>
                  {content.afterHoursReturns.how}
                  {content.afterHoursReturns.fee ? ` ${money(content.afterHoursReturns.fee)}` : ""}
                </p>
              </>
            ) : null}
          </div>
        </div>

        <div className="grid3">
          <div className="panel">
            <h3>{t("loc.deposit")}</h3>
            {content ? (
              <>
                <p className="muted" style={{ fontSize: 14 }}>
                  {t("loc.dep1", { v: money(content.deposit.credit) })}
                </p>
                {content.deposit.debitAccepted !== "no" && content.deposit.debit ? (
                  <p className="muted" style={{ fontSize: 14, marginTop: 6 }}>
                    {t("loc.dep2", { d: money(content.deposit.debit) })}
                  </p>
                ) : null}
                {content.localRenter ? (
                  <p className="muted" style={{ fontSize: 14, marginTop: 6 }}>
                    {content.localRenter.description}
                  </p>
                ) : null}
              </>
            ) : (
              <p className="muted" style={{ fontSize: 14 }}>
                {t("loc.notConfirmed")}
              </p>
            )}
          </div>
          <div className="panel">
            <h3>{t("loc.insurance")}</h3>
            <p className="muted" style={{ fontSize: 14 }}>
              {insurance}
            </p>
          </div>
          <div className="panel">
            <h3>{t("loc.bring")}</h3>
            <ul className="muted" style={{ fontSize: 14, paddingLeft: 18, margin: 0, display: "grid", gap: 6 }}>
              <li>{t("loc.bring1")}</li>
              <li>{t("loc.bring2")}</li>
              <li>{t("loc.bring3")}</li>
            </ul>
          </div>
        </div>

        <div className="grid3">
          <div className="panel">
            <h3>{t("loc.counterCharges")}</h3>
            {content ? (
              content.counterCharges.length ? (
                <div className="breakdown">
                  {content.counterCharges.map((c) => (
                    <div className="bl" key={c.name}>
                      <span>
                        {sentenceCase(c.name)}
                        {!c.always && c.appliesWhen ? ` (${c.appliesWhen})` : ""}
                      </span>
                      <span className="tnum">
                        {c.basis === "percent-of-rate"
                          ? `${c.percent}%`
                          : `${money(c.amount ?? 0)}${c.basis === "per-day" ? t("loc.perDay") : ` ${t("loc.perRental")}`}`}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="muted" style={{ fontSize: 14 }}>—</p>
              )
            ) : (
              <p className="muted" style={{ fontSize: 14 }}>
                {t("loc.notConfirmed")}
              </p>
            )}
          </div>
          <div className="panel">
            <h3>{t("loc.protection")}</h3>
            {content?.protection.length ? (
              <div className="stack" style={{ gap: 10 }}>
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
            ) : (
              <p className="muted" style={{ fontSize: 14 }}>
                {t("loc.notConfirmed")}
              </p>
            )}
          </div>
          <div className="panel">
            <h3>{t("loc.cards")}</h3>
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

        {shownPolicies.length ? (
          <div className="panel">
            <h2>{t("loc.policies")}</h2>
            {shownPolicies.map((p, i) => (
              <details key={`${p.type}-${i}`}>
                <summary>{t(`pol.${p.type.toUpperCase()}`).startsWith("pol.") ? sentenceCase(p.type) : t(`pol.${p.type.toUpperCase()}`)}</summary>
                <p className="muted" style={{ fontSize: 14, marginTop: 6 }}>
                  {p.text}
                </p>
              </details>
            ))}
          </div>
        ) : null}

        <div className="panel">
          <h3>{t("loc.other")}</h3>
          <div className="badges">
            {locations
              .filter((x) => x.id !== l.id)
              .map((x) => (
                <Link key={x.id} className="chip" href={`/${lang}/locations/${x.id}`}>
                  {x.id} · {x.address.city}
                </Link>
              ))}
          </div>
        </div>
      </div>
    </>
  );
}
