import Image from "next/image";

/**
 * The home banner (Advantage, approved 2026-10-27: the "brighter" design of 2026-10-09): Advantage's
 * airport photo, with our white car in front of it. By day the photo is the sunset; in the dark
 * theme it's the same airport at night and the same car, dimmed, with its headlights on. Going dark,
 * the theme toggle (SiteHeader) crossfades and "turns the headlights on" (.ignite). Decorative: the
 * headline and search carry the meaning.
 *
 * The car is a 2400×1350 cutout (transparent around it) with the car on the right; the glows sit on
 * its headlights, their spots (% of the image) in site.css (--gx/--gy). The airport photo is
 * mirrored on wide screens (site.css), so the tower and the plane land between the headline and the car.
 */
export function HeroPhotos() {
  return (
    <div className="hero-photos" aria-hidden="true">
      {/* Phones show the photo in a strip 120px taller than the car's (420px on most phones). Light is the default theme. */}
      <Image className="hp-scene hp-day" src="/hero/airport-day.jpg" alt="" fill preload fetchPriority="high" sizes="(max-width: 760px) 750px, 100vw" />
      <Image className="hp-scene hp-night" src="/hero/airport-night-2.jpg" alt="" fill fetchPriority="low" sizes="(max-width: 760px) 750px, 100vw" />
      {/* The car's box: the banner up to 1500px wide (right-aligned past that), a strip on phones
          (300px, or the car's own height on wide phones: site.css --car-h).
          Narrower than 16:9 (tablets), the car is drawn wider than the screen: about 920px at least. */}
      <div className="hp-carbox">
        <span className="hp-shadow" />
        <Image className="hp-car" src="/hero/car.webp" alt="" fill preload fetchPriority="high" sizes="(max-width: 760px) max(540px, 100vw), max(min(100vw, 1500px), 920px)" />
        <span className="hp-glow hp-glow-l" />
        <span className="hp-glow hp-glow-r" />
      </div>
      <span className="hp-scrim" />
    </div>
  );
}
