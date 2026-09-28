import { z } from "zod";

/**
 * An affiliate inquiry: the fields of advantage.com's "Affiliate Inquiry" form, plus the company
 * name, and the number of locations as their own fields. Shared by the page and the API, so the
 * page's checks can't drift from the server's. No server-only imports here.
 */
const text = (min: number, max: number) => z.string().trim().min(min).max(max);
// A count typed as text: required (an empty box is not 0), whole, within range.
const count = (max: number) =>
  z.preprocess((v) => (typeof v === "string" && !v.trim() ? undefined : v), z.coerce.number().int().min(0).max(max));

export const affiliateInquirySchema = z.object({
  name: text(2, 80),
  company: text(2, 120),
  email: z.email().max(100),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[\d\s().-]{7,25}$/)
    .refine((p) => p.replace(/\D/g, "").length >= 7),
  website: z
    .string()
    .trim()
    .max(200)
    .regex(/^$|^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/i)
    .optional(),
  fleetSize: count(100_000).refine((n) => n >= 1),
  years: count(200),
  address: text(3, 200),
  state: text(1, 60),
  country: text(2, 60),
  airportLocations: count(500),
  localLocations: count(500),
  info: z.string().trim().max(2000).optional(),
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
