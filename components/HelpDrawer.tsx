"use client";

import { useEffect, useRef, useState } from "react";
import type { HelpAnswer, HelpLocation, HelpLocationOption, HelpPayload } from "@/lib/help/types";
import { fullLabel } from "@/lib/locations/identity";
import type { FaqEntry } from "@/lib/i18n";
import { Icon } from "./icons";
import { openHelp } from "./SiteHeader";
import { useFocusTrap } from "./useFocusTrap";

export interface HelpText {
  title: string;
  search: string;
  none: string;
  more: string;
  callSub: string;
  close: string;
  open: string;
  loc: string;
  locPick: string;
  locHint: string;
  call: string;
  allTerms: string;
  general: string;
  loading: string;
  loadFail: string;
  source: string;
  moreLoc: string;
  forLocation: string;
  newTab: string;
}

const PHONE = "1-800-777-5500";
const REMEMBER = "adv-help-loc";

const fill = (s: string, vars: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? "");
const tel = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;

/** The location the visitor is already looking at: a location page, or a search/booking URL. */
function locationFromPage(): string | undefined {
  // A slug ("mia", "east-end") or an old TSD ID; the help API resolves either.
  const m = /^\/[a-z]{2}\/locations\/([A-Za-z0-9-]{2,30})(?:\/|$)/.exec(window.location.pathname);
  if (m) return m[1];
  const q = new URLSearchParams(window.location.search).get("location");
  return q && /^[A-Za-z0-9]{2,20}$/.test(q) ? q.toUpperCase() : undefined;
}

function remembered(): string | undefined {
  try {
    return localStorage.getItem(REMEMBER) ?? undefined;
  } catch {
    return undefined;
  }
}

function remember(id: string) {
  try {
    if (id) localStorage.setItem(REMEMBER, id);
    else localStorage.removeItem(REMEMBER);
  } catch {
    // Private mode or blocked storage: the pick just isn't remembered.
  }
}

/**
 * Help: pick a location to get its answers (from its own rental terms, via /api/help), plus a few
 * general questions that hold everywhere; anything else goes to the phone (the location's, once
 * one is picked).
 */
