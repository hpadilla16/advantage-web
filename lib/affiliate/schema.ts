import { z } from "zod";

/**
 * An affiliate inquiry: the fields of advantage.com's "Affiliate Inquiry" form, plus the company
 * name, and the number of locations as their own fields. Shared by the page and the API, so the
 * page's checks can't drift from the server's. No server-only imports here.
 */
/** Field lengths, shared with the form's maxLength so people can't type what we'd reject. */
export const AFFILIATE_MAX = { name: 80, company: 120, email: 100, phone: 25, website: 200, address: 200, state: 60, country: 60, info: 2000 } as const;

// Single-line text: no control characters (a newline in a name must not reach an email subject).
const NO_CONTROL = /^[^\p{Cc}]*$/u;
const text = (min: number, max: number) => z.string().trim().min(min).max(max).regex(NO_CONTROL);
// A count typed as text: required (an empty box is not 0), digits only, in range. Thousands
// separators are fine either way: "1,200" and, in Spanish, "1.200".
const count = (max: number) =>
  z.union([
    z.number().int(),
    z
      .string()
      // Only a separator followed by exactly three digits is a thousands separator: "2,5" stays
      // invalid rather than becoming 25.
      .transform((s) => s.trim().replace(/\s/g, "").replace(/[.,](?=\d{3}(?:\D|$))/g, ""))
      .pipe(z.string().regex(/^\d{1,7}$/))
      .transform(Number),
  ]).pipe(z.number().int().min(0).max(max));

/** "site.com", "www.site.com/x", "https://site.com:8080?a" — a web address, with a dot in the host. */
function isWebsite(v: string): boolean {
  if (!v) return true;
  try {
    const u = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(v) ? v : `https://${v}`);
    return (u.protocol === "https:" || u.protocol === "http:") && u.hostname.includes(".") && !/\s/.test(v);
  } catch {
    return false;
  }
}

export const affiliateInquirySchema = z.object({
  name: text(2, AFFILIATE_MAX.name),
  company: text(2, AFFILIATE_MAX.company),
  email: z.email().max(AFFILIATE_MAX.email),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[\d\s().-]{7,25}$/)
    .refine((p) => {
      const digits = p.replace(/\D/g, "").length;
      return digits >= 7 && digits <= 15; // E.164 allows at most 15
    }),
  website: z.string().trim().max(AFFILIATE_MAX.website).refine(isWebsite).optional(),
  fleetSize: count(100_000).refine((n) => n >= 1),
  years: count(200),
  address: text(3, AFFILIATE_MAX.address),
  state: text(1, AFFILIATE_MAX.state),
  country: text(2, AFFILIATE_MAX.country),
  airportLocations: count(500),
  localLocations: count(500),
  info: z.string().trim().max(AFFILIATE_MAX.info).optional(),
  consent: z.literal(true),
});

export type AffiliateInquiry = z.infer<typeof affiliateInquirySchema>;
export type AffiliateField = keyof AffiliateInquiry;

export const AFFILIATE_FIELDS: AffiliateField[] = [
  "name", "company", "email", "phone", "website", "fleetSize", "years",
  "address", "state", "country", "airportLocations", "localLocations", "info", "consent",
];

/** The form fields named by a validation error's paths. */
export function affiliateFieldsFromPaths(paths: (string | number)[][]): AffiliateField[] {
  const out = new Set<AffiliateField>();
  for (const p of paths) if (AFFILIATE_FIELDS.includes(p[0] as AffiliateField)) out.add(p[0] as AffiliateField);
  return AFFILIATE_FIELDS.filter((f) => out.has(f));
}
