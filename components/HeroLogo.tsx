"use client";

import { useEffect, useRef } from "react";
import { heroFrame, type HeroGeo } from "@/lib/hero/frame";
import { LogoWord } from "./Logo";

/**
 * The home banner's "Advantage" (Hector, 2026-10-01): the logo's word builds itself in the
 * headline, and as the page scrolls it shrinks, rises and lands on the bar's logo, so the page
 * never shows two logos. Until it lands the bar shows no logo and turns white step by step; the
 * headline's text fades before it reaches the bar, so nothing passes through the logo.
 *
 * The landing is signalled in the same frame the word hides (html[data-hero-landed], which shows
 * the bar's wordmark in site.css); html[data-hero-land] tells SiteHeader where to turn the bar
 * solid. Reduced motion: no travel, but the bar still whitens and the text still fades.
 */
export function HeroLogo() {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const word = ref.current;
    const nav = document.querySelector<HTMLElement>(".nav");
    const slot = nav?.querySelector<SVGSVGElement>(".logo svg");
    const hero = word?.closest(".hero");
    const h1 = word?.closest("h1");
    if (!word || !nav || !slot || !hero || !h1) return;
    const root = document.documentElement;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    const fades = [...hero.querySelectorAll<HTMLElement>(".pre, .lead")];
    let geo: HeroGeo | null = null;
    let frame = 0;
    let last = "";

    // Untransformed positions, in page coordinates where they move with the page.
    function measure() {
      word!.style.transform = "none";
      const y = window.scrollY;
      const w = word!.getBoundingClientRect();
      const t = slot!.getBoundingClientRect();
      // The bar sticks below the safe area (standalone apps): that's where its logo sits on screen.
      const inset = parseFloat(getComputedStyle(nav!).top) || 0;
      const slotTop = t.top - nav!.getBoundingClientRect().top + inset;
      geo = {
        land: Math.max(120, Math.round(w.top + y - slotTop)),
        wordTop: w.top + y,
        wordLeft: w.left,
        wordWidth: w.width || 1,
        wordHeight: w.height,
        slotTop,
        slotLeft: t.left,
        slotWidth: t.width || 1,
        navBottom: inset + nav!.offsetHeight,
        fadeTops: fades.map((el) => el.getBoundingClientRect().top + y),
        fadeIsPre: fades.map((el) => el.classList.contains("pre")),
      };
      root.dataset.heroLand = String(geo.land);
      last = "";
      window.dispatchEvent(new Event("adv:hero"));
    }

    function update() {
      frame = 0;
      if (!geo) return;
      const f = heroFrame(geo, window.scrollY, reduce.matches);
      // Past the landing only the text fades can still change: skip the rest of the writes.
      const key = f.landed ? `landed|${f.fades.join()}|${f.wordOpacity}` : `${f.transform}|${f.barOpacity}|${f.fades.join()}|${f.wordOpacity}`;
      if (key === last) return;
      last = key;
      word!.style.transform = f.transform;
      word!.style.zIndex = f.raised ? "70" : "";
      word!.style.visibility = f.landed ? "hidden" : "";
      word!.style.opacity = f.wordOpacity === 1 ? "" : f.wordOpacity.toFixed(3);
      // Same frame as the word hides: the bar's wordmark shows (site.css).
      if (f.landed) root.dataset.heroLanded = "1";
      else delete root.dataset.heroLanded;
      nav!.style.setProperty("--hero-o", f.barOpacity.toFixed(3));
      // The word goes from white (on the photo) to the bar logo's color in the same step (site.css).
      word!.style.setProperty("--hero-o", f.barOpacity.toFixed(3));
      fades.forEach((el, i) => (el.style.opacity = f.fades[i].toFixed(3)));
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
    // The bar (its menu opening), the headline (fonts, language, zoom) and the window.
    const ro = new ResizeObserver(remeasure);
    ro.observe(nav);
    ro.observe(h1);
    addEventListener("resize", remeasure);
    reduce.addEventListener("change", remeasure);
    return () => {
      removeEventListener("scroll", schedule);
      removeEventListener("resize", remeasure);
      reduce.removeEventListener("change", remeasure);
      ro.disconnect();
      if (frame) cancelAnimationFrame(frame);
      delete root.dataset.heroLand;
      delete root.dataset.heroLanded;
      nav.style.removeProperty("--hero-o");
      word.style.removeProperty("--hero-o");
      window.dispatchEvent(new Event("adv:hero"));
    };
  }, []);

  return (
    <span className="hero-word" ref={ref} aria-hidden="true">
      <LogoWord />
    </span>
  );
}
