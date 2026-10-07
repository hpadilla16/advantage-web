/**
 * advantage.com's WordPress addresses, now that the domain is this site (2026-10-07). Every URL
 * in WordPress's sitemap lands somewhere useful instead of a 404 (lib/legacy-redirects.test.ts
 * checks the whole list). Used by next.config.ts, so: relative imports only, no path aliases.
 *
 * Permanent (308) where the page has a new home. The blog is temporary (307) until its posts are
 * imported at the same /blog/… addresses: then these redirects are removed.
 */

type Redirect = { source: string; destination: string; permanent: boolean };

const LOCATIONS: Record<string, string> = {
  "orlando-airport-car-rental": "mco",
  "miami-airport-car-rental": "mia",
  "fll-fort-lauderdale-international-airport-fl": "fll",
  "sju-puerto-rico-airport-car-rental": "sju",
  "cancun-airport-car-rental": "cun",
  "guadalajara-airport-car-rental": "gdl",
  "mexico-city-airport-car-rental": "mex",
  "puerto-vallarta-airport-car-rental": "pvr",
  "los-cabos-airport-car-rental": "sjd",
  "mbj-sangster-international-airport-montego-bay": "mbj",
  "lca-nicosia-downtown": "lca",
  "lcac01-nicosia-downtown": "nicosia-downtown",
  "toronto-pearson-airport-car-rental": "yyz",
  "lir-guanacaste-airport": "lir",
  "sjo-san-jose-airport": "sjo",
  "gua-aeropuerto-internacional-la-aurora": "gua",
  "otp-bucharest-henri-coanda-international-airport": "otp",
};

/** Locations this site doesn't offer (closed, or not on the site): the locations page. */
const OTHER_LOCATIONS = [
  "advantage-toyota-of-orlando",
  "atlanta-airport-car-rental",
  "charlotte-airport-car-rental",
  "cix-aeropuerto-internacional-de-chiclayo",
  "cmn-mohammed-v-international-airport",
  "dallas-airport-car-rental",
  "double-tree-hotel-orlando-car-rental",
  "hcf",
  "iah-houston-intercontinental",
  "jax-jacksonville",
  "las-vegas-airport-car-rental",
  "las1",
  "lim-lima-international-airport",
  "monterrey-airport-car-rental",
  "msy-louis-armstrong-international-airport",
  "nashville-airport-car-rental",
  "omni-resort-champions-gate-car-rental",
  "pls-turks-and-caicos-islands",
  "pop-puerto-plata",
  "puj-punta-cana",
  "sdq-santa-domingo",
  "sdq1-santa-domingo-downtown",
  "sti-santiago-airport",
  "tampa-airport-car-rental",
  "wyndham-lake-buena-vista-florida-car-rental",
  "our-locations",
  "terms",
];

/** Car-type, deals and old booking pages, and pages whose forms lived in WordPress: the home page (search). */
const TO_HOME = [
  "all-cars",
  "all-suvs",
  "all-vans",
  "compact-car-rental",
  "compact-suv-rental",
  "economy-car-rental",
  "full-size-car-rental",
  "full-size-suv-rental",
  "full-size-van-rental",
  "intermediate-car-rental",
  "intermediate-suv-rental",
  "luxury-car-rental",
  "luxury-car-rental-old",
  "luxury-suv-rental",
  "luxury-suv-rental-old-2",
  "mini-van-rental",
  "premium-car-rental",
  "special-car",
  "special-car-rental",
  "special-suv-rental",
  "standard-car-rental",
  "standard-suv-rental",
  "our-vehicles",
  "deals",
  "search-booking",
  "reservation-booking",
  "registration-booking",
  "forgot-password",
  "contact",
  "faqs",
  "lost-and-found",
  "our-pledge",
  "maintenance-page",
  "sample-page",
  "test",
];

/** Booking look-up and cancel pages: Manage booking. */
const TO_MANAGE = ["view-booking", "myaccount-booking", "cancellation-booking"];

const both = (slug: string, destination: string, permanent = true): Redirect[] => [
  { source: `/${slug}`, destination, permanent },
  { source: `/${slug}/`, destination, permanent },
];

export const LEGACY_REDIRECTS: Redirect[] = [
  ...Object.entries(LOCATIONS).flatMap(([old, slug]) => both(old, `/en/locations/${slug}`)),
  ...OTHER_LOCATIONS.flatMap((s) => both(s, "/en/locations")),
  ...TO_HOME.flatMap((s) => both(s, "/en")),
  ...TO_MANAGE.flatMap((s) => both(s, "/en/manage")),
  ...both("privacy-policy", "/en/privacy-policy"),
  ...both("become-an-affiliate", "/en/affiliates"),
  // The blog comes back at these same addresses once its posts are imported: temporary until then.
  { source: "/blog", destination: "/en", permanent: false },
  { source: "/blog/:path*", destination: "/en", permanent: false },
];
