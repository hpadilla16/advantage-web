import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import type { SafeReservation } from "@/lib/domain/types";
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

export async function lookupReservation(
  deps: { client: TsdClient; directory: CredentialDirectory },
  input: LookupInput,
  context?: RequestContext,
): Promise<LookupResult> {
  const confirmation = input.confirmation.trim().toUpperCase();
  if (!CONFIRMATION.test(confirmation) || !normalizeName(input.lastName)) return { status: "not-found" };
  const locationId = deps.directory.locationForConfirmation(confirmation) ?? input.locationId;
  if (!locationId) return { status: "need-location" };
  let found: { reservation: SafeReservation; renterLast?: string };
  try {
    found = await deps.client.getReservation(confirmation, locationId, context);
  } catch (err) {
    // Only a genuine "no such reservation" is the customer's answer. Account or unknown
    // errors are ours: rethrow so they surface as "unavailable", not "not found".
    if (err instanceof TsdError && err.kind === "not_found") return { status: "not-found" };
    throw err;
  }
  if (!lastNameMatches(input.lastName, found.renterLast)) return { status: "not-found" };
  return { status: "found", reservation: found.reservation, locationId };
}

export type CancelResult =
  | { status: "cancelled" }
  | { status: "already-cancelled" }
  /** The car has been picked up; only the location can change it now. */
  | { status: "in-progress" }
  /** A status we can't change online: the customer should contact the location. */
  | { status: "contact-location" }
  | Exclude<LookupResult, { status: "found" }>;

/** Cancels only after the same checks as a lookup. */
export async function cancelReservation(
  deps: { client: TsdClient; directory: CredentialDirectory },
  input: LookupInput,
  context?: RequestContext,
): Promise<CancelResult> {
  const found = await lookupReservation(deps, input, context);
  if (found.status !== "found") return found;
  if (found.reservation.status === "cancelled") return { status: "already-cancelled" };
  if (found.reservation.status !== "active") return { status: "contact-location" };
  try {
    await deps.client.cancelReservation(found.reservation.confirmation, found.locationId, context);
  } catch (err) {
    if (err instanceof TsdError && err.kind === "already_cancelled") return { status: "already-cancelled" };
    if (err instanceof TsdError && err.kind === "opened_into_agreement") return { status: "in-progress" };
    throw err;
  }
  return { status: "cancelled" };
}
