import "server-only";
import { confirmationPrefixes } from "@/lib/content/locations";
import { ttlCache } from "@/lib/cache";
import type { Location, Policy, VehicleClass } from "@/lib/domain/types";
import { TsdClient, type TsdLogEvent } from "./client";
import { readTsdConfig } from "./config";
import { createDirectory, type CredentialDirectory } from "./directory";
import { MOCK_CHAIN_CODE, MOCK_MASTER } from "./mock/data";
import { createMockTsd, MOCK_PREFIXES } from "./mock/server";
import { httpTransport, type TsdTransport } from "./transport";

export interface Tsd {
  client: TsdClient;
  directory: CredentialDirectory;
  mode: "mock" | "live";
  /** Reference data, cached in memory (mapped values only, never credentials). */
  locations(): Promise<Location[]>;
  classes(locationId: string): Promise<VehicleClass[]>;
  policies(locationId: string): Promise<Policy[]>;
  cards(locationId: string): Promise<{ code: string; name: string }[]>;
}

function logEvent(e: TsdLogEvent) {
  // One structured line per call: message type, location, timing, outcome. No bodies, no PII.
  console.info(JSON.stringify({ at: "tsd", ...e }));
}

const LOCATIONS_TTL_MS = 5 * 60 * 1000;
const REFERENCE_TTL_MS = 60 * 60 * 1000;

/** Wires the client, transport and credential directory from the environment. */
export function createTsd(
  env: Record<string, string | undefined> = process.env,
  overrides: { transport?: TsdTransport } = {},
): Tsd {
  const c = readTsdConfig(env);
  const live = c.TSD_MODE === "live";
  const transport: TsdTransport = overrides.transport ?? (live
    ? httpTransport({ endpoint: c.TSD_ENDPOINT, timeoutMs: c.TSD_TIMEOUT_MS })
    : createMockTsd());
  const master = live ? { customerNumber: c.TSD_CUSTOMER_NUMBER!, passcode: c.TSD_PASSCODE! } : MOCK_MASTER;
  const chainCode = live ? c.TSD_CHAIN_CODE : MOCK_CHAIN_CODE;
  const base = {
    transport,
    senderId: live ? c.TSD_SENDER_ID! : "MOCK1",
    tradingPartner: c.TSD_TRADING_PARTNER,
    chainCode,
    log: logEvent,
  };
  // The chain listing is fetched with the master account; the directory then serves
  // each location's own account to the real client.
  const bootstrap = new TsdClient({ ...base, directory: createDirectory({ master }) });
  const directory = createDirectory({
    master,
    loadChain: chainCode ? () => bootstrap.chainCredentials() : undefined,
    prefixes: { ...confirmationPrefixes({ includeSample: !live }), ...(live ? {} : MOCK_PREFIXES) },
    onStale: (err) =>
      console.warn(JSON.stringify({ at: "tsd", warning: "chain_refresh_failed_serving_stale", detail: String(err) })),
  });
  const client = new TsdClient({ ...base, directory });

  const staleWarning = (what: string) => (key: string, err: unknown) =>
    console.warn(JSON.stringify({ at: "tsd", warning: `${what}_refresh_failed_serving_stale`, key, detail: String(err) }));
  const locations = ttlCache(() => client.listLocations(), { ttlMs: LOCATIONS_TTL_MS, onStaleError: staleWarning("locations") });
  const classes = ttlCache((id) => client.getClasses(id), { ttlMs: REFERENCE_TTL_MS, onStaleError: staleWarning("classes") });
  const policies = ttlCache((id) => client.getPolicies(id), { ttlMs: REFERENCE_TTL_MS, onStaleError: staleWarning("policies") });
  const cards = ttlCache((id) => client.getAcceptedCards(id), { ttlMs: REFERENCE_TTL_MS, onStaleError: staleWarning("cards") });

  return {
    client,
    directory,
    mode: live ? "live" : "mock",
    locations: () => locations("all"),
    classes: (id) => classes(id.toUpperCase()),
    policies: (id) => policies(id.toUpperCase()),
    cards: (id) => cards(id.toUpperCase()),
  };

}

let instance: Tsd | undefined;

/** Process-wide instance, so the credential and location caches are shared between requests. */
export function getTsd(): Tsd {
  return (instance ??= createTsd());
}
