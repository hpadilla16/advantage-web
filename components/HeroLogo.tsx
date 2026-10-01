"use client";

import { useEffect, useRef } from "react";
import { LogoWord } from "./Logo";

/**
 * The home banner's "Advantage" (Hector, 2026-10-01): the logo's word builds itself in the
 * headline, and as the page scrolls it shrinks, rises and lands on the bar's logo, so the page
 * never shows two logos. Until it lands the bar shows no logo (site.css) and turns white step by
 * step; the headline's text fades before it reaches the bar, so nothing passes through the logo.
 *
 * It publishes the scroll position where it lands (html[data-hero-land]); SiteHeader turns the
 * bar solid there, which shows the bar's logo in the same frame this one hides. Reduced motion:
 * no travel; the word scrolls away under the bar like the rest of the banner.
 */
export function HeroLogo() {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const word = ref.current;
    const nav = document.querySelector<HTMLElement>(".nav");
    const slot = nav?.querySelector<SVGSVGElement>(".logo svg");
    const hero = word?.closest(".hero");
    if (!word || !nav || !slot || !hero) return;
    const root = document.documentElement;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    const fades = [...hero.querySelectorAll<HTMLElement>(".pre, .lead")];

    // Untransformed positions in page coordinates (measured once, and again on resize).
    let geo = { land: 0, wordTop: 0, wordLeft: 0, wordWidth: 1, slotTop: 0, slotLeft: 0, slotWidth: 1, navBottom: 0, fadeTops: [] as number[] };
    function measure() {
      word!.style.transform = "none";
      const y = window.scrollY;
      const w = word!.getBoundingClientRect();
      const t = slot!.getBoundingClientRect();
      geo = {
        wordTop: w.top + y,
        wordLeft: w.left,
        wordWidth: w.width || 1,
        // The bar is sticky at the top: its logo's position on screen doesn't change with scroll.
        slotTop: t.top,
        slotLeft: t.left,
        slotWidth: t.width || 1,
        navBottom: nav!.getBoundingClientRect().bottom,
        fadeTops: fades.map((el) => el.getBoundingClientRect().top + y),
        // Where the word, left to scroll, would reach the bar's logo: there it lands.
        land: Math.max(120, Math.round(w.top + y - t.top)),
      };
      root.dataset.heroLand = String(geo.land);
      window.dispatchEvent(new Event("adv:hero"));
    }

    let frame = 0;
    function update() {
      frame = 0;
      const y = window.scrollY;
      const p = Math.min(1, Math.max(0, y / geo.land));
      if (reduce.matches) {
        word!.style.transform = "none";
        word!.style.visibility = "visible";
        nav!.style.setProperty("--hero-o", p >= 1 ? "1" : "0");
        fades.forEach((el) => (el.style.opacity = ""));
        return;
      }
      // Shrink first, rise after: it's at its final size before it reaches the bar, so it never
      // sweeps across the menu.
      const ps = 1 - Math.pow(1 - Math.min(1, p / 0.7), 3);
      const pm = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      const scale = 1 + (geo.slotWidth / geo.wordWidth - 1) * ps;
      const top = geo.wordTop - y; // where the word sits on screen without the transform
      const dx = (geo.slotLeft - geo.wordLeft) * pm;
      const dy = (geo.slotTop - top) * pm;
      word!.style.transform = `translate(${dx}px, ${dy}px) scale(${scale})`;
      // Land in one frame: the bar's wordmark shows (SiteHeader, same threshold) as this hides.
      word!.style.visibility = p >= 1 ? "hidden" : "visible";
      nav!.style.setProperty("--hero-o", Math.min(1, Math.max(0, (p - 0.1) / 0.35)).toFixed(3));
      fades.forEach((el, i) => {
        const near = (geo.fadeTops[i] - y - geo.navBottom) / 40;
        // "Rent a car with" sits above the word: it goes as the word starts to rise, so the word
        // never ends up above it.
        const gone = el.classList.contains("pre") ? 1 - p / 0.3 : 1;
        el.style.opacity = Math.min(1, Math.max(0, Math.min(near, gone))).toFixed(3);
      });
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const remeasure = () => {
      measure();
      update();
    };

    remeasure();
    addEventListener("scroll", schedule, { passive: true });
    addEventListener("resize", remeasure);
    reduce.addEventListener("change", remeasure);
    // The fonts change the headline's height: measure again once they're in.
    document.fonts?.ready.then(remeasure).catch(() => {});
    return () => {
      removeEventListener("scroll", schedule);
      removeEventListener("resize", remeasure);
      reduce.removeEventListener("change", remeasure);
      if (frame) cancelAnimationFrame(frame);
      delete root.dataset.heroLand;
      nav.style.removeProperty("--hero-o");
      window.dispatchEvent(new Event("adv:hero"));
    };
  }, []);

  return (
    <span className="hero-word" ref={ref} aria-hidden="true">
      <LogoWord />
    </span>
  );
}
