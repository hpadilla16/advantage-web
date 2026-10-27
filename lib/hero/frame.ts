/**
 * The home banner's "Advantage" hand-off (components/HeroLogo.tsx), as a pure function of the
 * scroll position: where the word is, how big, and how far the bar has turned white. Positions are
 * cached once (Geo) so a scroll frame only writes styles, never reads layout.
 */
export interface HeroGeo {
  /** Scroll position where the word reaches the bar's logo, and lands. */
  land: number;
  /** The word, untransformed: top in page coordinates, left and width on screen. */
  wordTop: number;
  wordLeft: number;
  wordWidth: number;
  wordHeight: number;
  /** The bar's logo (the bar is sticky, so these don't change with scroll). */
  slotTop: number;
  slotLeft: number;
  slotWidth: number;
  /** The bar's bottom edge, and the page tops of the text that fades before it reaches the bar. */
  navBottom: number;
  fadeTops: number[];
  /** Which of those is "Make a Reservation with" (it goes as soon as the word starts to rise). */
  fadeIsPre: boolean[];
}

export interface HeroFrame {
  /** 0 at the top, 1 once landed. */
  p: number;
  landed: boolean;
  /** CSS transform for the word ("none" with reduced motion). */
  transform: string;
  /** Raise the word above the bar only while it travels. */
  raised: boolean;
  /** How white the bar is (0–1). */
  barOpacity: number;
  /** Opacity of each fading text, in fadeTops order. */
  fades: number[];
  /** The word's opacity: 1, except with reduced motion, where it fades before reaching the bar. */
  wordOpacity: number;
  /** How far the word has turned from white (on the photo) to the bar logo's color (0–1): how much of
   * it is inside the bar (its top crossing the bar's bottom edge → all of it in). 0 with reduced
   * motion (it never enters). */
  ink: number;
}

const clamp = (n: number) => Math.min(1, Math.max(0, n));

export function heroFrame(geo: HeroGeo, scrollY: number, reduced: boolean): HeroFrame {
  const p = clamp(scrollY / geo.land);
  const landed = p >= 1;
  const barOpacity = clamp((p - 0.1) / 0.35);
  const fades = geo.fadeTops.map((top, i) => {
    const near = (top - scrollY - geo.navBottom) / 40;
    // "Make a Reservation with" sits above the word: it goes as the word starts to rise, so the word never
    // ends up above it. (Opacity isn't motion: kept with reduced motion too.)
    const gone = geo.fadeIsPre[i] ? 1 - p / 0.3 : 1;
    return clamp(Math.min(near, gone));
  });
  if (reduced) {
    // No travel: the word scrolls up like text, so it fades like text before it reaches the bar
    // (instead of being cut off by the bar and then vanishing at the landing).
    const wordOpacity = clamp((geo.wordTop + geo.wordHeight - scrollY - geo.navBottom) / 40);
    return { p, landed, transform: "none", raised: false, barOpacity, fades, wordOpacity, ink: 0 };
  }
  // Shrink first, rise after: it's at its final size before it reaches the bar, so it never sweeps
  // across the menu.
  const ps = 1 - Math.pow(1 - clamp(p / 0.7), 3);
  const pm = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
  const scale = 1 + (geo.slotWidth / geo.wordWidth - 1) * ps;
  const dx = (geo.slotLeft - geo.wordLeft) * pm;
  const dy = (geo.slotTop - (geo.wordTop - scrollY)) * pm;
  const top = geo.wordTop - scrollY + dy;
  const ink = clamp((geo.navBottom - top) / Math.max(1, geo.wordHeight * scale));
  return { p, landed, transform: `translate(${dx}px, ${dy}px) scale(${scale})`, raised: p > 0 && !landed, barOpacity, fades, wordOpacity: 1, ink };
}
