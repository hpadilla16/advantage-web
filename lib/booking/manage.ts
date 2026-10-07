import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import type { SafeReservation } from "@/lib/domain/types";
import { nowIn } from "@/lib/geo";
import type { ReservationView } from "./manage-schema";
import type { TsdClient } from "@/lib/tsd/client";
import type { CredentialDirectory } from "@/lib/tsd/directory";
import type { RequestContext } from "@/lib/tsd/envelope";
import { TsdError } from "@/lib/tsd/errors";

/** Case-, accent- and punctuation-insensitive; keeps letters from any script. */
export function normalizeName(s: string): string {
  return s.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("en-US").replace(/[^\p{L}]/gu, "");
}

export function lastNameMatches(input: string | undefined, actual: string | undefined): boolean {
  const a = normalizeName(input ?? "");
  const b = normalizeName(actual ?? "");
  if (!a || !b) return false;
  // Compare fixed-length digests so timing doesn't reveal how much of the name matched.
  return timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());
}

const CONFIRMATION = /^[A-Z0-9-]{4,20}$/;

export type LookupResult =
  | { status: "found"; reservation: SafeReservation; locationId: string }
  /** The prefix isn't in Advantage's list: ask the customer for the pickup location. */
  | { status: "need-location" }
  /** Not found, wrong last name, or a malformed number. Deliberately indistinguishable. */
  | { status: "not-found" };

export interface LookupInput {
  confirmation: string;
  lastName: string;
  /** Only used when the confirmation prefix is unknown. */
  locationId?: string;
}

/** The lookup, plus the renter's email for server-side use (the cancellation email). */
async function findReservation(
  deps: { client: TsdClient; directory: CredentialDirectory },
  input: LookupInput,
  context?: RequestContext,
): Promise<Exclude<LookupResult, { status: "found" }> | { status: "found"; reservation: SafeReservation; locationId: string; renterEmail?: string }> {
  const confirmation = input.confirmation.trim().toUpperCase();
  if (!CONFIRMATION.test(confirmation) || !normalizeName(input.lastName)) return { status: "not-found" };
  const locationId = deps.directory.locationForConfirmation(confirmation) ?? input.locationId;
  if (!locationId) return { status: "need-location" };
  let found: { reservation: SafeReservation; renterLast?: string; renterEmail?: string };
  try {
    found = await deps.client.getReservation(confirmation, locationId, context);
  } catch (err) {
    // "No such reservation" is the customer's answer. An unrecognised rejection answers the same
    // (its live wording isn't confirmed; a different reply would reveal which numbers exist) but
    // is logged as ours. Account and network problems still surface as "unavailable".
    if (err instanceof TsdError && (err.kind === "not_found" || err.kind === "location_unavailable")) return { status: "not-found" };
    if (err instanceof TsdError && err.kind === "unknown") {
      console.error(JSON.stringify({ at: "manage", tsd: err.messageId, kind: "unknown", reason: "[lookup rejection, answered not-found]" }));
      return { status: "not-found" };
    }
    throw err;
  }
  if (!lastNameMatches(input.lastName, found.renterLast)) {
    // A counter for spotting guessing campaigns: no number, no name.
    console.warn(JSON.stringify({ at: "manage", outcome: "name_mismatch" }));
    return { status: "not-found" };
  }
  return { status: "found", reservation: found.reservation, locationId, renterEmail: found.renterEmail };
}

/** The customer-facing lookup: never the renter's email (it carries their name). */
export async function lookupReservation(
  deps: { client: TsdClient; directory: CredentialDirectory },
  input: LookupInput,
  context?: RequestContext,
): Promise<LookupResult> {
  const r = await findReservation(deps, input, context);
  if (r.status !== "found") return r;
  return { status: "found", reservation: r.reservation, locationId: r.locationId };
}

export interface ManageDeps {
  client: TsdClient;
  directory: CredentialDirectory;
  /** The location's time zone, to tell whether pick-up time has passed. */
  timeZoneFor?: (locationId: string) => Promise<string | undefined>;
  now?: () => Date;
}

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Has pick-up time passed at the location? Unknown zone: assume the earliest zone on Earth
 * (UTC+14), so we never offer a cancel after pick-up somewhere. Unknown pick-up: treated as passed.
 */
