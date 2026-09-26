import Image from "next/image";

/**
 * The home banner's two photos: the white car by day, the black car by night. The theme toggle
 * (SiteHeader) crossfades between them and, going dark, "turns the headlights on" (.ignite).
 * Decorative: the headline and search carry the meaning.
 *
 * Both images are 2400×1350 with the car on the right. The glows sit on the night car's
 * headlights; their spots (% of the image) are in site.css (--gx/--gy).
 */
export function HeroPhotos() {
  return (
    <div className="hero-photos" aria-hidden="true">
      <Image className="hp-day" src="/hero/day.jpg" alt="" fill priority sizes="100vw" />
      <Image className="hp-night" src="/hero/night.jpg" alt="" fill sizes="100vw" />
      <span className="hp-glow hp-glow-l" />
      <span className="hp-glow hp-glow-r" />
      <span className="hp-scrim" />
    </div>
  );
}
