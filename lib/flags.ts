import { toIso2 } from "@/lib/geo";

/**
 * Country flags shown next to "United States" and each country (Advantage, 2026-10-05). The SVGs
 * are flag-icons (MIT, public/flags/LICENSE). Mexico, Guatemala and the Cayman Islands carry a
 * detailed coat of arms (up to 93 KB of SVG) that a 22px flag can't show, so they're 72x54 PNGs.
 */
const FILES: Record<string, string> = {
  AL: "al.svg",
  AU: "au.svg",
  CA: "ca.svg",
  CR: "cr.svg",
  CY: "cy.svg",
  GR: "gr.svg",
  GT: "gt.png",
  JM: "jm.svg",
  KY: "ky.png",
  MX: "mx.png",
  PR: "pr.svg",
  RO: "ro.svg",
  US: "us.svg",
};

/** The flag's URL for an ISO 2 or 3 country code; undefined when there's no flag for it. */
export function flagSrc(country: string | undefined): string | undefined {
  const file = FILES[toIso2(country) ?? ""];
  return file ? `/flags/${file}` : undefined;
}

export const FLAG_FILES: Readonly<Record<string, string>> = FILES;
