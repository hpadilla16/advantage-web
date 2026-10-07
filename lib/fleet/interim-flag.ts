/**
 * Whether classPhoto (lib/fleet/photos.ts) can still fall back to the body-type interim
 * stand-ins, which are not licensed for a public site. While true, search indexing stays off
 * whatever SITE_INDEX says (lib/seo-switch.ts). Set it to false only when every class the site
 * can show has an Advantage photo and the fallback is removed; lib/fleet/photos.test.ts fails if
 * this flag and classPhoto disagree. Imports nothing, so next.config.ts can use it.
 */
export const INTERIM_PHOTOS_SERVED = false;
