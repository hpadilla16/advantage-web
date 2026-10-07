"use client";

import { useMemo, useState } from "react";
import { classInfo } from "@/lib/fleet/acriss";
import { coverageKeys } from "@/lib/booking/coverage";
import type { Region } from "@/lib/geo";
import type { PickupKind } from "@/lib/locations/pickup";
import { createT, formatMoney, type Locale, type Messages } from "@/lib/i18n/format";
import type { DriverRules, OfferView } from "@/lib/search/results";
import { EstimateBreakdown, estimateHeadline } from "./EstimateBreakdown";
import { CarFrame, Icon } from "./icons";

type Sort = "priceAsc" | "priceDesc" | "size" | "mpg";
type Chip = "all" | "economy" | "compact" | "suvs" | "vans" | "seats7" | "special";

export interface ResultsProps {
  lang: Locale;
  /** Texts for this component (RESULTS_MESSAGES), sliced on the server. */
  messages: Messages;
  offers: OfferView[];
  currency: string;
  region: Region;
  pickupType: PickupKind;
  rules: DriverRules;
  locationCode: string;
  /** Booking page for this search (`/{lang}/book?…`), when online booking is on; else reserve by phone. */
  bookHref?: string;
  /** This location's rental terms page. */
  policiesHref: string;
}

const CHIPS: { id: Chip; key: string; match: (o: OfferView) => boolean }[] = [
  { id: "all", key: "chip.all", match: () => true },
  { id: "economy", key: "chip.economy", match: (o) => "MNEH".includes(o.classCode[0]) && o.group === "cars" },
  { id: "compact", key: "chip.compact", match: (o) => "CDIJSR".includes(o.classCode[0]) && o.group === "cars" },
  { id: "suvs", key: "chip.suv", match: (o) => o.group === "suvs" },
  { id: "vans", key: "chip.van", match: (o) => o.group === "vans" },
  { id: "seats7", key: "f.seats7", match: (o) => (o.passengers ?? 0) >= 7 },
  { id: "special", key: "chip.special", match: (o) => o.special },
];

const PHONE_HREF = "tel:18007775500";
const sentence = (s: string) => (/[.!?]$/.test(s) ? s : `${s}.`);
const total = (o: OfferView) => o.estimate?.total ?? Number.POSITIVE_INFINITY;

