"use client";

import { useMemo, useRef, useState } from "react";
import { classInfo } from "@/lib/fleet/acriss";
import type { Region } from "@/lib/geo";
import { createT, formatMoney, type Locale, type Messages } from "@/lib/i18n/format";
import type { DriverRules, OfferView } from "@/lib/search/results";
import { EstimateBreakdown, estimateHeadline } from "./EstimateBreakdown";
import { CarFrame, Icon } from "./icons";
import { useFocusTrap } from "./useFocusTrap";

type Sort = "priceAsc" | "priceDesc" | "size" | "mpg";
type Chip = "all" | "economy" | "compact" | "suvs" | "vans" | "special";

export interface ResultsProps {
  lang: Locale;
  /** Texts for this component (RESULTS_MESSAGES), sliced on the server. */
  messages: Messages;
  offers: OfferView[];
  currency: string;
  region: Region;
  pickupType: "shuttle" | "terminal";
  rules: DriverRules;
  locationCode: string;
  /** Booking page for this search (`/{lang}/book?…`), when online booking is on; else reserve by phone. */
  bookHref?: string;
}

const CHIPS: { id: Chip; key: string; match: (o: OfferView) => boolean }[] = [
  { id: "all", key: "chip.all", match: () => true },
  { id: "economy", key: "chip.economy", match: (o) => "MNEH".includes(o.classCode[0]) && o.group === "cars" },
  { id: "compact", key: "chip.compact", match: (o) => "CDIJSR".includes(o.classCode[0]) && o.group === "cars" },
  { id: "suvs", key: "chip.suv", match: (o) => o.group === "suvs" },
  { id: "vans", key: "chip.van", match: (o) => o.group === "vans" },
  { id: "special", key: "chip.special", match: (o) => o.special },
];

const PHONE_HREF = "tel:18007775500";
const total = (o: OfferView) => o.estimate?.total ?? Number.POSITIVE_INFINITY;

