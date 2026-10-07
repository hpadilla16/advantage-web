import { z } from "zod";

/**
 * A manage-booking request: the confirmation number and the renter's last name, the same two
 * things the customer proves on every call (nothing is kept between calls). `location` only when
 * the confirmation prefix doesn't tell us the location. Shared by the API and the page.
 */
export const manageRequestSchema = z.object({
  confirmation: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{4,20}$/),
  lastName: z.string().trim().min(1).max(40),
  location: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,20}$/)
    .optional(),
  /** The page's language: a cancellation email is written in it. */
  lang: z.enum(["en", "es"]).optional(),
});

export type ManageRequest = z.infer<typeof manageRequestSchema>;

/** What the page shows for a reservation: the safe fields, nothing about payment or identity. */
export interface ReservationView {
  confirmation: string;
  status: "active" | "cancelled" | "other";
  pickup?: { date: string; time: string };
  dropoff?: { date: string; time: string };
  locationId?: string;
  returnLocationId?: string;
  operator: { phone?: string; city?: string };
  car?: string;
  classCode?: string;
  driver?: string;
  flight?: string;
  /** TSD's estimated total, paid at pickup. */
  total?: number;
  currency?: string;
  /** Booked through Expedia, Priceline or another site: changes go through them. */
  thirdParty: boolean;
  /** The server's cancelRefusal found nothing against an online cancel. */
  cancellable: boolean;
}

export type LookupResponse =
  | { status: "found"; reservation: ReservationView }
  | { status: "need-location" }
  | { status: "not-found" };

export type CancelResponse = {
  status: "cancelled" | "already-cancelled" | "in-progress" | "contact-location" | "third-party" | "need-location" | "not-found";
};
