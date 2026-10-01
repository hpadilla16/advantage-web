import Image from "next/image";

/**
 * The home banner: the black car at night, in both themes (Advantage liked the dark look; Hector
 * approved "night banner, always", 2026-09-30). Going dark, the theme toggle (SiteHeader) "turns
 * the headlights on" (.ignite). Decorative: the headline and search carry the meaning.
 *
 * The image is 2400×1350 with the car on the right. The glows sit on its headlights; their spots
 * (% of the image) are in site.css (--gx/--gy).
 */
export function HeroPhotos() {
  return (
    <div className="hero-photos" aria-hidden="true">
      {/* Phones show a 300px strip, about 540px of photo wide */}
      <Image className="hp-night" src="/hero/night.jpg" alt="" fill preload fetchPriority="high" sizes="(max-width: 760px) max(540px, 100vw), 100vw" />
      <span className="hp-glow hp-glow-l" />
      <span className="hp-glow hp-glow-r" />
      <span className="hp-scrim" />
    </div>
  );
}
