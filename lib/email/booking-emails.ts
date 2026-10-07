import "server-only";
import type { BookingRequest } from "@/lib/booking/schema";
import { locationContent } from "@/lib/content/locations";
import type { Location } from "@/lib/domain/types";
import { classPhoto } from "@/lib/fleet/photos";
import { pickupKind } from "@/lib/locations/pickup";
import { policiesFor } from "@/lib/policies";
import { SITE_URL } from "@/lib/seo";
import type { Tsd } from "@/lib/tsd";
import { emailConfigured, sendEmail } from "./resend";
import { cancellationEmail, confirmationEmail, type EmailLang } from "./templates";

/**
 * The booking emails (Advantage approved the design 2026-10-07), sent after the response and
 * only when Resend is configured. Nothing here can fail a booking or a cancellation: every error
 * is logged (without the customer's details) and swallowed.
 */

const PHONE = "1-800-777-5500";

/**
 * Not on the mock TSD (previews, tests) unless EMAIL_IN_MOCK=on: mock bookings aren't real, their
 * numbers could match a real booking's idempotency key, and they'd email real inboxes.
 */
function enabledFor(tsd: Tsd): boolean {
  return emailConfigured() && (tsd.mode !== "mock" || process.env.EMAIL_IN_MOCK === "on");
}

/** The location's own pickup instructions as TSD has them (its Shuttle or Pickup policy). */
const PICKUP_POLICIES = ["SHUTTLE", "AIRPORT PICKUP", "PICKUP/DROP"];

/** ACRISS: the third letter is the transmission (A, B, D automatic; M, N, C manual). */
function automatic(code: string): boolean | undefined {
  const c = code[2]?.toUpperCase();
  return c && "ABD".includes(c) ? true : c && "MNC".includes(c) ? false : undefined;
}
const PRIVACY = "https://advantage.com/privacy-policy/";
const logoUrl = () => `${SITE_URL}/brand/email-logo.png`;

function address(l: Location): string | undefined {
  const a = l.address;
  return [a.line1, a.city, [a.state, a.postalCode].filter(Boolean).join(" ")].filter(Boolean).join(", ") || undefined;
}

async function findLocation(tsd: Tsd, id: string): Promise<Location | undefined> {
  return (await tsd.locations().catch(() => [])).find((l) => l.id === id);
}

/** The confirmation, from TSD's own record of the booking (its total and car), else the request. */
export async function sendBookingConfirmation(tsd: Tsd, req: BookingRequest, confirmation: string): Promise<void> {
  if (!enabledFor(tsd)) return;
  try {
    const lang: EmailLang = req.lang ?? "en";
    const locationId = req.search.location;
    const [booked, l, policies, classes] = await Promise.all([
      tsd.client.getReservation(confirmation, locationId).catch(() => undefined),
      findLocation(tsd, locationId),
      tsd.policies(locationId).catch(() => []),
      tsd.classes(locationId).catch(() => []),
    ]);
    const r = booked?.reservation;
    const classCode = r?.classCode ?? req.classCode;
    // Only a licensed class photo goes in an email (not an interim stand-in).
    const photo = classPhoto(classCode, l?.address.country);
    const content = locationContent(locationId, { includeSample: tsd.mode === "mock", lang });
    const pickupPolicy = policiesFor(policies, lang, l?.phone).find((p) => PICKUP_POLICIES.includes(p.type.toUpperCase()));
    const slug = l?.slug;
    const email = confirmationEmail({
      lang,
      confirmation,
      firstName: req.renter.firstName,
      location: {
        name: l ? `${l.names[lang]}${l.code ? ` (${l.code})` : ""}` : locationId,
        address: l ? address(l) : undefined,
        phone: l?.phone ?? PHONE,
        pickup: l ? pickupKind(l) : "shuttle",
        // The location's sheet first, else its own Shuttle/Pickup policy in TSD, else a generic line.
        directions: content?.directions ?? pickupPolicy?.text,
      },
      pickup: r?.pickup ?? { date: req.search.pickupDate, time: req.search.pickupTime },
      dropoff: r?.dropoff ?? { date: req.search.dropoffDate, time: req.search.dropoffTime },
      car: {
        name: r?.model,
        className: r?.className,
        classCode,
        seats: classes.find((c) => c.code === classCode)?.passengers,
        automatic: automatic(classCode),
        photoUrl: photo?.kind === "class" ? `${SITE_URL}${photo.src}` : undefined,
      },
      total: r?.pricing?.totalCharges !== undefined && r.currency ? { amount: r.pricing.totalCharges, currency: r.currency } : undefined,
      links: {
        manage: `${SITE_URL}/${lang}/manage`,
        terms: slug ? `${SITE_URL}/${lang}/locations/${slug}/policies` : `${SITE_URL}/${lang}/locations`,
        site: SITE_URL,
        privacy: PRIVACY,
      },
      logoUrl: logoUrl(),
    });
    await sendEmail({ to: req.renter.email, ...email, idempotencyKey: `booking-confirmation:${confirmation}`, kind: "booking-confirmation", ref: confirmation });
  } catch {
    console.error(JSON.stringify({ at: "email", kind: "booking-confirmation", ref: confirmation, outcome: "error" }));
  }
}

/** The cancellation notice, to the address on the booking. */
export async function sendCancellationNotice(
  tsd: Tsd,
  c: { confirmation: string; email: string; locationId: string; lang: EmailLang },
): Promise<void> {
  if (!enabledFor(tsd)) return;
  try {
    const l = await findLocation(tsd, c.locationId);
    const email = cancellationEmail({
      lang: c.lang,
      confirmation: c.confirmation,
      locationName: l?.names[c.lang] ?? c.locationId,
      phone: l?.phone ?? PHONE,
      links: { book: `${SITE_URL}/${c.lang}`, site: SITE_URL, privacy: PRIVACY },
      logoUrl: logoUrl(),
    });
    await sendEmail({ to: c.email, ...email, idempotencyKey: `booking-cancellation:${c.confirmation}`, kind: "booking-cancellation", ref: c.confirmation });
  } catch {
    console.error(JSON.stringify({ at: "email", kind: "booking-cancellation", ref: c.confirmation, outcome: "error" }));
  }
}