export function ResultsView(p: ResultsProps) {
  const t = createT(p.messages);
  const money = (c: number, whole = false) => formatMoney(c, p.currency, p.lang, whole);
  const [disp, setDisp] = useState<"total" | "day">("total");
  const [sort, setSort] = useState<Sort>("priceAsc");
  const [chip, setChip] = useState<Chip>("all");
  const [groups, setGroups] = useState<Record<string, boolean>>({});
  const [seats7, setSeats7] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [details, setDetails] = useState<Record<string, boolean>>({});
  const [compare, setCompare] = useState<string[]>([]);
  const [comparing, setComparing] = useState(false);
  const compareBtn = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, comparing);

  const anyGroup = Object.values(groups).some(Boolean);
  const filtered = chip !== "all" || anyGroup || seats7;
  const list = useMemo(() => {
    const chipMatch = CHIPS.find((c) => c.id === chip)!.match;
    const out = p.offers.filter((o) => chipMatch(o) && (!anyGroup || groups[o.group]) && (!seats7 || (o.passengers ?? 0) >= 7));
    return out.sort((a, b) => {
      if (sort === "priceDesc") return total(b) - total(a);
      if (sort === "size") return b.sizeRank - a.sizeRank || total(a) - total(b);
      if (sort === "mpg") return (b.mpg?.highway ?? 0) - (a.mpg?.highway ?? 0);
      return total(a) - total(b);
    });
  }, [p.offers, chip, groups, anyGroup, seats7, sort]);

  // "From" prices are shown in whole units, rounded up so they never undercut the real total.
  const minFor = (pred: (o: OfferView) => boolean) => {
    const totals = p.offers.filter(pred).map(total).filter(Number.isFinite);
    return totals.length ? Math.ceil(Math.min(...totals) / 100) * 100 : undefined;
  };
  const clearFilters = () => {
    setGroups({});
    setSeats7(false);
    setChip("all");
  };

  const insuranceKey = p.region === "FL" ? "ins.FL" : p.region === "MX" ? "ins.MX" : p.region === "CR" ? "ins.CR" : "ins.none";
  const ruleText = (r: DriverRules["notes"][number]) => {
    if (r === "florida-local") {
      return [
        t("req.creditOnly"),
        p.rules.deposit ? t("req.deposit", { v: money(p.rules.deposit, true) }) : null,
        p.rules.milesPerDay ? t("req.miles", { n: p.rules.milesPerDay }) : null,
      ]
        .filter(Boolean)
        .join(" · ");
    }
    if (r === "no-debit") return t("req.noDebit");
    if (r === "young-fee") return t("req.youngFee");
    if (r === "min-age") return t("req.minAge", { n: p.rules.locationMinAge ?? 21 });
    return t("req.intl");
  };

  const groupOption = (g: "cars" | "suvs" | "vans", key: string) => {
    const n = p.offers.filter((o) => o.group === g).length;
    if (!n) return null;
    const from = minFor((o) => o.group === g);
    return (
      <label className="fopt" key={g}>
        <input type="checkbox" checked={!!groups[g]} onChange={(e) => setGroups((s) => ({ ...s, [g]: e.target.checked }))} /> {t(key)}
        <span className="c">
          {n}
          {from !== undefined ? ` · ${money(from, true)}` : ""}
        </span>
      </label>
    );
  };

  const compared = compare.map((id) => p.offers.find((o) => o.offerId === id)).filter((o): o is OfferView => !!o);
  const openOffer = p.offers.find((o) => o.offerId === open);
  const closeCompare = () => {
    setComparing(false);
    compareBtn.current?.focus();
  };
  const name = (o: OfferView) => (o.special ? t("card.ourChoice") : (o.model ?? classInfo(o.classCode).label[p.lang]));
  const bookLink = (o: OfferView) =>
    p.bookHref ? `${p.bookHref}&rate=${encodeURIComponent(o.rateId)}&cls=${encodeURIComponent(o.classCode)}` : undefined;

  return (
    <div className="res-layout">
      <aside className={`rail${filtersOpen ? " open" : ""}`} id="rail" aria-label={t("res.filters")}>
        <h4>{t("f.type")}</h4>
        {groupOption("cars", "f.cars")}
        {groupOption("suvs", "f.suvs")}
        {groupOption("vans", "f.vans")}
        <h4>{t("f.seats")}</h4>
        <label className="fopt">
          <input type="checkbox" checked={seats7} onChange={(e) => setSeats7(e.target.checked)} /> {t("f.seats7")}
          <span className="c">{p.offers.filter((o) => (o.passengers ?? 0) >= 7).length}</span>
        </label>
        <div style={{ marginTop: 12 }}>
          <button type="button" className="btn-link" onClick={clearFilters}>
            {t("f.clear")}
          </button>
        </div>
      </aside>

      <div>
        <div className="toolbar">
          <h1 className="res-title" aria-live="polite">
            {filtered ? t("res.showing", { n: list.length, t: p.offers.length }) : t("res.count", { n: list.length, loc: p.locationCode })}
          </h1>
          <button type="button" className="chip filt-btn" aria-controls="rail" aria-expanded={filtersOpen} onClick={() => setFiltersOpen((o) => !o)}>
            {t("res.filters")}
          </button>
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

        {p.rules.notes.length ? (
          <div className="banner">
            <Icon.info style={{ width: 18, height: 18, flex: "none" }} />
            <span>
              <b>{t("req.title")}:</b> {p.rules.notes.map(ruleText).join(" · ")}
            </span>
          </div>
        ) : null}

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
                  <div className="cls">
                    {info.label[p.lang]} · {o.classCode}
                  </div>
                  <h2 className="vname">
                    {name(o)}
                    {o.special ? null : <small>{t("card.orSimilar")}</small>}
                  </h2>
                  {o.special ? <p className="muted" style={{ fontSize: 13.5 }}>{t("card.ourChoiceD")}</p> : null}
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
                    {o.minAge && !tooYoung ? (
                      <span>
                        <Icon.user />
                        {t("card.minAge", { n: o.minAge })}
                      </span>
                    ) : null}
                  </div>
                  <div className="labels">
                    <span className="badge ok">
                      <Icon.check />
                      {t("card.freeCancel")}
                    </span>
                    <span className="badge">
                      {p.pickupType === "shuttle" ? <Icon.bus /> : <Icon.pin />}
                      {p.pickupType === "shuttle" ? t("card.shuttle") : t("card.terminal")}
                    </span>
                    {p.rules.deposit ? (
                      <span className="badge">
                        <Icon.card />
                        {t("card.deposit", { v: money(p.rules.deposit, true) })}
                      </span>
                    ) : null}
                    {tooYoung ? <span className="badge warn">{t("card.ageBlocked", { n: o.minAge! })}</span> : null}
                    {!p.rules.creditCardOnly && !o.debitAllowed ? <span className="badge warn">{t("card.debitNo")}</span> : null}
                  </div>
                  <p className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>
                    <Icon.shield style={{ width: 14, height: 14, verticalAlign: -2, color: "var(--teal-text)" }} /> {t(insuranceKey)}
                  </p>
                  {showDetails && e ? <EstimateBreakdown estimate={e} lang={p.lang} t={t} /> : null}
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
                    <button
                      type="button"
                      className={`btn ${isOpen ? "btn-ghost" : "btn-primary"} btn-sm`}
                      aria-expanded={isOpen}
                      onClick={() => setOpen(isOpen ? null : o.offerId)}
                    >
                      {isOpen ? t("card.close") : t("card.choose")}
                      <span className="sr"> {name(o)}</span>
                    </button>
                    <label className="cmp">
                      <input
                        type="checkbox"
                        checked={compare.includes(o.offerId)}
                        disabled={!compare.includes(o.offerId) && compare.length >= 3}
                        onChange={(ev) => setCompare((c) => (ev.target.checked ? [...c, o.offerId] : c.filter((x) => x !== o.offerId)))}
                      />{" "}
                      {t("card.compare")}
                    </label>
                  </div>
                </div>
              </div>
              {isOpen ? (
                <div className="expand">
                  <div>
                    <h3 className="exp-h">{t("rate.title")}</h3>
                    <div className="rate" style={{ cursor: "default", borderColor: "var(--teal)" }}>
                      <span className="ic" style={{ flex: "none" }}>
                        <Icon.card />
                      </span>
                      <span>
                        <span className="t">{t("rate.later")}</span>
                        <span className="d">{t("rate.laterD")}</span>
                        <span className="d">{t("rate.laterD2")}</span>
                      </span>
                      {e ? <span className="p tnum">{money(e.total)}</span> : null}
                    </div>
                    {e ? <EstimateBreakdown estimate={e} lang={p.lang} t={t} showPaidNote={false} /> : null}
                  </div>
                  <div>
                    <h3 className="exp-h">{t("rate.whats")}</h3>
                    <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 8, fontSize: 14 }}>
                      {[p.rules.milesPerDay ? t("rate.incLocal", { n: p.rules.milesPerDay }) : miles, t("rate.inc3")].map((x) => (
                        <li key={x}>
                          <Icon.check style={{ width: 16, height: 16, color: "var(--ok)", verticalAlign: -3 }} /> {x}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="exp-foot">
                    {bookLink(o) ? (
                      <>
                        <span className="lock">
                          <Icon.card /> {t("rate.later")}
                        </span>
                        <a className="btn btn-primary" href={bookLink(o)}>
                          {t("rate.continue")}
                          {e ? (
                            <>
                              {" · "}
                              <span className="tnum">{money(e.total)}</span>
                            </>
                          ) : null}
                        </a>
                      </>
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

      {compare.length ? (
        <div className="ctray">
          <span>
            {t("cmp.max")} · {compare.length}/3
          </span>
          <button type="button" className="btn-link" style={{ color: "#fff" }} onClick={() => setCompare([])}>
            {t("cmp.clear")}
          </button>
          <button ref={compareBtn} type="button" className="btn btn-primary btn-sm" disabled={compare.length < 2} onClick={() => setComparing(true)}>
            {t("cmp.btn", { n: compare.length })}
          </button>
        </div>
      ) : null}

      {comparing ? (
        <div className="modal" onKeyDown={(e) => e.key === "Escape" && closeCompare()}>
          <div className="scrim" onClick={closeCompare} />
          <div ref={dialogRef} className="card" role="dialog" aria-modal="true" aria-labelledby="cmp-title" style={{ position: "relative", zIndex: 1 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <h2 id="cmp-title" style={{ fontSize: 22 }}>
                {t("cmp.title")}
              </h2>
              <button
                type="button"
                className="icon-btn"
                style={{ color: "var(--ink)", borderColor: "var(--line)" }}
                aria-label={t("misc.close")}
                autoFocus
                onClick={closeCompare}
              >
                <Icon.close />
              </button>
            </div>
            <div style={{ overflowX: "auto" }}>
              <table className="ctable">
                <tbody>
                  <tr>
                    <th scope="row" />
                    {compared.map((o) => (
                      <td key={o.offerId}>
                        <b>{name(o)}</b>
                        <br />
                        <span className="muted">{classInfo(o.classCode).label[p.lang]}</span>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row">{t("res.total")}</th>
                    {compared.map((o) => (
                      <td key={o.offerId}>
                        <b className="tnum" style={{ color: "var(--teal-text)" }}>
                          {o.estimate ? money(o.estimate.total) : "—"}
                        </b>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row">{t("f.seats")}</th>
                    {compared.map((o) => (
                      <td key={o.offerId}>{o.passengers ?? "—"}</td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row">MPG</th>
                    {compared.map((o) => (
                      <td key={o.offerId}>{o.mpg?.highway ?? "—"}</td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row">{t("loc.deposit")}</th>
                    {compared.map((o) => (
                      <td key={o.offerId}>{p.rules.deposit ? money(p.rules.deposit, true) : "—"}</td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
