import { z } from "zod";
import { TsdConfigError } from "./errors";

const prefixMap = z
  .string()
  .optional()
  .transform((s, ctx) => {
    if (!s) return {};
    try {
      return z.record(z.string().min(1), z.string().min(1)).parse(JSON.parse(s));
    } catch {
      ctx.addIssue({ code: "custom", message: "must be a JSON object of prefix → location id" });
      return z.NEVER;
    }
  });

const schema = z.object({
  TSD_MODE: z.enum(["mock", "live"]).default("mock"),
  TSD_ENDPOINT: z.url().default("https://weblink.tsdasp.net/requests/service.svc/"),
  TSD_SENDER_ID: z.string().optional(),
  TSD_TRADING_PARTNER: z.string().default("WEB01"),
  TSD_CUSTOMER_NUMBER: z.string().optional(),
  TSD_PASSCODE: z.string().optional(),
  TSD_CHAIN_CODE: z.string().optional(),
  TSD_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(15000),
  /** e.g. {"WMC":"MCO","WFL":"FLL"} from Advantage's prefix list */
  TSD_CONFIRMATION_PREFIXES: prefixMap,
});

export type TsdConfig = z.infer<typeof schema>;

export function readTsdConfig(env: Record<string, string | undefined> = process.env): TsdConfig {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new TsdConfigError(`Invalid TSD configuration: ${fields}`);
  }
  const c = parsed.data;
  if (c.TSD_MODE === "live") {
    const missing = (["TSD_SENDER_ID", "TSD_CUSTOMER_NUMBER", "TSD_PASSCODE"] as const).filter((k) => !c[k]);
    if (missing.length) throw new TsdConfigError(`Live TSD mode needs ${missing.join(", ")}`);
  }
  return c;
}
