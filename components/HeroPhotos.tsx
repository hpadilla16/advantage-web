import Image from "next/image";

/**
 * The home banner: the white car on white in the light theme, the black car at night in the dark
 * one (Hector, 2026-09-30: the toggle must visibly change the banner; light stays white). Going dark, the
 * theme toggle (SiteHeader) crossfades and "turns the headlights on" (.ignite). Decorative: the
 * headline and search carry the meaning.
 *
 * Both images are 2400×1350 with the car on the right. The glows sit on the night car's
 * headlights; their spots (% of the image) are in site.css (--gx/--gy).
 */
export function HeroPhotos() {
  return (
    <div className="hero-photos" aria-hidden="true">
      {/* Phones show a 300px strip, about 540px of photo wide. Light is the default theme. */}
      <Image className="hp-day" src="/hero/day.jpg" alt="" fill preload fetchPriority="high" sizes="(max-width: 760px) max(540px, 100vw), 100vw" />
      <Image className="hp-night" src="/hero/night.jpg" alt="" fill fetchPriority="low" sizes="(max-width: 760px) max(540px, 100vw), 100vw" />
      <span className="hp-glow hp-glow-l" />
      <span className="hp-glow hp-glow-r" />
      <span className="hp-scrim" />
    </div>
  );
}
