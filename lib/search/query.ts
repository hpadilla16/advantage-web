import { z } from "zod";
import type { LocalDateTime } from "@/lib/domain/time";
import { isLocalDateTime } from "@/lib/tsd/dates";

const code = z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,20}$/);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const time = z.string().regex(/^\d{2}:\d{2}$/);
const shortCode = (max: number) => z.string().trim().max(max).regex(/^[\w-]*$/).optional();

/** A search as it appears in the URL (results page) or the API query string. */
export const searchQuerySchema = z
  .object({
    location: code,
    returnLocation: code.optional(),
    pickupDate: date,
    pickupTime: time,
    dropoffDate: date,
    dropoffTime: time,
    discountCode: shortCode(10),
    companyNumber: shortCode(20),
    /** Driver age band: "21-24", "25-29" or "30". */
    age: z.enum(["21-24", "25-29", "30"]).default("30"),
    /** Country of residence (ISO-2) or OTHER. */
    residence: z.string().trim().toUpperCase().regex(/^([A-Z]{2}|OTHER)$/).default("US"),
    /** "1" when the driver lives in Florida or has a Florida license. */
    floridaLocal: z.enum(["0", "1"]).default("0"),
  })
  .refine((q) => isLocalDateTime({ date: q.pickupDate, time: q.pickupTime }), { path: ["pickupDate"] })
  .refine((q) => isLocalDateTime({ date: q.dropoffDate, time: q.dropoffTime }), { path: ["dropoffDate"] })
  .refine((q) => `${q.dropoffDate}T${q.dropoffTime}` > `${q.pickupDate}T${q.pickupTime}`, { path: ["dropoffDate"] });

export type SearchQuery = z.infer<typeof searchQuerySchema>;

export function parseSearch(params: Record<string, string | string[] | undefined> | URLSearchParams) {
  const flat: Record<string, string> = {};
  const entries = params instanceof URLSearchParams ? params.entries() : Object.entries(params);
  for (const [k, v] of entries) {
    const value = Array.isArray(v) ? v[0] : v;
    if (value !== undefined && value !== "") flat[k] = value;
  }
  return searchQuerySchema.safeParse(flat);
}

export function pickupOf(q: SearchQuery): LocalDateTime {
  return { date: q.pickupDate, time: q.pickupTime };
}

export function dropoffOf(q: SearchQuery): LocalDateTime {
  return { date: q.dropoffDate, time: q.dropoffTime };
}

/** Back to URL params, dropping defaults so links stay short. */
export function searchToParams(q: Partial<SearchQuery>): URLSearchParams {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) {
    if (v === undefined || v === "") continue;
    if ((k === "age" && v === "30") || (k === "residence" && v === "US") || (k === "floridaLocal" && v === "0")) continue;
    p.set(k, String(v));
  }
  return p;
}
