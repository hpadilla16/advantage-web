import { z } from "zod";
import { searchQuerySchema } from "@/lib/search/query";

/**
 * The booking request, shared by the API (lib/booking/create.ts) and the booking page, so the
 * page's checks can't drift from the server's. No server-only imports here.
 */

const name = z
  .string()
  .trim()
  .min(1)
  .max(40)
  // Letters from any script, spaces, apostrophes, hyphens and periods.
  .regex(/^[\p{L}\p{M}][\p{L}\p{M} '’.-]*$/u);

export const renterSchema = z.object({
  firstName: name,
  lastName: name,
  email: z.email().max(50),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[\d\s().-]{7,25}$/)
    .refine((p) => p.replace(/\D/g, "").length >= 7),
});

export const flightSchema = z
  .string()
  .trim()
  .max(20)
  .regex(/^[A-Za-z0-9 ]*$/)
  .optional();

/** What the booking page posts. The search travels with it so the booking matches the quote. */
export const bookingRequestSchema = z.object({
  search: searchQuerySchema,
  rateId: z.string().trim().regex(/^-?\d{1,12}$/),
  classCode: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,6}$/),
  renter: renterSchema,
  flight: flightSchema,
  termsAccepted: z.literal(true),
  textUpdates: z.boolean().default(false),
  emailOffers: z.boolean().default(false),
  /** The page's language: the confirmation email is written in it. */
  lang: z.enum(["en", "es"]).default("en"),
});

export type BookingRequest = z.infer<typeof bookingRequestSchema>;

export type RenterField = keyof z.infer<typeof renterSchema> | "flight";

/** The form fields named by the API's `fields` list ("renter.email" → "email"). */
export function fieldsFromPaths(paths: string[]): RenterField[] {
  const known: RenterField[] = ["firstName", "lastName", "email", "phone", "flight"];
  const out = new Set<RenterField>();
  for (const p of paths) {
    const last = p.split(".").pop() as RenterField;
    if ((p.startsWith("renter.") || p === "flight") && known.includes(last)) out.add(last);
  }
  return [...out];
}
