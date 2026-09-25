"use client";

import { useMemo, useState } from "react";
import { classInfo } from "@/lib/fleet/acriss";
import { formatMoney, translator, type Locale } from "@/lib/i18n";
import type { DriverRules, OfferView } from "@/lib/search/results";
import { EstimateBreakdown } from "./EstimateBreakdown";
import { CarFrame, Icon } from "./icons";

type Region = "FL" | "MX" | "CR" | "other";
type Sort = "priceAsc" | "priceDesc" | "size" | "mpg";
type Chip = "all" | "economy" | "compact" | "suvs" | "vans" | "special";

export interface ResultsProps {
  lang: Locale;
  offers: OfferView[];
  currency: string;
  region: Region;
  pickupType: "shuttle" | "terminal";
  rules: DriverRules;
  locationCode: string;
}

const CHIPS: { id: Chip; key: string; match: (o: OfferView) => boolean }[] = [
  { id: "all", key: "chip.all", match: () => true },
  { id: "economy", key: "chip.economy", match: (o) => "MNEH".includes(o.classCode[0]) && o.group === "cars" },
  { id: "compact", key: "chip.compact", match: (o) => "CDIJSR".includes(o.classCode[0]) && o.group === "cars" },
  { id: "suvs", key: "chip.suv", match: (o) => o.group === "suvs" },
  { id: "vans", key: "chip.van", match: (o) => o.group === "vans" },
  { id: "special", key: "chip.special", match: (o) => o.special },
];

const total = (o: OfferView) => o.estimate?.total ?? Number.POSITIVE_INFINITY;

