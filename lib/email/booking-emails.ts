import "server-only";
import type { BookingRequest } from "@/lib/booking/schema";
import { locationContent } from "@/lib/content/locations";
import type { Location } from "@/lib/domain/types";
import { classPhoto } from "@/lib/fleet/photos";
import { pickupKind } from "@/lib/locations/pickup";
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
  if (!emailConfigured()) return;
  try {
    const lang: EmailLang = req.lang ?? "en";
    const locationId = req.search.location;
    const [booked, l] = await Promise.all([
      tsd.client.getReservation(confirmation, locationId).catch(() => undefined),
      findLocation(tsd, locationId),
    ]);
    const r = booked?.reservation;
    const classCode = r?.classCode ?? req.classCode;
    // Only a licensed class photo goes in an email (not an interim stand-in).
    const photo = classPhoto(classCode, l?.address.country);
    const content = locationContent(locationId, { includeSample: tsd.mode === "mock", lang });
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
        directions: content?.directions,
      },
      pickup: r?.pickup ?? { date: req.search.pickupDate, time: req.search.pickupTime },
      dropoff: r?.dropoff ?? { date: req.search.dropoffDate, time: req.search.dropoffTime },
      car: {
        name: r?.model,
        classLabel: [r?.className, classCode].filter(Boolean).join(" · ") || undefined,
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
    await sendEmail({ to: req.renter.email, ...email, idempotencyKey: `booking-confirmation:${confirmation}`, kind: "booking-confirmation" });
  } catch {
    console.error(JSON.stringify({ at: "email", kind: "booking-confirmation", outcome: "error" }));
  }
}

/** The cancellation notice, to the address on the booking. */
export async function sendCancellationNotice(
  tsd: Tsd,
  c: { confirmation: string; email: string; locationId: string; lang: EmailLang },
): Promise<void> {
  if (!emailConfigured()) return;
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
    await sendEmail({ to: c.email, ...email, idempotencyKey: `booking-cancellation:${c.confirmation}`, kind: "booking-cancellation" });
  } catch {
    console.error(JSON.stringify({ at: "email", kind: "booking-cancellation", outcome: "error" }));
  }
}
