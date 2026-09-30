"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import { isFlorida, nowIn } from "@/lib/geo";
import { hoursUnknown, intervalsOn, nearestSlot, timeSlots } from "@/lib/hours";
import { createT, formatDate, formatTime, intlLocale, type Locale, type Messages } from "@/lib/i18n/format";
import { fullLabel } from "@/lib/locations/identity";
import { searchToParams, type SearchDefaults } from "@/lib/search/params";
import type { WidgetLocation } from "@/lib/search/widget";
import { pickupKind } from "@/lib/locations/pickup";
import { Icon } from "./icons";

interface Props {
  lang: Locale;
  /** Texts for this component (WIDGET_MESSAGES), sliced on the server. */
  messages: Messages;
  locations: WidgetLocation[];
  defaults: SearchDefaults;
  /** Server's date (Orlando) for the first render; the calendar uses each location's own "today". */
  today: string;
}

const RESIDENCE = ["US", "MX", "CA", "GB", "BR", "OTHER"] as const;

function monthGrid(year: number, month: number) {
  const first = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cells: (string | null)[] = Array(first).fill(null);
  for (let d = 1; d <= days; d++) cells.push(`${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
  return cells;
}

const toMinutes = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));

type Clock = { date: string; minutes: number };

/** Opening-hours slots on a date; on the location's "today", only times far enough ahead. */
function slotsFor(l: WidgetLocation | undefined, date: string, dropoff: boolean, clock?: Clock): string[] {
  if (!l) return [];
  const all = timeSlots(intervalsOn({ hours: l.hours, allDay: dropoff ? l.dropoff24h : l.pickup24h }, date));
  if (!clock || date !== clock.date) return all;
  const earliest = clock.minutes + (dropoff ? 0 : l.leadMinutes);
  return all.filter((s) => toMinutes(s) >= earliest);
}

export function SearchWidget({ lang, messages, locations, defaults, today }: Props) {
  const t = createT(messages);
  const router = useRouter();
  const uid = useId();
  const [pending, startTransition] = useTransition();
  const byId = useMemo(() => new Map(locations.map((l) => [l.id, l])), [locations]);

  const [locId, setLocId] = useState(defaults.location);
  const [returnElse, setReturnElse] = useState(!!defaults.returnLocation && defaults.returnLocation !== defaults.location);
  const [retId, setRetId] = useState(defaults.returnLocation ?? defaults.location);
  const [pickup, setPickup] = useState({ date: defaults.pickupDate, time: defaults.pickupTime });
  const [dropoff, setDropoff] = useState({ date: defaults.dropoffDate, time: defaults.dropoffTime });
  const [age, setAge] = useState(defaults.age);
  const [residence, setResidence] = useState(defaults.residence);
  const [floridaLocal, setFloridaLocal] = useState(defaults.floridaLocal === "1");
  const [code, setCode] = useState(defaults.discountCode ?? "");
  const [showCode, setShowCode] = useState(!!defaults.discountCode);
  const [error, setError] = useState<{ field: "location" | "dates"; text: string } | null>(null);

  const loc = byId.get(locId);
  const ret = returnElse ? byId.get(retId) : loc;
  // "MIA · Advantage Miami"; a city office has no code: "Advantage East End".
  const label = (l?: WidgetLocation) => (l ? fullLabel(l) : "");
  // How the car is picked up, as the location cards say it (LocationCard pickupLine).
  const pickupOf = (l: WidgetLocation) => {
    const kind = pickupKind(l);
    const text = t(kind === "terminal" ? "loc.metaTerminal" : kind === "city" ? "loc.metaCity" : "loc.metaShuttle");
    return { icon: kind === "shuttle" ? <Icon.bus /> : <Icon.pin />, text };
  };

  // The times actually used: the customer's choice moved to the nearest open time (a location
  // change can make the previous time invalid). Derived, not stored, so it can't drift.
  const pickupSlots = slotsFor(loc, pickup.date, false);
  const dropoffSlots = slotsFor(ret, dropoff.date, true);
  const pickupTime = nearestSlot(pickupSlots, pickup.time) ?? pickup.time;
  const dropoffTime = nearestSlot(dropoffSlots, dropoff.time) ?? dropoff.time;
  const closedDay = (!!loc && pickupSlots.length === 0) || (!!ret && dropoffSlots.length === 0);

  // ---- location combobox ------------------------------------------------------------
  const [query, setQuery] = useState(label(loc));
  const [taOpen, setTaOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = `${uid}-list`;
  const errId = `${uid}-err`;
  const matches = useMemo(() => {
    // Showing a chosen location's label: list them all (labels without a code have no " · ").
    const q = locations.some((l) => label(l) === query) ? "" : query.trim().toLowerCase();
    const found = locations.filter(
      (l) =>
        !q ||
        (l.code ?? "").toLowerCase().startsWith(q) ||
        l.name.toLowerCase().includes(q) ||
        (l.city ?? "").toLowerCase().includes(q) ||
        (l.countryName ?? "").toLowerCase().includes(q),
    );
    // In the order they're drawn (each country's group together, groups in first-seen order), so
    // the arrow keys step down the list the customer sees.
    const firstSeen = new Map<string, number>();
    found.forEach((l, i) => firstSeen.set(groupOf(l), firstSeen.get(groupOf(l)) ?? i));
    return found.map((l, i) => ({ l, i })).sort((a, b) => firstSeen.get(groupOf(a.l))! - firstSeen.get(groupOf(b.l))! || a.i - b.i).map((x) => x.l);
  }, [locations, query]);
  const groups = useMemo(() => {
    const g = new Map<string, { l: WidgetLocation; i: number }[]>();
    matches.forEach((l, i) => g.set(groupOf(l), [...(g.get(groupOf(l)) ?? []), { l, i }]));
    return [...g.entries()];
  }, [matches]);
  const preview = matches[Math.min(active, matches.length - 1)];

  /** Open the list on the chosen location (highlighted, scrolled into view), not on the first row. */
  function openList() {
    const i = matches.findIndex((l) => l.id === locId);
    setActive(i === -1 ? 0 : i);
    setTaOpen(true);
  }

  // Keep the highlighted row in view, moving only the list: scrollIntoView would also move the
  // page (and, on a phone with the keyboard up, jump it).
  const listRef = useRef<HTMLDivElement>(null);
  const activeId = taOpen ? preview?.id : undefined;
  useEffect(() => {
    const list = listRef.current;
    const row = activeId ? document.getElementById(`${uid}-o-${activeId}`) : null;
    if (!list || !row) return;
    // The list scrolls on a wide screen; on a phone the whole sheet does.
    const box = list.scrollHeight > list.clientHeight ? list : (list.parentElement ?? list);
    const r = row.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    if (r.top < b.top) box.scrollTop -= b.top - r.top;
    else if (r.bottom > b.bottom) box.scrollTop += r.bottom - b.bottom;
  }, [activeId, uid]);

  function chooseLocation(l: WidgetLocation) {
    setLocId(l.id);
    if (!returnElse) setRetId(l.id);
    setQuery(label(l));
    setTaOpen(false);
    setError(null);
  }

  // ---- date range popover -----------------------------------------------------------
  const [dpOpen, setDpOpen] = useState(false);
  const [offset, setOffset] = useState(0);
  const [clock, setClock] = useState<Clock | null>(null);
  const [draft, setDraft] = useState<{ start: string; end: string | null }>({ start: pickup.date, end: dropoff.date });
  const [draftTimes, setDraftTimes] = useState({ pickup: pickup.time, dropoff: dropoff.time });
  const dpRef = useRef<HTMLDivElement>(null);
  const dateBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!dpOpen) return;
    // The picker now opens below the hero: bring its times and Apply button on screen.
    dpRef.current?.scrollIntoView({ block: "nearest" });
    const onDown = (e: MouseEvent) => {
      if (dpRef.current && !dpRef.current.contains(e.target as Node) && !dateBtnRef.current?.contains(e.target as Node)) setDpOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDpOpen(false);
        dateBtnRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [dpOpen]);

  function openDates() {
    // "Today" and "now" at the pickup location, read when the calendar opens (client only).
    setClock(loc ? nowIn(loc.timeZone) : { date: today, minutes: 0 });
    setDraft({ start: pickup.date, end: dropoff.date });
    setDraftTimes({ pickup: pickupTime, dropoff: dropoffTime });
    setOffset(0);
    setDpOpen(true);
  }

  function pickDay(d: string) {
    if (!draft.start || draft.end || d < draft.start) setDraft({ start: d, end: null });
    else if (d === draft.start) setDraft({ start: d, end: null });
    else setDraft({ start: draft.start, end: d });
  }

  const minDate = clock?.date ?? today;
  const draftPickupSlots = slotsFor(loc, draft.start, false, clock ?? undefined);
  const draftReturnSlots = draft.end ? slotsFor(ret, draft.end, true) : [];

  function applyDates() {
    if (!draft.end) return;
    setPickup({ date: draft.start, time: nearestSlot(draftPickupSlots, draftTimes.pickup) ?? draftTimes.pickup });
    setDropoff({ date: draft.end, time: nearestSlot(draftReturnSlots, draftTimes.dropoff) ?? draftTimes.dropoff });
    setError(null);
    setDpOpen(false);
    dateBtnRef.current?.focus();
  }

  const [by, bm] = pickup.date.split("-").map(Number);
  const months = [0, 1].map((k) => {
    const d = new Date(Date.UTC(by, bm - 1 + offset + k, 1));
    return { y: d.getUTCFullYear(), m: d.getUTCMonth() };
  });
  const [minY, minM] = minDate.split("-").map(Number);
  const canGoBack = months[0].y * 12 + months[0].m > minY * 12 + (minM - 1);
  const fmt = (o: Intl.DateTimeFormatOptions, d: Date) => new Intl.DateTimeFormat(intlLocale(lang), { ...o, timeZone: "UTC" }).format(d);
  const dow = [...Array(7)].map((_, i) => fmt({ weekday: "narrow" }, new Date(Date.UTC(2026, 1, i + 1))));

  // ---- submit -------------------------------------------------------------------------
  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!loc) {
      setError({ field: "location", text: t("w.required") });
      return;
    }
    if (closedDay) {
      setError({ field: "dates", text: t("w.closedDay") });
      return;
    }
    const params = searchToParams({
      location: loc.id,
      returnLocation: returnElse && ret && ret.id !== loc.id ? ret.id : undefined,
      pickupDate: pickup.date,
      pickupTime,
      dropoffDate: dropoff.date,
      dropoffTime,
      age,
      residence,
      floridaLocal: isFlorida(loc) && floridaLocal ? "1" : "0",
      discountCode: code.trim() || undefined,
    });
    startTransition(() => router.push(`/${lang}/results?${params}`));
  }

  const florida = isFlorida(loc);
  const hint = error?.text ?? (closedDay ? t("w.closedDay") : age === "21-24" ? t("w.young") : "");

  return (
    <form className="wform" onSubmit={submit} noValidate aria-busy={pending}>
      <div className="wgrid">
        <div className="fld">
          <label htmlFor={`${uid}-loc`}>{t("w.pickup")}</label>
          <input
            id={`${uid}-loc`}
            role="combobox"
            aria-expanded={taOpen}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={taOpen && preview ? `${uid}-o-${preview.id}` : undefined}
            aria-invalid={error?.field === "location" || undefined}
            aria-describedby={error?.field === "location" ? errId : undefined}
            autoComplete="off"
            placeholder={t("w.searchPh")}
            value={query}
            onFocus={(e) => {
              e.target.select();
              openList();
            }}
            // After a choice the field keeps focus, so a second click must reopen the list too
            // (Advantage, 2026-09-30: "you need to try several times").
            onClick={(e) => {
              if (!taOpen) {
                e.currentTarget.select();
                openList();
              }
            }}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
              setTaOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setTaOpen(true);
                setActive((a) => Math.min(a + 1, matches.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((a) => Math.max(a - 1, 0));
              } else if (e.key === "Enter" && taOpen) {
                e.preventDefault();
                if (preview) chooseLocation(preview);
              } else if (e.key === "Escape") {
                setTaOpen(false);
              }
            }}
            onBlur={() =>
              setTimeout(() => {
                setTaOpen(false);
                setQuery(label(byId.get(locId)));
              }, 150)
            }
          />
          {taOpen ? (
            <div className="ta-pop">
              <div className="ta-list" role="listbox" id={listId} ref={listRef}>
                {matches.length === 0 ? <p className="muted" style={{ padding: 14 }}>{t("w.nores")}</p> : null}
                {groups.map(([country, items]) => (
                  <div key={country} role="group" aria-label={country}>
                    <div className="ta-group">{country}</div>
                    {items.map(({ l, i }) => (
                      <div
                        key={l.id}
                        id={`${uid}-o-${l.id}`}
                        role="option"
                        aria-selected={preview?.id === l.id}
                        className="ta-item"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          chooseLocation(l);
                        }}
                        onMouseEnter={() => setActive(i)}
                      >
                        {l.code ? (
                          <span className="code">{l.code}</span>
                        ) : (
                          <span className="code none" aria-hidden="true">
                            <Icon.pin />
                          </span>
                        )}
                        <span>
                          <span className="nm">{l.name}</span>
                          {/* Phones only: the preview panel with pickup and hours is hidden there. */}
                          <span className="sub">{pickupOf(l).text}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
              {preview ? (
                <div className="ta-prev">
                  <h4>
                    {fullLabel(preview)}
                  </h4>
                  <div className="muted">{preview.countryName}</div>
                  <div className="loc-meta">
                    <span>
                      {pickupOf(preview).icon}
                      {pickupOf(preview).text}
                    </span>
                    <HoursLabel lang={lang} t={t} loc={preview} date={pickup.date} />
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="fld">
          <span className="lbl" id={`${uid}-dl`}>
            {t("w.dates")}
          </span>
          <button
            ref={dateBtnRef}
            type="button"
            className="val"
            aria-labelledby={`${uid}-dl ${uid}-dv`}
            aria-haspopup="dialog"
            aria-expanded={dpOpen}
            aria-describedby={closedDay ? errId : undefined}
            onClick={() => (dpOpen ? setDpOpen(false) : openDates())}
          >
            <span id={`${uid}-dv`} suppressHydrationWarning>
              {formatDate(pickup.date, lang)}, {formatTime(pickupTime, lang)} – {formatDate(dropoff.date, lang)},{" "}
              {formatTime(dropoffTime, lang)}
            </span>
          </button>
          {dpOpen ? (
            <div className="dp-pop" ref={dpRef} role="dialog" aria-label={t("w.dates")}>
              <div className="dp-head">
                <button
                  type="button"
                  className="icon-btn"
                  style={{ color: "var(--ink)", borderColor: "var(--line)" }}
                  aria-label={t("w.prevMonth")}
                  disabled={!canGoBack}
                  onClick={() => setOffset((o) => o - 1)}
                >
                  ‹
                </button>
                <span className="muted" style={{ fontSize: 13 }} aria-live="polite">
                  {draft.end ? " " : t("w.selectEnd")}
                </span>
                <button
                  type="button"
                  className="icon-btn"
                  style={{ color: "var(--ink)", borderColor: "var(--line)" }}
                  aria-label={t("w.nextMonth")}
                  onClick={() => setOffset((o) => o + 1)}
                >
                  ›
                </button>
              </div>
              <div className="dp-months">
                {months.map(({ y, m }) => (
                  <div className="dp-m" key={`${y}-${m}`}>
                    <h5>{fmt({ month: "long", year: "numeric" }, new Date(Date.UTC(y, m, 1)))}</h5>
                    <div className="dp-g">
                      {dow.map((d, i) => (
                        <span className="dow" key={i} aria-hidden="true">
                          {d}
                        </span>
                      ))}
                      {monthGrid(y, m).map((d, i) =>
                        d ? (
                          <button
                            key={d}
                            type="button"
                            disabled={d < minDate}
                            className={d === draft.start || d === draft.end ? "sel" : draft.end && d > draft.start && d < draft.end ? "inr" : ""}
                            aria-pressed={d === draft.start || d === draft.end}
                            aria-label={fmt({ weekday: "long", month: "long", day: "numeric" }, new Date(`${d}T00:00:00Z`))}
                            onClick={() => pickDay(d)}
                          >
                            {Number(d.slice(8))}
                          </button>
                        ) : (
                          <span key={`e${i}`} />
                        ),
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <div className="dp-times">
                <div>
                  <label htmlFor={`${uid}-pt`}>{t("w.pickTime")}</label>
                  <select
                    id={`${uid}-pt`}
                    value={nearestSlot(draftPickupSlots, draftTimes.pickup) ?? ""}
                    onChange={(e) => setDraftTimes((x) => ({ ...x, pickup: e.target.value }))}
                  >
                    {draftPickupSlots.length === 0 ? <option value="">{t("loc.closed")}</option> : null}
                    {draftPickupSlots.map((s) => (
                      <option key={s} value={s}>
                        {formatTime(s, lang)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor={`${uid}-rt`}>{t("w.retTime")}</label>
                  <select
                    id={`${uid}-rt`}
                    value={nearestSlot(draftReturnSlots, draftTimes.dropoff) ?? ""}
                    disabled={!draft.end}
                    onChange={(e) => setDraftTimes((x) => ({ ...x, dropoff: e.target.value }))}
                  >
                    {draftReturnSlots.length === 0 ? <option value="">{draft.end ? t("loc.closed") : "—"}</option> : null}
                    {draftReturnSlots.map((s) => (
                      <option key={s} value={s}>
                        {formatTime(s, lang)}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!draft.end || !draftPickupSlots.length || !draftReturnSlots.length}
                  onClick={applyDates}
                >
                  {t("w.apply")}
                </button>
              </div>
              {loc ? (
                <p className="dp-note">
                  <HoursLabel lang={lang} t={t} loc={loc} date={draft.start} prefix={`${loc.code ?? loc.name}: `} />
                </p>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="fld">
          <label htmlFor={`${uid}-age`}>{t("w.age")}</label>
          <select id={`${uid}-age`} value={age} onChange={(e) => setAge(e.target.value as SearchDefaults["age"])}>
            <option value="21-24">21–24</option>
            <option value="25-29">25–29</option>
            <option value="30">30+</option>
          </select>
        </div>

        <div className="fld">
          <label htmlFor={`${uid}-res`}>{t("w.residence")}</label>
          <select id={`${uid}-res`} value={residence} onChange={(e) => setResidence(e.target.value)}>
            {[...RESIDENCE, ...((RESIDENCE as readonly string[]).includes(residence) ? [] : [residence])].map((r) => (
              <option key={r} value={r}>
                {r === "OTHER" ? t("w.otherCountry") : new Intl.DisplayNames([intlLocale(lang)], { type: "region" }).of(r)}
              </option>
            ))}
          </select>
        </div>

        <div className="wbtn-cell">
          <button className="btn btn-primary wbtn" type="submit" style={{ width: "100%" }} disabled={pending} aria-busy={pending}>
            {pending ? t("res.finding") : t("w.search")}
          </button>
        </div>
      </div>

      {returnElse ? (
        <div style={{ marginTop: 8 }}>
          <div className="fld" style={{ maxWidth: 520 }}>
            <label htmlFor={`${uid}-ret`}>{t("w.return")}</label>
            <select id={`${uid}-ret`} value={retId} onChange={(e) => setRetId(e.target.value)}>
              {locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {label(l)}
                </option>
              ))}
            </select>
          </div>
        </div>
      ) : null}

      {showCode ? (
        <div style={{ marginTop: 8 }}>
          <div className="fld" style={{ maxWidth: 520 }}>
            <label htmlFor={`${uid}-code`}>{t("w.code")}</label>
            <input id={`${uid}-code`} value={code} maxLength={10} onChange={(e) => setCode(e.target.value)} autoFocus />
          </div>
        </div>
      ) : null}

      <div className="wfoot">
        <label className="check">
          <input
            type="checkbox"
            checked={returnElse}
            onChange={(e) => {
              setReturnElse(e.target.checked);
              if (!e.target.checked) setRetId(locId);
            }}
          />{" "}
          {t("w.returnElse")}
        </label>
        {florida ? (
          <label className="check">
            <input type="checkbox" checked={floridaLocal} onChange={(e) => setFloridaLocal(e.target.checked)} /> {t("w.flLocal")}
          </label>
        ) : null}
        {!showCode ? (
          <button type="button" className="btn-link" onClick={() => setShowCode(true)}>
            {t("w.codeAdd")}
          </button>
        ) : null}
        <span className="spacer" />
        <span
          id={errId}
          style={{ fontSize: 13, color: error || closedDay ? "var(--warn)" : "var(--muted)" }}
          role={error ? "alert" : undefined}
          aria-live="polite"
        >
          {hint}
        </span>
        <a className="btn-link" href={`/${lang}/manage`}>
          {t("w.manage")}
        </a>
      </div>
    </form>
  );
}

/** The country heading a location is listed under. */
function groupOf(l: WidgetLocation): string {
  return l.countryName ?? l.country ?? "";
}

function HoursLabel({
  lang,
  t,
  loc,
  date,
  prefix = "",
}: {
  lang: Locale;
  t: ReturnType<typeof createT>;
  loc: WidgetLocation;
  date: string;
  prefix?: string;
}) {
  const iv = intervalsOn({ hours: loc.hours }, date);
  const text = loc.pickup24h
    ? t("loc.24h")
    : hoursUnknown({ hours: loc.hours })
      ? t("loc.hoursUnknown")
      : iv.length
        ? iv.map((i) => `${formatTime(i.open, lang)} – ${formatTime(i.close, lang)}`).join(", ")
        : t("loc.closed");
  return (
    <span>
      <Icon.clock />
      {prefix}
      {text}
    </span>
  );
}
