import { describe, expect, it } from "vitest";
import { heroFrame, type HeroGeo } from "./frame";

// Desktop, roughly as measured at 1280px: the word starts 185px below the bar's logo.
const geo: HeroGeo = {
  land: 185,
  wordTop: 199,
  wordLeft: 32,
  wordWidth: 563,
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

  it('"Rent a car with" is gone by 30% of the way; the lead fades only near the bar', () => {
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
});
