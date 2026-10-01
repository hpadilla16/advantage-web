import type { Location } from "@/lib/domain/types";
import { addDays, hoursUnknown, intervalsOn } from "@/lib/hours";
import { SITE_URL } from "@/lib/seo";

/**
 * schema.org structured data, so search engines can show a location as a local business
 * (address, phone, hours) and know the pages are Advantage's. Only facts the page itself shows.
 */

const BRAND = { "@type": "Brand", name: "Advantage Rent A Car" } as const;
const ORG_ID = `${SITE_URL}/#organization`;
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

/** The coming week's opening hours, one entry per open interval (TSD hours can vary by season). */
function openingHours(l: Location, today: string) {
  if (l.pickup24h) return [{ "@type": "OpeningHoursSpecification", dayOfWeek: DAYS, opens: "00:00", closes: "23:59" }];
  if (hoursUnknown({ hours: l.hours })) return undefined;
  const out: object[] = [];
  for (let i = 0; i < 7; i++) {
    const date = addDays(today, i);
    const [y, m, d] = date.split("-").map(Number);
    const day = DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
    for (const iv of intervalsOn({ hours: l.hours }, date)) {
      out.push({ "@type": "OpeningHoursSpecification", dayOfWeek: day, opens: hhmm(iv.open), closes: hhmm(iv.close) });
    }
  }
  return out.length ? out : undefined;
}

/** A location page: an AutoRental (a LocalBusiness) under the Advantage brand. */
export function locationSchema(l: Location, lang: "en" | "es", today: string) {
  const a = l.address;
  const hours = openingHours(l, today);
  return {
    "@context": "https://schema.org",
    "@type": "AutoRental",
    name: l.names[lang],
    ...(l.code ? { alternateName: `Advantage ${l.code}` } : {}),
    url: `${SITE_URL}/${lang}/locations/${l.slug}`,
    telephone: l.phone ?? "+1-800-777-5500",
    brand: BRAND,
    address: {
      "@type": "PostalAddress",
      ...(a.line1 ? { streetAddress: [a.line1, a.line2].filter(Boolean).join(", ") } : {}),
      ...(a.city ? { addressLocality: a.city } : {}),
      ...(a.state ? { addressRegion: a.state } : {}),
      ...(a.postalCode ? { postalCode: a.postalCode } : {}),
      ...(a.country ? { addressCountry: a.country } : {}),
    },
    ...(l.geo ? { geo: { "@type": "GeoCoordinates", latitude: l.geo.lat, longitude: l.geo.lng } } : {}),
    ...(hours ? { openingHoursSpecification: hours } : {}),
    currenciesAccepted: l.currency,
    parentOrganization: { "@id": ORG_ID },
  };
}

/** The home page: who Advantage is, and the site. */
export function siteSchema(lang: "en" | "es") {
  return [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      "@id": ORG_ID,
      name: "Advantage Rent A Car",
      url: SITE_URL,
      logo: `${SITE_URL}/brand/advantage-logo.svg`,
      telephone: "+1-800-777-5500",
      sameAs: ["https://advantage.com"],
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "Advantage Rent A Car",
      url: `${SITE_URL}/${lang}`,
      inLanguage: lang === "es" ? "es" : "en",
    },
  ];
}

/** Safe to inline in a <script type="application/ld+json">: no "</script>" can close it early. */
export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