async function pickupPassed(deps: ManageDeps, r: SafeReservation, locationId: string): Promise<boolean> {
  if (!r.pickup) return true;
  const now = deps.now?.() ?? new Date();
  const zone = await deps.timeZoneFor?.(locationId).catch(() => undefined);
  if (zone) {
    const n = nowIn(zone, now);
    return `${r.pickup.date} ${r.pickup.time}` <= `${n.date} ${pad(Math.floor(n.minutes / 60))}:${pad(n.minutes % 60)}`;
  }
  return Date.parse(`${r.pickup.date}T${r.pickup.time}:00Z`) - 14 * 3600_000 <= now.getTime();
}

/**
 * Why a found, active reservation can't be cancelled online, or null if it can. Online cancel is
 * only for untouched pay-at-pickup bookings before pick-up: anything with money on file, a no-show,
 * or a pick-up time that has passed goes to the location, which applies its own policy.
 */
export async function cancelRefusal(
  deps: ManageDeps,
  r: SafeReservation,
  locationId: string,
): Promise<"already-cancelled" | "third-party" | "contact-location" | null> {
  if (r.status === "cancelled") return "already-cancelled";
  if (r.bookedThroughThirdParty) return "third-party";
  if (r.status !== "active" || r.noShow || r.paymentOnFile) return "contact-location";
  if (await pickupPassed(deps, r, locationId)) return "contact-location";
  return null;
}

export type CancelResult =
  /** `notify`: where the cancellation email goes (server-side only, never in a response). */
  | { status: "cancelled"; notify?: { email: string; locationId: string } }
  | { status: "already-cancelled" }
  /** The car has been picked up; only the location can change it now. */
  | { status: "in-progress" }
  /** A status we can't change online: the customer should contact the location. */
  | { status: "contact-location" }
  /** Booked through Expedia, Priceline or another site: cancel there. */
  | { status: "third-party" }
  | Exclude<LookupResult, { status: "found" }>;

/** Cancels only after the same checks as a lookup, and only what cancelRefusal allows. */
export async function cancelReservation(
  deps: ManageDeps,
  input: LookupInput,
  context?: RequestContext,
): Promise<CancelResult> {
  const found = await findReservation(deps, input, context);
  if (found.status !== "found") return found;
  const refusal = await cancelRefusal(deps, found.reservation, found.locationId);
  if (refusal) return { status: refusal };
  try {
    await deps.client.cancelReservation(found.reservation.confirmation, found.locationId, context);
  } catch (err) {
    if (err instanceof TsdError && err.kind === "already_cancelled") return { status: "already-cancelled" };
    if (err instanceof TsdError && err.kind === "opened_into_agreement") return { status: "in-progress" };
    throw err;
  }
  const email = found.renterEmail?.trim();
  return { status: "cancelled", notify: email ? { email, locationId: found.locationId } : undefined };
}

/** The reservation as the manage page shows it: allow-listed fields only. */
export function toView(r: SafeReservation, cancellable: boolean): ReservationView {
  const flight = [r.flight?.airline, r.flight?.number].filter(Boolean).join(" ");
  return {
    confirmation: r.confirmation,
    status: r.status,
    pickup: r.pickup,
    dropoff: r.dropoff,
    locationId: r.locationId,
    returnLocationId: r.returnLocationId,
    // Phone, and the city (only to name a location missing from lib/locations/identity).
    // The operator's company name isn't read at all (Advantage, 2026-09-29).
    operator: { phone: r.operator.phone, city: r.operator.city },
    car: r.model ?? r.className,
    classCode: r.classCode,
    driver: [r.renter.firstName, r.renter.lastInitial ? `${r.renter.lastInitial}.` : undefined].filter(Boolean).join(" ") || undefined,
    flight: flight || undefined,
    total: r.pricing?.totalCharges,
    currency: r.currency,
    thirdParty: r.bookedThroughThirdParty,
    cancellable,
  };
}