export function ResultsView(p: ResultsProps) {
  const t = translator(p.lang);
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

  const anyGroup = Object.values(groups).some(Boolean);
  const list = useMemo(() => {
    const chipMatch = CHIPS.find((c) => c.id === chip)!.match;
    const out = p.offers.filter(
      (o) => chipMatch(o) && (!anyGroup || groups[o.group]) && (!seats7 || (o.passengers ?? 0) >= 7),
    );
    return out.sort((a, b) => {
      if (sort === "priceDesc") return total(b) - total(a);
      if (sort === "size") return b.sizeRank - a.sizeRank || total(a) - total(b);
      if (sort === "mpg") return (b.mpg?.highway ?? 0) - (a.mpg?.highway ?? 0);
      return total(a) - total(b);
    });
  }, [p.offers, chip, groups, anyGroup, seats7, sort]);

  const minFor = (pred: (o: OfferView) => boolean) => {
    const totals = p.offers.filter(pred).map(total).filter(Number.isFinite);
    return totals.length ? Math.min(...totals) : undefined;
  };

  const insuranceKey = p.region === "FL" ? "ins.FL" : p.region === "MX" ? "ins.MX" : p.region === "CR" ? "ins.CR" : "ins.none";
  const ruleText = (r: DriverRules["notes"][number]) =>
    r === "florida-local"
      ? [t("req.creditOnly"), p.rules.deposit ? t("req.deposit", { v: money(p.rules.deposit, true) }) : null, p.rules.milesPerDay ? t("req.miles") : null]
          .filter(Boolean)
          .join(" · ")
      : t("req.intl");

  const groupOption = (g: "cars" | "suvs" | "vans", key: string) => {
    const n = p.offers.filter((o) => o.group === g).length;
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

  const comparing3 = compare.map((id) => p.offers.find((o) => o.rateId === id)!).filter(Boolean);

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
          <button
            type="button"
            className="btn-link"
            onClick={() => {
              setGroups({});
              setSeats7(false);
              setChip("all");
            }}
          >
            {t("f.clear")}
          </button>
        </div>
      </aside>

      <div>
        <div className="toolbar">
          <h2 aria-live="polite">{t("res.count", { n: list.length, loc: p.locationCode })}</h2>
          <button
            type="button"
            className="chip filt-btn"
            aria-controls="rail"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((o) => !o)}
          >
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

        {list.length === 0 ? <p className="muted" style={{ padding: "30px 0" }}>{t("res.none")}</p> : null}

        {list.map((o) => {
          const info = classInfo(o.classCode);
          const e = o.estimate;
          const isOpen = open === o.rateId;
          const showDetails = !!details[o.rateId];
          const perDay = e && e.rentalDays > 0 ? Math.round(e.total / e.rentalDays) : undefined;
          const name = o.special ? t("card.ourChoice") : (o.model ?? info.label[p.lang]);
          return (
            <article className={`vcard${isOpen ? " open" : ""}`} key={o.rateId}>
              <div className="vrow">
                <CarFrame group={o.group} caption={t("photo")} />
                <div className="vinfo">
                  <div className="cls">
                    {info.label[p.lang]} · {o.classCode}
                  </div>
                  <h3>
                    {name}
                    {o.special ? null : <small>{t("card.orSimilar")}</small>}
                  </h3>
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
                    {o.minAge ? (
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
                    {p.rules.creditCardOnly ? (
                      <span className="badge warn">{p.rules.notes.includes("florida-local") ? t("req.creditOnly") : t("req.intl")}</span>
                    ) : !o.debitAllowed ? (
                      <span className="badge warn">{t("card.debitNo")}</span>
                    ) : null}
                  </div>
                  <p className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>
                    <Icon.shield style={{ width: 14, height: 14, verticalAlign: -2, color: "var(--teal-text)" }} /> {t(insuranceKey)}
                  </p>
                  {showDetails && !isOpen && e ? <EstimateBreakdown estimate={e} lang={p.lang} /> : null}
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
                    ) : null}
                    <div className="incl">{t("card.incl")}</div>
                  </div>
                  <div className="actions">
                    {e ? (
                      <button type="button" className="btn-link" aria-expanded={showDetails} onClick={() => setDetails((d) => ({ ...d, [o.rateId]: !d[o.rateId] }))}>
                        {showDetails ? t("card.hideBreak") : t("card.breakdown")}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className={`btn ${isOpen ? "btn-ghost" : "btn-primary"} btn-sm`}
                      aria-expanded={isOpen}
                      onClick={() => setOpen(isOpen ? null : o.rateId)}
                    >
                      {isOpen ? t("card.close") : t("card.choose")}
                      <span className="sr"> {name}</span>
                    </button>
                    <label className="cmp">
                      <input
                        type="checkbox"
                        checked={compare.includes(o.rateId)}
                        disabled={!compare.includes(o.rateId) && compare.length >= 3}
                        onChange={(ev) =>
                          setCompare((c) => (ev.target.checked ? [...c, o.rateId] : c.filter((x) => x !== o.rateId)))
                        }
                      />{" "}
                      {t("card.compare")}
                    </label>
                  </div>
                </div>
              </div>
              {isOpen ? (
                <div className="expand">
                  <div>
                    <h4>{t("rate.title")}</h4>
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
                    {e ? <EstimateBreakdown estimate={e} lang={p.lang} /> : null}
                  </div>
                  <div>
                    <h4>{t("rate.whats")}</h4>
                    <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 8, fontSize: 14 }}>
                      {[p.rules.milesPerDay ? t("rate.incLocal") : t("rate.inc1"), t("rate.inc2"), t("rate.inc3")].map((x) => (
                        <li key={x}>
                          <Icon.check style={{ width: 16, height: 16, color: "var(--ok)", verticalAlign: -3 }} /> {x}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="exp-foot">
                    <span className="muted" style={{ fontSize: 13 }}>
                      {t("res.bookingSoon")}
                    </span>
                    <a className="btn btn-primary" href="tel:18007775500">
                      <Icon.phone style={{ width: 18, height: 18 }} /> {t("res.reserve")}
                    </a>
                  </div>
                </div>
              ) : null}
            </article>
          );
        })}
      </div>

      {compare.length ? (
        <div className="ctray">
          <span>
            {t("cmp.max")} · {compare.length}/3
          </span>
          <button type="button" className="btn-link" style={{ color: "#fff" }} onClick={() => setCompare([])}>
            {t("cmp.clear")}
          </button>
          <button type="button" className="btn btn-primary btn-sm" disabled={compare.length < 2} onClick={() => setComparing(true)}>
            {t("cmp.btn", { n: compare.length })}
          </button>
        </div>
      ) : null}

      {comparing ? (
        <div className="modal" onKeyDown={(e) => e.key === "Escape" && setComparing(false)}>
          <div className="scrim" onClick={() => setComparing(false)} />
          <div className="card" role="dialog" aria-modal="true" aria-labelledby="cmp-title" style={{ position: "relative", zIndex: 1 }}>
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
                onClick={() => setComparing(false)}
              >
                <Icon.close />
              </button>
            </div>
            <div style={{ overflowX: "auto" }}>
              <table className="ctable">
                <tbody>
                  <tr>
                    <th />
                    {comparing3.map((o) => (
                      <td key={o.rateId}>
                        <b>{o.special ? t("card.ourChoice") : (o.model ?? o.classCode)}</b>
                        <br />
                        <span className="muted">{classInfo(o.classCode).label[p.lang]}</span>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th>{t("res.total")}</th>
                    {comparing3.map((o) => (
                      <td key={o.rateId}>
                        <b className="tnum" style={{ color: "var(--teal-text)" }}>
                          {o.estimate ? money(o.estimate.total) : "—"}
                        </b>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th>{t("f.seats")}</th>
                    {comparing3.map((o) => (
                      <td key={o.rateId}>{o.passengers ?? "—"}</td>
                    ))}
                  </tr>
                  <tr>
                    <th>MPG</th>
                    {comparing3.map((o) => (
                      <td key={o.rateId}>{o.mpg?.highway ?? "—"}</td>
                    ))}
                  </tr>
                  <tr>
                    <th>{t("loc.deposit")}</th>
                    {comparing3.map((o) => (
                      <td key={o.rateId}>{p.rules.deposit ? money(p.rules.deposit, true) : "—"}</td>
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
