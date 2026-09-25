"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import type { Locale } from "@/lib/i18n";
import { Icon } from "./icons";

export interface HeaderText {
  rent: string;
  locations: string;
  manage: string;
  help: string;
  book: string;
  theme: string;
  menu: string;
  home: string;
  language: string;
  mainNav: string;
}

export function openHelp() {
  window.dispatchEvent(new Event("adv:help"));
}

function toggleTheme() {
  const root = document.documentElement;
  const current = root.dataset.theme ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  const next = current === "dark" ? "light" : "dark";
  root.dataset.theme = next;
  try {
    localStorage.setItem("adv-theme", next);
  } catch {
    /* private mode: the choice just isn't remembered */
  }
}

export function SiteHeader({ lang, text, logo }: { lang: Locale; text: HeaderText; logo: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  // Same page in the other language, keeping the search.
  const swapTo = (to: Locale) => {
    const rest = pathname.replace(/^\/(en|es)(?=\/|$)/, "");
    router.push(`/${to}${rest}${window.location.search}`);
  };

  const links = [
    { href: `/${lang}`, label: text.rent, match: (p: string) => p === `/${lang}` || p.startsWith(`/${lang}/results`) },
    { href: `/${lang}/locations`, label: text.locations, match: (p: string) => p.startsWith(`/${lang}/locations`) },
    { href: `/${lang}/manage`, label: text.manage, match: (p: string) => p.startsWith(`/${lang}/manage`) },
  ];

  const langSwitch = (
    <div className="seg" role="group" aria-label={text.language}>
      {(["en", "es"] as const).map((l) => (
        <button key={l} type="button" aria-pressed={l === lang} onClick={() => l !== lang && swapTo(l)}>
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );

  return (
    <header className="nav">
      <div className="wrap bar">
        <Link className="logo" href={`/${lang}`} aria-label={text.home}>
          {/* eslint-disable-next-line @next/next/no-img-element -- small static logo, no optimization needed */}
          <img src={logo} alt="Advantage Car Rental" width={75} height={24} />
        </Link>
        <nav className="nav-links" aria-label={text.mainNav}>
          {links.map((l) => (
            <Link key={l.href} href={l.href} aria-current={l.match(pathname) ? "page" : undefined}>
              {l.label}
            </Link>
          ))}
          <button type="button" onClick={openHelp}>
            {text.help}
          </button>
        </nav>
        <div className="nav-right">
          {langSwitch}
          <button type="button" className="icon-btn" aria-label={text.theme} onClick={toggleTheme}>
            <Icon.moon />
          </button>
          <Link className="btn btn-primary btn-sm book" href={`/${lang}#search`}>
            {text.book}
          </Link>
          <button
            type="button"
            className="icon-btn menu-btn"
            aria-label={text.menu}
            aria-expanded={open}
            aria-controls="mobile-menu"
            onClick={() => setOpen((o) => !o)}
          >
            <Icon.menu />
          </button>
        </div>
      </div>
      <div className="mobile-menu" id="mobile-menu" hidden={!open}>
        {links.map((l) => (
          <Link key={l.href} className="l" href={l.href} onClick={() => setOpen(false)}>
            {l.label}
          </Link>
        ))}
        <button
          type="button"
          className="l"
          onClick={() => {
            setOpen(false);
            openHelp();
          }}
        >
          {text.help}
        </button>
        <div className="row">{langSwitch}</div>
      </div>
    </header>
  );
}
