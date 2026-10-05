import { flagSrc } from "@/lib/flags";

/**
 * A country's flag beside its name. Decorative: the name next to it is the text, so screen readers
 * don't read the country twice. Nothing when there's no flag for the country.
 */
export function Flag({ country, size = "md" }: { country?: string; size?: "sm" | "md" | "lg" }) {
  const src = flagSrc(country);
  if (!src) return null;
  // Whole pixels, 4:3: 20x15, 24x18, 28x21.
  const w = size === "lg" ? 28 : size === "sm" ? 20 : 24;
  // eslint-disable-next-line @next/next/no-img-element -- a 2 KB static icon: no optimizer needed
  return <img className={`flag flag-${size}`} src={src} alt="" width={w} height={(w * 3) / 4} decoding="async" />;
}
