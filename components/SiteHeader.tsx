"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { Locale } from "@/lib/i18n";
import { Icon } from "./icons";
import { Logo } from "./Logo";

export interface HeaderText {
  rent: string;
  locations: string;
  manage: string;
  affiliates: string;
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

/**
 * Light is the default; the choice is remembered. Going dark on the home page, the banner's
 * black car "turns its headlights on" (.ignite in site.css) while the page crossfades.
 * Reduced motion: an instant switch.
 */
async function toggleTheme() {
  const root = document.documentElement;
  const next = root.dataset.theme === "dark" ? "light" : "dark";
  try {
    localStorage.setItem("adv-theme", next);
  } catch {
    /* private mode: the choice just isn't remembered */
  }
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    root.dataset.theme = next;
    return;
  }
  const apply = () => {
    root.dataset.theme = next;
    const photos = document.querySelector(".hero-photos");
    photos?.classList.remove("ignite");
    if (photos && next === "dark") {
      void (photos as HTMLElement).offsetWidth; // restart the animation
      photos.classList.add("ignite");
    }
  };
  // Slow network: don't flare the headlights over a photo that hasn't arrived (wait up to 400 ms).
  const night = document.querySelector<HTMLImageElement>(".hero-photos .hp-night");
  if (night && next === "dark") {
    await Promise.race([night.decode().catch(() => {}), new Promise((r) => setTimeout(r, 400))]);
  }
  if (!document.startViewTransition) {
    apply();
    return;
  }
  root.classList.add("theme-vt");
  document.startViewTransition(apply).finished.finally(() => root.classList.remove("theme-vt"));
}

/** The current theme, read from <html data-theme> (set before paint and by toggleTheme). */
function subscribeTheme(onChange: () => void) {
  const mo = new MutationObserver(onChange);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => mo.disconnect();
}
const isDark = () => document.documentElement.dataset.theme === "dark";

export function SiteHeader({ lang, text }: { lang: Locale; text: HeaderText }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  // The bar floats on the home banner's photo only while the page is at the top; once it
  // scrolls, the bar is solid so the search form never passes under a see-through bar. (The
  // floating style only exists on a page with the banner, so other pages ignore `solid`.) On the
  // home page the banner's "Advantage" travels up to the bar (HeroLogo): the bar turns solid, and
  // shows its own logo, where that word lands (html[data-hero-land]).
  const [solid, setSolid] = useState(false);
  useEffect(() => {
    const update = () => {
      const land = Number(document.documentElement.dataset.heroLand || 0);
      setSolid(land ? window.scrollY >= land : window.scrollY > 24);
    };
    update();
    addEventListener("scroll", update, { passive: true });
    addEventListener("adv:hero", update);
    return () => {
      removeEventListener("scroll", update);
      removeEventListener("adv:hero", update);
    };
  }, [pathname]);
  const dark = useSyncExternalStore(subscribeTheme, isDark, () => false);

  // Same page in the other language, keeping the search.
  const swapTo = (to: Locale) => {
    const rest = pathname.replace(/^\/(en|es)(?=\/|$)/, "");
    router.push(`/${to}${rest}${window.location.search}`);
  };

  const links = [
    { href: `/${lang}`, label: text.rent, match: (p: string) => p === `/${lang}` || p.startsWith(`/${lang}/results`) },
    { href: `/${lang}/locations`, label: text.locations, match: (p: string) => p.startsWith(`/${lang}/locations`) },
    { href: `/${lang}/manage`, label: text.manage, match: (p: string) => p.startsWith(`/${lang}/manage`) },
    { href: `/${lang}/affiliates`, label: text.affiliates, match: (p: string) => p.startsWith(`/${lang}/affiliates`) },
  ];
  // The larger logo needs the room (Advantage, 2026-09-30): Affiliates is in the footer and the
  // phone menu, not the desktop bar.
  const barLinks = links.filter((l) => l.href !== `/${lang}/affiliates`);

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
    <header className={`nav${solid || open ? " solid" : ""}${open ? " menu-open" : ""}`}>
      <div className="wrap bar">
        <Link className="logo" href={`/${lang}`} aria-label={text.home}>
          <Logo />
        </Link>
        <nav className="nav-links" aria-label={text.mainNav}>
          {barLinks.map((l) => (
            <Link key={l.href} href={l.href} aria-current={l.match(pathname) ? "page" : undefined}>
              {l.label}
            </Link>
          ))}
          <button type="button" aria-haspopup="dialog" onClick={openHelp}>
            {text.help}
          </button>
        </nav>
        <div className="nav-right">
          {langSwitch}
          <button type="button" className="icon-btn" aria-label={text.theme} aria-pressed={dark} onClick={toggleTheme}>
            {dark ? <Icon.sun /> : <Icon.moon />}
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
          aria-haspopup="dialog"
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
