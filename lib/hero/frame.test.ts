import { describe, expect, it } from "vitest";
import { heroFrame, type HeroGeo } from "./frame";

// Desktop, roughly as measured at 1280px: the word starts 185px below the bar's logo.
const geo: HeroGeo = {
  land: 185,
  wordTop: 199,
  wordLeft: 32,
  wordWidth: 563,
  wordHeight: 106,
  slotTop: 14,
  slotLeft: 32,
  slotWidth: 191,
  navBottom: 76,
  fadeTops: [140, 330],
  fadeIsPre: [true, false],
};

/** Where the word is on screen, from its transform, at a scroll position. */
function placed(y: number) {
  const f = heroFrame(geo, y, false);
  const [, dx, dy, s] = /translate\(([-\d.e]+)px, ([-\d.e]+)px\) scale\(([-\d.e]+)\)/.exec(f.transform)!.map(Number);
  return { left: geo.wordLeft + dx, top: geo.wordTop - y + dy, width: geo.wordWidth * s, f };
}

describe("heroFrame", () => {
  it("at the top: the word where it is, the bar clear, the text visible", () => {
    const { left, top, width, f } = placed(0);
    expect({ left, top, width }).toEqual({ left: 32, top: 199, width: 563 });
    expect(f).toMatchObject({ p: 0, landed: false, raised: false, barOpacity: 0, fades: [1, 1] });
  });

  it("lands exactly on the bar's logo, and is then no longer raised", () => {
    const { left, top, width, f } = placed(185);
    expect(left).toBeCloseTo(32);
    expect(top).toBeCloseTo(14);
    expect(width).toBeCloseTo(191);
    expect(f).toMatchObject({ landed: true, raised: false, barOpacity: 1 });
  });

  it("shrinks first: at its final size by 70% of the way, while still below the bar", () => {
    const { width, top } = placed(185 * 0.7);
    expect(width).toBeCloseTo(191);
    expect(top).toBeGreaterThan(14);
    expect(placed(40).f.raised).toBe(true);
  });

  it('"Make a Reservation with" is gone by 30% of the way; the lead fades only near the bar', () => {
    const f = heroFrame(geo, 185 * 0.3, false);
    expect(f.fades[0]).toBe(0);
    expect(f.fades[1]).toBe(1);
  });

  it("reduced motion: no travel, but the bar still turns white and the text still fades", () => {
    const f = heroFrame(geo, 120, true);
    expect(f).toMatchObject({ transform: "none", raised: false });
    expect(f.barOpacity).toBe(1);
    expect(f.fades[0]).toBe(0);
  });

  it("the word stays white on the photo and takes the bar logo's color only inside the bar", () => {
    expect(heroFrame(geo, 0, false).ink).toBe(0);
    // a third of the way: the bar is turning white, but the word is still below it, on the photo
    const third = placed(185 * 0.3);
    expect(third.f.barOpacity).toBeGreaterThan(0.5);
    expect(third.top).toBeGreaterThan(geo.navBottom);
    expect(third.f.ink).toBe(0);
    expect(heroFrame(geo, 185, false).ink).toBe(1);
    // blue as soon as all of it is inside the bar, not only at the landing
    const late = placed(185 * 0.9);
    const h = geo.wordHeight * (late.width / geo.wordWidth);
    expect(late.top + h).toBeLessThan(geo.navBottom);
    expect(late.f.ink).toBe(1);
    expect(heroFrame(geo, 120, true).ink).toBe(0);
  });

  it("reduced motion: the word fades before the bar instead of being cut off by it", () => {
    expect(heroFrame(geo, 0, true).wordOpacity).toBe(1);
    // its bottom (199 + 106) reaches the bar's bottom (76) at 229: faded 40px before that
    expect(heroFrame(geo, 229, true).wordOpacity).toBe(0);
    expect(heroFrame(geo, 209, true).wordOpacity).toBeCloseTo(0.5);
    expect(heroFrame(geo, 120, false).wordOpacity).toBe(1);
  });
});