export function HelpDrawer({ lang, faq, text }: { lang: string; faq: FaqEntry[]; text: HelpText }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [options, setOptions] = useState<HelpLocationOption[]>([]);
  const [picked, setPicked] = useState("");
  const [location, setLocation] = useState<HelpLocation | undefined>();
  const [answers, setAnswers] = useState<HelpAnswer[] | null | undefined>();
  const [loading, setLoading] = useState(false);
  const cache = useRef(new Map<string, HelpPayload>());
  // Each load gets a number; a reply that isn't for the latest one is dropped, so picking SJU then
  // MCO quickly can never leave SJU's answers under the MCO name.
  const seq = useRef(0);
  const locRef = useRef<HTMLSelectElement>(null);
  const returnFocus = useRef<Element | null>(null);
  const drawerRef = useRef<HTMLElement>(null);
  useFocusTrap(drawerRef, open);

  async function load(id: string) {
    const my = ++seq.current;
    setPicked(id);
    setExpanded(null);
    const key = id || "-";
    const hit = cache.current.get(key);
    if (hit) {
      setLoading(false);
      return show(hit);
    }
    // Don't leave the previous location's answers up under the new name while this one loads.
    setLocation(undefined);
    setAnswers(undefined);
    setLoading(true);
    try {
      const res = await fetch(`/api/help?lang=${encodeURIComponent(lang)}${id ? `&location=${encodeURIComponent(id)}` : ""}`);
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as HelpPayload;
      if (my !== seq.current) return;
      // Only good answers are kept: a failure is retried the next time.
      if (data.answers !== null && data.locations.length) cache.current.set(key, data);
      show(data);
    } catch {
      if (my !== seq.current) return;
      // The picker couldn't load: keep what we have; a picked location shows the call line.
      setLocation(undefined);
      setAnswers(id ? null : undefined);
    } finally {
      if (my === seq.current) setLoading(false);
    }
  }

  function show(data: HelpPayload) {
    if (data.locations.length) setOptions(data.locations);
    setLocation(data.location);
    // The page gave a slug ("mia"); the picker works in TSD IDs.
    if (data.location) setPicked(data.location.id);
    setAnswers(data.location ? data.answers : undefined);
    // A remembered code that isn't offered any more: fall back to "choose".
    if (!data.location) setPicked("");
  }

  useEffect(() => {
    const onOpen = () => {
      returnFocus.current = document.activeElement;
      setOpen(true);
      void load(locationFromPage() ?? remembered() ?? "");
    };
    window.addEventListener("adv:help", onOpen);
    return () => window.removeEventListener("adv:help", onOpen);
    // load/show only use refs, setters and props that don't change while the page is up.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!open) return;
    locRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  function close() {
    setOpen(false);
    (returnFocus.current as HTMLElement | null)?.focus?.();
  }

  const q = query.trim().toLowerCase();
  const match = (question: string, answer: string) => !q || question.toLowerCase().includes(q) || answer.toLowerCase().includes(q);
  const localItems = (answers ?? []).filter((a) => match(a.question, a.answer));
  const generalItems = faq.filter((f) => match(f.question, f.answer));
  const phone = location?.phone ?? PHONE;

  const item = (k: string, question: string, answer: string, source?: string) => {
    const isOpen = expanded === k;
    // TSD categories have spaces ("DEPOSIT RULES"); an id can't.
    const id = `fa-${k.replace(/[^A-Za-z0-9_-]/g, "-")}`;
    return (
      <div className="faq" key={k}>
        <button type="button" aria-expanded={isOpen} aria-controls={id} onClick={() => setExpanded(isOpen ? null : k)}>
          {question}
          <span aria-hidden="true">{isOpen ? "−" : "+"}</span>
        </button>
        <div className="a" id={id} hidden={!isOpen}>
          <span style={{ whiteSpace: "pre-line" }}>{answer}</span>
          {source ? <span className="src">{source}</span> : null}
        </div>
      </div>
    );
  };

  return (
    <>
      <button type="button" className="help-fab" aria-haspopup="dialog" aria-label={text.open} onClick={openHelp}>
        <Icon.help />
        <span>{text.open}</span>
      </button>
      {open ? <div className="scrim" onClick={close} /> : null}
      <aside ref={drawerRef} className={`drawer${open ? " open" : ""}`} role="dialog" aria-modal="true" aria-labelledby="help-title" hidden={!open}>
        <header>
          <h2 id="help-title">{text.title}</h2>
          <button type="button" className="icon-btn" style={{ color: "var(--ink)", borderColor: "var(--line)" }} aria-label={text.close} onClick={close}>
            <Icon.close />
          </button>
        </header>
        <div className="body">
          <label className="help-lbl" htmlFor="help-loc">
            {text.loc}
          </label>
          <select
            ref={locRef}
            id="help-loc"
            className={`search help-loc${picked ? " picked" : ""}`}
            value={picked}
            onChange={(e) => {
              remember(e.target.value);
              void load(e.target.value);
            }}
          >
            <option value="">{text.locPick}</option>
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>

          {location ? (
            <div className="help-card">
              <b>
                {fullLabel(location)}
              </b>
              <div className="meta">{location.meta}</div>
              <div className="acts">
                {location.phone ? (
                  <a className="btn btn-primary btn-sm" href={tel(location.phone)}>
                    <Icon.phone style={{ width: 15, height: 15 }} /> {fill(text.call, { phone: location.phone })}
                  </a>
                ) : null}
                <a className="btn btn-ghost btn-sm" href={location.termsHref} target="_blank" rel="noopener noreferrer">
                  {text.allTerms} <span aria-hidden="true">↗</span>
                  <span className="sr"> {text.newTab}</span>
                </a>
              </div>
            </div>
          ) : !picked ? (
            <p className="muted help-hint">{text.locHint}</p>
          ) : null}

          <label className="sr" htmlFor="faq-search">
            {text.search}
          </label>
          <input id="faq-search" className="search" type="search" placeholder={text.search} value={query} onChange={(e) => setQuery(e.target.value)} />

          <div aria-live="polite">
            {loading ? <p className="muted help-hint">{text.loading}</p> : null}
            {!loading && picked && answers === null ? (
              <div className="banner" style={{ marginTop: 12 }}>
                <Icon.info style={{ width: 18, height: 18, flex: "none" }} />
                <span>{fill(text.loadFail, { phone })}</span>
              </div>
            ) : null}
          </div>

          {location && localItems.length ? (
            <>
              <h3 className="help-sec">
                {text.forLocation}
              </h3>
              {localItems.map((a) => item(`l-${a.k}`, a.question, a.answer, fill(text.source, { name: a.source })))}
            </>
          ) : null}

          {generalItems.length ? (
            <>
              <h3 className="help-sec">{text.general}</h3>
              {generalItems.map((f) => item(`g-${f.k}`, f.question, f.answer))}
            </>
          ) : null}

          {q && !localItems.length && !generalItems.length ? (
            <p className="muted" style={{ marginTop: 14 }}>
              {text.none}
            </p>
          ) : null}
        </div>
        <footer>
          <div className="muted" style={{ fontSize: 13.5, marginBottom: 8 }}>
            {location?.phone ? text.moreLoc : text.more}
          </div>
          <a className="call" href={tel(phone)}>
            <span className="ic">
              <Icon.phone />
            </span>
            <span>
              <b>{phone}</b>
              <br />
              <span className="muted" style={{ fontSize: 13 }}>
                {location?.phone ? fullLabel(location) : text.callSub}
              </span>
            </span>
          </a>
        </footer>
      </aside>
    </>
  );
}
