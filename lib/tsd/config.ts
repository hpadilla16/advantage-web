import "server-only";
import { z } from "zod";
import { TsdConfigError } from "./errors";

const schema = z.object({
  TSD_MODE: z.enum(["mock", "live"]).optional(),
  TSD_ENDPOINT: z
    .url()
    .refine((u) => u.startsWith("https://"), "must be https")
    .default("https://advantage-rates-production.up.railway.app/requests/service.svc/"),
  TSD_SENDER_ID: z.string().optional(),
  TSD_TRADING_PARTNER: z.string().default("WEB01"),
  TSD_CUSTOMER_NUMBER: z.string().optional(),
  TSD_PASSCODE: z.string().optional(),
  TSD_CHAIN_CODE: z.string().optional(),
  /**
   * Advantage's company number (ADWEB), sent with rate searches and quotes unless the customer
   * entered their own. Not sent on bookings until Advantage confirms: per the spec, a
   * CompanyNumber on ADDREZ may mark a split-bill reservation.
   */
  TSD_COMPANY_NUMBER: z.string().max(20).optional(),
  /**
   * Comma-separated location ids kept off the site even while TSD shows them open, e.g. a
   * seasonal location Advantage has closed for good but whose hours are still in TSD.
   */
  TSD_HIDDEN_LOCATIONS: z.string().optional(),
  /** "true" only for a setup where one TSD account really owns every location. */
  TSD_SINGLE_ACCOUNT: z.enum(["true", "false"]).optional(),
  TSD_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(15000),
  VERCEL_ENV: z.string().optional(),
});

export type TsdConfig = Omit<z.infer<typeof schema>, "TSD_MODE"> & { TSD_MODE: "mock" | "live" };

export function readTsdConfig(env: Record<string, string | undefined> = process.env): TsdConfig {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new TsdConfigError(`Invalid TSD configuration: ${fields}`);
  }
  const c = parsed.data;
  // Production must say which it is: silently serving mock inventory would hand out fake bookings.
  if (!c.TSD_MODE && c.VERCEL_ENV === "production") {
    throw new TsdConfigError("TSD_MODE must be set explicitly in production");
  }
  const mode = c.TSD_MODE ?? "mock";
  if (mode === "live") {
    const missing = (["TSD_SENDER_ID", "TSD_CUSTOMER_NUMBER", "TSD_PASSCODE"] as const).filter((k) => !c[k]);
    if (missing.length) throw new TsdConfigError(`Live TSD mode needs ${missing.join(", ")}`);
    // Without a chain code every location would use the master account. Advantage is a chain
    // of affiliates, so that must be an explicit choice, never the result of a missing variable.
    if (!c.TSD_CHAIN_CODE && c.TSD_SINGLE_ACCOUNT !== "true") {
      throw new TsdConfigError("Live TSD mode needs TSD_CHAIN_CODE (or TSD_SINGLE_ACCOUNT=true)");
    }
  }
  return { ...c, TSD_MODE: mode };
}
