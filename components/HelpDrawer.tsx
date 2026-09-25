"use client";

import { useEffect, useRef, useState } from "react";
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
}

const PHONE = "1-800-777-5500";

/** FAQ answers from Advantage's terms; anything else goes to the phone line (until Valet). */
export function HelpDrawer({ faq, text }: { faq: FaqEntry[]; text: HelpText }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const returnFocus = useRef<Element | null>(null);
  const drawerRef = useRef<HTMLElement>(null);
  useFocusTrap(drawerRef, open);

  useEffect(() => {
    const show = () => {
      returnFocus.current = document.activeElement;
      setOpen(true);
    };
    window.addEventListener("adv:help", show);
    return () => window.removeEventListener("adv:help", show);
  }, []);

  useEffect(() => {
    if (!open) return;
    searchRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  function close() {
    setOpen(false);
    (returnFocus.current as HTMLElement | null)?.focus?.();
  }

  const q = query.trim().toLowerCase();
  const items = faq.filter((f) => !q || f.question.toLowerCase().includes(q) || f.answer.toLowerCase().includes(q));

  return (
    <>
      <button type="button" className="help-fab" aria-haspopup="dialog" onClick={openHelp}>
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
          <label className="sr" htmlFor="faq-search">
            {text.search}
          </label>
          <input
            ref={searchRef}
            id="faq-search"
            className="search"
            type="search"
            placeholder={text.search}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div style={{ marginTop: 8 }}>
            {items.map((f) => {
              const isOpen = expanded === f.k;
              return (
                <div className="faq" key={f.k}>
                  <button type="button" aria-expanded={isOpen} aria-controls={`fa-${f.k}`} onClick={() => setExpanded(isOpen ? null : f.k)}>
                    {f.question}
                    <span aria-hidden="true">{isOpen ? "−" : "+"}</span>
                  </button>
                  <div className="a" id={`fa-${f.k}`} hidden={!isOpen}>
                    {f.answer}
                  </div>
                </div>
              );
            })}
          </div>
          {items.length === 0 ? (
            <p className="muted" style={{ marginTop: 14 }}>
              {text.none}
            </p>
          ) : null}
        </div>
        <footer>
          <div className="muted" style={{ fontSize: 13.5, marginBottom: 8 }}>
            {text.more}
          </div>
          <a className="call" href="tel:18007775500">
            <span className="ic">
              <Icon.phone />
            </span>
            <span>
              <b>{PHONE}</b>
              <br />
              <span className="muted" style={{ fontSize: 13 }}>
                {text.callSub}
              </span>
            </span>
          </a>
        </footer>
      </aside>
    </>
  );
}
