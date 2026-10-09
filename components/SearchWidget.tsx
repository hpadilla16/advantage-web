"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import { nowIn } from "@/lib/geo";
import { hoursUnknown, intervalsOn, nearestSlot, timeSlots } from "@/lib/hours";
import { createT, formatDate, formatTime, intlLocale, type Locale, type Messages } from "@/lib/i18n/format";
import { COMING_SOON } from "@/lib/locations/active";
import { advantageName, fullLabel, identityOf } from "@/lib/locations/identity";
import { searchToParams, type SearchDefaults } from "@/lib/search/params";
import type { WidgetLocation } from "@/lib/search/widget";
import { pickupKind } from "@/lib/locations/pickup";
import { Flag } from "./Flag";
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

function monthGrid(year: number, month: number) {
  const first = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cells: (string | null)[] = Array(first).fill(null);
  for (let d = 1; d <= days; d++) cells.push(`${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
  return cells;
}

const toMinutes = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));

type Clock = { date: string; minutes: number };

/** Without a location yet (the home page starts with none): any time, re-snapped once one is chosen. */
const NO_LOCATION_LEAD_MINUTES = 60;

/** Opening-hours slots on a date; on the location's "today", only times far enough ahead. */
function slotsFor(l: WidgetLocation | undefined, date: string, dropoff: boolean, clock?: Clock): string[] {
  const all = timeSlots(l ? intervalsOn({ hours: l.hours, allDay: dropoff ? l.dropoff24h : l.pickup24h }, date) : [{ open: 0, close: 24 * 60 - 1 }]);
  if (!clock || date !== clock.date) return all;
  const earliest = clock.minutes + (dropoff ? 0 : (l?.leadMinutes ?? NO_LOCATION_LEAD_MINUTES));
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
  const [code, setCode] = useState(defaults.discountCode ?? "");
  const [showCode, setShowCode] = useState(!!defaults.discountCode);
  const [error, setError] = useState<{ field: "location" | "return" | "dates"; text: string } | null>(null);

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

  // ---- location list ----------------------------------------------------------------
  // Choose from a list, no typing (Advantage, 2026-09-30: typing made it "glitchy"), in two
  // collapsible groups: the United States (with Puerto Rico) and International, by country.
  const [taOpen, setTaOpen] = useState(false);
  const [openGroup, setOpenGroup] = useState<"us" | "intl" | null>("us");
  const [previewId, setPreviewId] = useState(locId);
  const errId = `${uid}-err`;
  const trigRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const usList = useMemo(() => locations.filter(inUsGroup), [locations]);
  // Shown as "Coming soon", not selectable (lib/locations/active COMING_SOON).
  const soon = useMemo(
    () =>
      COMING_SOON.filter((c) => !locations.some((l) => l.id === c.id)).map((c) => ({
        ...c,
        code: identityOf(c.id).code,
        name: advantageName(identityOf(c.id), lang),
        us: c.country === "US" || c.country === "PR",
      })),
    [locations, lang],
  );
  const soonRows = (us: boolean) =>
    soon
      .filter((c) => c.us === us)
      .map((c) => (
        // Information, not a choice: a click keeps focus where it was in the list.
        <div key={c.id} className="ta-soon" onMouseDown={(e) => e.preventDefault()}>
          <span className="code">{c.code}</span>
          <span className="nm">{c.name}</span>
          <span className="soon-tag">{t("w.soon")}</span>
        </div>
      ));
  const intlGroups = useMemo(() => {
    const g = new Map<string, WidgetLocation[]>();
    for (const l of locations) if (!inUsGroup(l)) g.set(groupOf(l), [...(g.get(groupOf(l)) ?? []), l]);
    return [...g.entries()].sort(([a], [b]) => a.localeCompare(b, intlLocale(lang)));
  }, [locations, lang]);
  const intlCount = locations.length - usList.length + soon.filter((c) => !c.us).length;
  const preview = byId.get(previewId) ?? loc;

  /** Open on the chosen location's group, with that location focused. */
  function openList() {
    setOpenGroup(loc && !inUsGroup(loc) ? "intl" : "us");
    setPreviewId(locId);
    setTaOpen(true);
  }

  function closeList(focusTrigger = true) {
    setTaOpen(false);
    if (focusTrigger) trigRef.current?.focus();
  }

  /** Bring a row into view by moving only the list (on a phone, the sheet), never the page. */
  function scrollWithin(el: HTMLElement) {
    const list = listRef.current;
    if (!list) return;
    const box = list.scrollHeight > list.clientHeight ? list : (list.parentElement ?? list);
    const r = el.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    if (r.top < b.top) box.scrollTop -= b.top - r.top;
    else if (r.bottom > b.bottom) box.scrollTop += r.bottom - b.bottom;
  }

  /** Put a group's heading at the top of the list when it opens, so its places show. */
  function scrollToTop(el: HTMLElement) {
    const list = listRef.current;
    if (!list) return;
    const box = list.scrollHeight > list.clientHeight ? list : (list.parentElement ?? list);
    // (If the panel itself ever scrolls, keep the heading below its header.)
    const head = box === list ? 0 : (popRef.current?.querySelector<HTMLElement>(".ta-head")?.offsetHeight ?? 0);
    box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top - head - 6;
  }

  /**
   * The list must end on screen: below the fold its last places could never be reached (the
   * wheel stays in the list). Fit it to the space left; on a short screen bring the panel up.
   * (Phones: the list is a bottom sheet that scrolls as a whole.)
   */
  function fitList() {
    const pop = popRef.current;
    const list = listRef.current;
    if (!pop || !list) return;
    list.style.maxHeight = "";
    if (getComputedStyle(pop).position === "fixed") return;
    // The height the list may grow to (a group can open later), fitted to the screen: either in
    // the space below it, or, on a short screen, with the panel brought up under the bar.
    const listTop = list.getBoundingClientRect().top;
    const room = window.innerHeight - listTop - 16;
    if (room >= 240) {
      list.style.maxHeight = `${Math.min(380, Math.floor(room))}px`;
      return;
    }
    const navBottom = document.querySelector(".nav")?.getBoundingClientRect().bottom ?? 0;
    const above = listTop - pop.getBoundingClientRect().top; // the panel's own top padding
    const height = Math.max(160, Math.min(380, Math.floor(window.innerHeight - navBottom - 8 - above - 16)));
    list.style.maxHeight = `${height}px`;
    const overflow = listTop + height + 16 - window.innerHeight;
    if (overflow > 0) window.scrollBy({ top: overflow });
  }

  useEffect(() => {
    if (!taOpen) return;
    fitList();
    const chosen = document.getElementById(`${uid}-o-${locId}`);
    const first = chosen ?? popRef.current?.querySelector<HTMLElement>(".ta-acc");
    first?.focus({ preventScroll: true });
    if (chosen) scrollWithin(chosen);
    const onDown = (e: MouseEvent) => {
      if (!popRef.current?.contains(e.target as Node) && !trigRef.current?.contains(e.target as Node)) setTaOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    let frame = 0;
    const onResize = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(fitList);
    };
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("resize", onResize);
      cancelAnimationFrame(frame);
    };
  }, [taOpen, uid, locId]);

  /** Arrow keys move through the group headings and locations on show; Escape closes. */
  function onListKey(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      closeList();
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    // Only what's on show: rows inside a collapsed group can't take focus.
    const rows = [...(popRef.current?.querySelectorAll<HTMLElement>(".ta-acc, .ta-item") ?? [])].filter((el) => !el.closest("[hidden]"));
    if (!rows.length) return;
    e.preventDefault();
    const i = rows.indexOf(document.activeElement as HTMLElement);
    const next =
      e.key === "Home" ? 0 : e.key === "End" ? rows.length - 1 : Math.max(0, Math.min(rows.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)));
    rows[next].focus({ preventScroll: true });
    scrollWithin(rows[next]);
  }

  function chooseLocation(l: WidgetLocation) {
    setLocId(l.id);
    // The return follows the pickup unless the customer already chose a different one.
    if (!returnElse || !retId) setRetId(l.id);
    setError(null);
    closeList();
  }

  const row = (l: WidgetLocation) => (
    <button
      key={l.id}
      type="button"
      id={`${uid}-o-${l.id}`}
      className="ta-item"
      aria-current={l.id === locId ? "true" : undefined}
      onClick={() => chooseLocation(l)}
      onMouseEnter={() => setPreviewId(l.id)}
      onFocus={() => setPreviewId(l.id)}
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
    </button>
  );

  const group = (key: "us" | "intl", title: string, count: number, body: React.ReactNode, flag?: string) => (
    <div className="ta-sec">
      <button
        type="button"
        className="ta-acc"
        aria-expanded={openGroup === key}
        aria-controls={`${uid}-g-${key}`}
        onClick={(e) => {
          const opening = openGroup !== key;
          const heading = e.currentTarget;
          setOpenGroup(opening ? key : null);
          if (opening) requestAnimationFrame(() => scrollToTop(heading));
        }}
      >
        <span className="ta-acc-t">
          <Flag country={flag} />
          <span>
            {title} <span className="n">{count}</span>
          </span>
        </span>
        <span className="chev" aria-hidden="true" />
      </button>
      <div id={`${uid}-g-${key}`} hidden={openGroup !== key}>
        {body}
      </div>
    </div>
  );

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
    // No location yet: Orlando's clock (Advantage's head office), so past times today aren't offered.
    setClock(nowIn(loc ? loc.timeZone : "America/New_York"));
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
    // Never search a round trip while the screen shows a one-way one.
    if (returnElse && !ret) {
      setError({ field: "return", text: t("w.returnRequired") });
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
      // Not asked any more (Advantage, 2026-10-07): results state the Florida-resident rules instead.
      floridaLocal: "0",
      discountCode: code.trim() || undefined,
    });
    startTransition(() => router.push(`/${lang}/results?${params}`));
  }

  const hint = error?.text ?? (closedDay ? t("w.closedDay") : age === "21-24" ? t("w.young") : "");

  return (
    <form className="wform" onSubmit={submit} noValidate aria-busy={pending}>
      <div className="wgrid">
        <div
          className="fld"
          // Focus leaving the field, list included (Tab or Shift+Tab), closes the list: it isn't modal.
          onBlur={(e) => {
            const to = e.relatedTarget as Node | null;
            if (taOpen && to && !e.currentTarget.contains(to)) setTaOpen(false);
          }}
        >
          <span className="lbl" id={`${uid}-ll`}>
            {t("w.pickup")}
          </span>
          <button
            ref={trigRef}
            type="button"
            className="val val-pick"
            aria-labelledby={`${uid}-ll ${uid}-lv`}
            aria-haspopup="dialog"
            aria-expanded={taOpen}
            aria-invalid={error?.field === "location" || undefined}
            aria-describedby={error?.field === "location" ? errId : undefined}
            onClick={() => (taOpen ? closeList(false) : openList())}
            onKeyDown={(e) => {
              if (e.key === "Escape" && taOpen) {
                e.preventDefault();
                closeList();
              }
            }}
          >
            <span id={`${uid}-lv`}>{loc ? label(loc) : t("w.choose")}</span>
            <span className="chev" aria-hidden="true" />
          </button>
          {taOpen ? (
            <div
              className="ta-pop"
              ref={popRef}
              role="dialog"
              aria-label={t("w.pickup")}
              onKeyDown={onListKey}
            >
              <div className="ta-head">
                <b>{t("w.pickup")}</b>
                <button type="button" className="icon-btn" aria-label={t("w.close")} onClick={() => closeList()}>
                  <Icon.close />
                </button>
              </div>
              <div className="ta-list" ref={listRef}>
                {group("us", t("w.groupUS"), usList.length + soon.filter((c) => c.us).length, [...usList.map(row), ...soonRows(true)], "US")}
                {intlCount
                  ? group(
                      "intl",
                      t("w.groupIntl"),
                      intlCount,
                      [
                        ...intlGroups.map(([country, items]) => (
                          <div key={country} role="group" aria-label={country}>
                            <div className="ta-group">
                              <Flag country={items[0]?.country} size="sm" />
                              {country}
                            </div>
                            {items.map(row)}
                          </div>
                        )),
                        ...soonRows(false),
                      ],
                    )
                  : null}
              </div>
              {preview ? (
                <div className="ta-prev" aria-hidden="true">
                  <h4>{fullLabel(preview)}</h4>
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
          <span className="sel-wrap">
            <select id={`${uid}-age`} value={age} onChange={(e) => setAge(e.target.value as SearchDefaults["age"])}>
              <option value="21-24">21–24</option>
              <option value="25-29">25–29</option>
              <option value="30">30+</option>
            </select>
            <span className="chev" aria-hidden="true" />
          </span>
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
            <select
              id={`${uid}-ret`}
              value={retId}
              aria-invalid={error?.field === "return" || undefined}
              aria-describedby={error?.field === "return" ? errId : undefined}
              onChange={(e) => {
                setRetId(e.target.value);
                setError(null);
              }}
            >
              {/* Nothing (valid) chosen yet: say so, instead of showing the first location as if it were */}
              {!byId.has(retId) ? (
                <option value="" disabled>
                  {t("w.choose")}
                </option>
              ) : null}
              <optgroup label={t("w.groupUS")}>
                {usList.map((l) => (
                  <option key={l.id} value={l.id}>
                    {label(l)}
                  </option>
                ))}
              </optgroup>
              {intlGroups.map(([country, items]) => (
                <optgroup key={country} label={country}>
                  {items.map((l) => (
                    <option key={l.id} value={l.id}>
                      {label(l)}
                    </option>
                  ))}
                </optgroup>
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

/** The United States group: the US and Puerto Rico (Hector, 2026-09-30). */
function inUsGroup(l: WidgetLocation): boolean {
  return l.country === "US" || l.country === "PR";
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
