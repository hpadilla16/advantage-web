/**
 * Search values as URL parameters. Kept free of zod so the browser bundle stays small;
 * validation lives in ./query.ts on the server.
 */

export interface SearchDefaults {
  location: string;
  returnLocation?: string;
  pickupDate: string;
  pickupTime: string;
  dropoffDate: string;
  dropoffTime: string;
  age: "21-24" | "25-29" | "30";
  residence: string;
  floridaLocal: "0" | "1";
  discountCode?: string;
}

/** Back to URL params, dropping defaults so links stay short. */
export function searchToParams(q: Partial<Record<keyof SearchDefaults | "companyNumber", string | undefined>>): URLSearchParams {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) {
    if (v === undefined || v === "") continue;
    if ((k === "age" && v === "30") || (k === "residence" && v === "US") || (k === "floridaLocal" && v === "0")) continue;
    p.set(k, String(v));
  }
  return p;
}