export function ResultsView(p: ResultsProps) {
  const t = createT(p.messages);
  const money = (c: number, whole = false) => formatMoney(c, p.currency, p.lang, whole);
  // "Florida residents or a Florida driver's license: Credit card only, no debit · Deposit up to $1,000 · …"
  const flResident = () => {
    const r = p.rules.floridaResident;
    if (!r) return "";
    const terms = [r.creditOnly ? t("req.creditOnly") : null, r.deposit ? t("req.deposit", { v: money(r.deposit, true) }) : null, r.milesPerDay ? t("req.miles", { n: r.milesPerDay }) : null];
    return t("req.flResident", { terms: terms.filter(Boolean).join(" · ") });
  };
  const [disp, setDisp] = useState<"total" | "day">("total");
  const [sort, setSort] = useState<Sort>("priceAsc");
  const [chip, setChip] = useState<Chip>("all");
  const [open, setOpen] = useState<string | null>(null);
  const [details, setDetails] = useState<Record<string, boolean>>({});

  const filtered = chip !== "all";
  const list = useMemo(() => {
    const chipMatch = CHIPS.find((c) => c.id === chip)!.match;
    const out = p.offers.filter(chipMatch);
    return out.sort((a, b) => {
      if (sort === "priceDesc") return total(b) - total(a);
      if (sort === "size") return b.sizeRank - a.sizeRank || total(a) - total(b);
      if (sort === "mpg") return (b.mpg?.highway ?? 0) - (a.mpg?.highway ?? 0);
      return total(a) - total(b);
    });
  }, [p.offers, chip, sort]);

  // "From" prices are shown in whole units, rounded up so they never undercut the real total.
  const minFor = (pred: (o: OfferView) => boolean) => {
    const totals = p.offers.filter(pred).map(total).filter(Number.isFinite);
    return totals.length ? Math.ceil(Math.min(...totals) / 100) * 100 : undefined;
  };
  const clearFilters = () => setChip("all");

  const ruleText = (r: DriverRules["notes"][number]) => {
    if (r === "florida-local") {
      return [
        t("req.creditOnly"),
        p.rules.milesPerDay ? t("req.miles", { n: p.rules.milesPerDay }) : null,
      ]
        .filter(Boolean)
        .join(" · ");
    }
    if (r === "florida-resident") return flResident();
    if (r === "no-debit") return t("req.noDebit");
    if (r === "young-fee") return t("req.youngFee");
    if (r === "min-age") return t("req.minAge", { n: p.rules.locationMinAge ?? 21 });
    return t("req.intl");
  };

  const openOffer = p.offers.find((o) => o.offerId === open);
  const name = (o: OfferView) => (o.special ? t("card.ourChoice") : (o.model ?? classInfo(o.classCode).label[p.lang]));
  const bookLink = (o: OfferView) =>
    p.bookHref ? `${p.bookHref}&rate=${encodeURIComponent(o.rateId)}&cls=${encodeURIComponent(o.classCode)}` : undefined;

  return (
    <div className="res-layout single">
      <div>
        <div className="toolbar">
          <h1 className="res-title" aria-live="polite">
            {filtered ? t("res.showing", { n: list.length, t: p.offers.length }) : t("res.count", { n: list.length, loc: p.locationCode })}
          </h1>
          <div className="seg2" role="group" aria-label={`${t("res.total")} / ${t("res.perDay")}`}>
            <button type="button" aria-pressed={disp === "total"} onClick={() => setDisp("total")}>
              {t("res.total")}
            </button>
            <button type="button" aria-pressed={disp === "day"} onClick={() => setDisp("day")}>
              {t("res.perDay")}
            </button>
          </div>
          <label className="sr" htmlFor="sort">
            {t("res.sort")}
          </label>
          <select id="sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="priceAsc">{t("sort.priceAsc")}</option>
            <option value="priceDesc">{t("sort.priceDesc")}</option>
            <option value="size">{t("sort.size")}</option>
            <option value="mpg">{t("sort.mpg")}</option>
          </select>
        </div>

        <div className="chips">
          {CHIPS.map((c) => {
            const from = minFor(c.match);
            if (c.id !== "all" && from === undefined) return null;
            return (
              <button key={c.id} type="button" className="chip" aria-pressed={chip === c.id} onClick={() => setChip(c.id)}>
                {t(c.key)}
                {from !== undefined ? (
                  <small>
                    {t("home.from")} {money(from, true)}
                  </small>
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Said once for the whole list, not on every car. */}
        <div className="req-box">
          <h2 className="req-h">{t("req.title")}</h2>
          <ul>
            <li>{p.rules.deposit ? t("req.payDeposit", { v: money(p.rules.deposit, true) }) : t("req.pay")}</li>
            <li>{sentence(t(p.pickupType === "shuttle" ? "card.shuttle" : p.pickupType === "city" ? "card.city" : "card.terminal"))}</li>
            {coverageKeys(p.region).map((k) => (
              <li key={k}>{sentence(t(k))}</li>
            ))}
            {p.rules.notes.map((n) => (
              <li key={n}>{sentence(ruleText(n))}</li>
            ))}
            <li>
              {t("req.cancel")} <a className="text-link" href={p.policiesHref}>{t("req.terms")}</a>.
            </li>
          </ul>
        </div>

        {p.offers.length === 0 ? <p className="err-reason">{t("err.no_rates")}</p> : null}
        {p.offers.length > 0 && list.length === 0 ? (
          <div style={{ padding: "24px 0" }}>
            <p className="muted">{t("res.none")}</p>
            <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 10 }} onClick={clearFilters}>
              {t("f.clear")}
            </button>
          </div>
        ) : null}

        {list.map((o, i) => {
          const info = classInfo(o.classCode);
          const e = o.estimate;
          const isOpen = open === o.offerId;
          const showDetails = !!details[o.offerId] && !isOpen;
          const perDay = e && e.rentalDays > 0 ? Math.round(e.total / e.rentalDays) : undefined;
          const tooYoung = o.minAge !== undefined && o.minAge > p.rules.driverMinAge;
          const miles = o.freeMiles ? t("rate.milesFree", { n: o.freeMiles }) : t("rate.milesUnlimited");
          return (
            <article className={`vcard${isOpen ? " open" : ""}`} key={o.offerId}>
              <div className="vrow">
                <CarFrame group={o.group} photo={o.photo} eager={i < 2} caption={t(o.photo ? "photo.sample" : "photo")} decorative />
                <div className="vinfo">
                  <div className="cls">{info.label[p.lang]}</div>
                  <h2 className="vname">
                    {name(o)}
                    {o.special ? null : <small>{t("card.orSimilar")}</small>}
                  </h2>
                  <div className="specs">
                    {o.passengers ? (
                      <span>
                        <Icon.seat />
                        {t("card.seats", { n: o.passengers })}
                      </span>
                    ) : null}
                    {o.luggage ? (
                      <span>
                        <Icon.bag />
                        {t("card.luggage", { n: o.luggage })}
                      </span>
                    ) : null}
                    <span>
                      <Icon.gear />
                      {t("card.auto")}
                    </span>
                    {o.mpg?.highway ? (
                      <span>
                        <Icon.fuel />
                        {t("card.mpg", { n: o.mpg.highway })}
                      </span>
                    ) : null}
                    <span>
                      <Icon.check />
                      {p.rules.milesPerDay ? t("rate.incLocal", { n: p.rules.milesPerDay }) : miles}
                    </span>
                    {o.minAge && !tooYoung ? (
                      <span>
                        <Icon.user />
                        {t("card.minAge", { n: o.minAge })}
                      </span>
                    ) : null}
                  </div>
                  {tooYoung || (!p.rules.creditCardOnly && !o.debitAllowed) ? (
                    <div className="labels">
                      {tooYoung ? <span className="badge warn">{t("card.ageBlocked", { n: o.minAge! })}</span> : null}
                      {!p.rules.creditCardOnly && !o.debitAllowed ? <span className="badge warn">{t("card.debitNo")}</span> : null}
                    </div>
                  ) : null}
                  {showDetails && e ? <EstimateBreakdown estimate={e} lang={p.lang} t={t} showPaidNote={false} /> : null}
                </div>
                <div className="vprice">
                  <div>
                    {e ? (
                      disp === "total" ? (
                        <>
                          <div className="big tnum">{money(e.total)}</div>
                          <div className="alt tnum">
                            {t("card.totalFor", { d: e.rentalDays })}
                            {perDay !== undefined ? ` · ${money(perDay)}${t("card.perDayShort")}` : ""}
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="big tnum">
                            {perDay !== undefined ? money(perDay) : "—"}
                            <small>{t("card.perDayShort")}</small>
                          </div>
                          <div className="alt tnum">
                            {t("card.totalFor", { d: e.rentalDays })}: {money(e.total)}
                          </div>
                        </>
                      )
                    ) : (
                      <div className="alt">{t("card.priceByPhone")}</div>
                    )}
                    {e ? (
                      <div className="incl" style={estimateHeadline(e) === "partial" ? { color: "var(--warn)" } : undefined}>
                        {t(
                          { complete: "card.incl", "plus-tax": "card.inclPlusTax", partial: "card.inclPartial" }[estimateHeadline(e)],
                        )}
                      </div>
                    ) : null}
                  </div>
                  <div className="actions">
                    {e ? (
                      <button
                        type="button"
                        className="btn-link"
                        aria-expanded={showDetails}
                        onClick={() => setDetails((d) => ({ ...d, [o.offerId]: !d[o.offerId] }))}
                      >
                        {showDetails ? t("card.hideBreak") : t("card.breakdown")}
                      </button>
                    ) : null}
                    {bookLink(o) ? (
                      // Online booking: Choose goes straight to the booking page.
                      <a className="btn btn-primary btn-sm" href={bookLink(o)}>
                        {t("card.choose")}
                        <span className="sr"> {name(o)}</span>
                      </a>
                    ) : (
                      <button
                        type="button"
                        className={`btn ${isOpen ? "btn-ghost" : "btn-primary"} btn-sm`}
                        aria-expanded={isOpen}
                        onClick={() => setOpen(isOpen ? null : o.offerId)}
                      >
                        {isOpen ? t("card.close") : t("card.choose")}
                        <span className="sr"> {name(o)}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
              {isOpen ? (
                <div className="expand single">
                  {e ? <EstimateBreakdown estimate={e} lang={p.lang} t={t} showPaidNote={false} /> : null}
                  <div className="exp-foot">
                    {bookLink(o) ? (
                      <a className="btn btn-primary" href={bookLink(o)}>
                        {t("rate.continue")}
                      </a>
                    ) : (
                      <>
                        <span className="muted" style={{ fontSize: 13, maxWidth: "52ch" }}>
                          {t("res.bookingSoon", { code: o.classCode })}
                        </span>
                        <a className="btn btn-primary" href={PHONE_HREF}>
                          <Icon.phone style={{ width: 18, height: 18 }} /> {t("res.reserve")}
                        </a>
                      </>
                    )}
                  </div>
                </div>
              ) : null}
            </article>
          );
        })}
      </div>

      {openOffer ? (
        <div className="mbar">
          <div className="t">
            {name(openOffer)}
            {openOffer.estimate ? <b className="tnum">{money(openOffer.estimate.total)}</b> : null}
          </div>
          {bookLink(openOffer) ? (
            <a className="btn btn-primary btn-sm" href={bookLink(openOffer)}>
              {t("rate.continue")}
            </a>
          ) : (
            <a className="btn btn-primary btn-sm" href={PHONE_HREF}>
              <Icon.phone style={{ width: 16, height: 16 }} /> {t("misc.call")}
            </a>
          )}
        </div>
      ) : null}

    </div>
  );
}
