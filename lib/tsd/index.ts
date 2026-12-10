import "server-only";
import { confirmationPrefixes } from "@/lib/content/locations";
import { ttlCache } from "@/lib/cache";
import type { Location, OptionalService, Policy, VehicleClass } from "@/lib/domain/types";
import { withUniqueSlugs } from "@/lib/locations/find";
import { ADVANTAGE_ACTIVE } from "@/lib/locations/active";
import { ALWAYS_HIDDEN, isKnownLocation } from "@/lib/locations/identity";
import { nowIn, timeZoneOf } from "@/lib/geo";
import { openWithin } from "@/lib/hours";
import { TsdClient, type TsdLogEvent } from "./client";
import { readTsdConfig } from "./config";
import { createDirectory, type CredentialDirectory } from "./directory";
import { MOCK_CHAIN_CODE, MOCK_MASTER } from "./mock/data";
import { createMockTsd, MOCK_PREFIXES } from "./mock/server";
import { httpTransport, type TsdTransport } from "./transport";
import { webCompanyDirectory } from "./web-company";

export interface Tsd {
  client: TsdClient;
  directory: CredentialDirectory;
  mode: "mock" | "live";
  /** Reference data, cached in memory (mapped values only, never credentials). */
  locations(): Promise<Location[]>;
  /** Includes offices taken offline through their website company number. */
  locationsForManage(): Promise<Location[]>;
  classes(locationId: string): Promise<VehicleClass[]>;
  policies(locationId: string): Promise<Policy[]>;
  cards(locationId: string): Promise<{ code: string; name: string }[]>;
  /** The location's optional services (REQEXT), e.g. its underage-driver fee. */
  extras(locationId: string): Promise<OptionalService[]>;
}

function logEvent(e: TsdLogEvent) {
  // One structured line per call: message type, location, timing, outcome. No bodies, no PII.
  console.info(JSON.stringify({ at: "tsd", ...e }));
}

const LOCATIONS_TTL_MS = 5 * 60 * 1000;
/** A location is offered when TSD shows it open on some day in this window. */
export const OPEN_WITHIN_DAYS = 60;

/**
 * The locations the site offers. TSD keeps closed affiliate accounts Active; Advantage closes a
 * location by removing its hours (or ending its season), so "open soon" is the real signal. With
 * `allowed` (live: Advantage's active list, lib/locations/active.ts) nothing else ever shows.
 */
export function offeredLocations(
  all: Location[],
  now = new Date(),
  hidden: ReadonlySet<string> = new Set(),
  allowed?: ReadonlySet<string>,
): Location[] {
  return all.filter((l) => {
    const id = l.id.toUpperCase();
    if (l.status !== "active" || hidden.has(id) || (allowed && !allowed.has(id))) return false;
    const today = nowIn(timeZoneOf({ ...l.address, utcOffsetMinutes: l.utcOffsetMinutes }), now).date;
    return openWithin({ hours: l.hours, allDay: l.pickup24h }, today, OPEN_WITHIN_DAYS);
  });
}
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
    companyNumber: live ? c.TSD_COMPANY_NUMBER?.trim() || "ADWEB" : undefined,
    log: logEvent,
  };
  // The chain listing is fetched with the master account; the directory then serves
  // each location's own account to the real client.
  const bootstrap = new TsdClient({ ...base, directory: createDirectory({ master }) });
  const directory: CredentialDirectory = createDirectory({
    master,
    loadChain: chainCode ? () => bootstrap.chainCredentials() : undefined,
    prefixes: { ...confirmationPrefixes({ includeSample: !live }), ...(live ? {} : MOCK_PREFIXES) },
    // The live website needs both open hours and an accepted website company number.
    allow: async (id, fresh) => {
      const location = (await locations("all")).find((l) => l.id === id);
      return !!location && (!live || await webCompany.allows(location, fresh));
    },
    onStale: (err) =>
      console.warn(JSON.stringify({ at: "tsd", warning: "chain_refresh_failed_serving_stale", detail: String(err) })),
  });
  const webCompany = webCompanyDirectory((query) => client.acceptsWebCompany(query), LOCATIONS_TTL_MS);
  const client: TsdClient = new TsdClient({ ...base, directory, onWebCompanyRejected: webCompany.rejected });

  const staleWarning = (what: string) => (key: string, err: unknown) =>
    console.warn(JSON.stringify({ at: "tsd", warning: `${what}_refresh_failed_serving_stale`, key, detail: String(err) }));
  const hidden = new Set([...(c.TSD_HIDDEN_LOCATIONS ?? "").split(",").map((s) => s.trim().toUpperCase()).filter(Boolean), ...ALWAYS_HIDDEN]);
  const locations = ttlCache(
    async () => {
      const all = await client.listLocations();
      // Slugs are fixed over TSD's full list, so a location's URL doesn't change as others open or close.
      // Live: only Advantage's active list (the mock's sample IDs aren't on it).
      const offered = offeredLocations(withUniqueSlugs(all), new Date(), hidden, live ? ADVANTAGE_ACTIVE : undefined);
      // TSD answered but nothing looks open: more likely a bad response than every location
      // closing at once. Fail the refresh so the last good list keeps being served.
      if (all.length > 0 && offered.length === 0) throw new Error("TSD location list has no open locations");
      const ids = new Set(offered.map((l) => l.id));
      // unmapped: offered but not in lib/locations/identity, so shown under a guessed name/code.
      const unmapped = offered.filter((l) => !isKnownLocation(l.id)).map((l) => l.id);
      // missingFromTsd: on Advantage's active list but not in TSD's chain at all (typo, rename).
      const inTsd = new Set(all.map((l) => l.id.toUpperCase()));
      const missingFromTsd = live ? [...ADVANTAGE_ACTIVE].filter((id) => !inTsd.has(id)) : [];
      console.info(JSON.stringify({ at: "tsd", locations: { listed: all.length, offered: offered.length, notOffered: all.filter((l) => !ids.has(l.id)).map((l) => l.id), unmapped, missingFromTsd } }));
      return offered;
    },
    { ttlMs: LOCATIONS_TTL_MS, onStaleError: staleWarning("locations") },
  );
  const classes = ttlCache((id) => client.getClasses(id), { ttlMs: REFERENCE_TTL_MS, onStaleError: staleWarning("classes") });
  const policies = ttlCache((id) => client.getPolicies(id), { ttlMs: REFERENCE_TTL_MS, onStaleError: staleWarning("policies") });
  const cards = ttlCache((id) => client.getAcceptedCards(id), { ttlMs: REFERENCE_TTL_MS, onStaleError: staleWarning("cards") });
  const extras = ttlCache((id) => client.getOptionalServices(id), { ttlMs: REFERENCE_TTL_MS, onStaleError: staleWarning("extras") });

  return {
    client,
    directory,
    mode: live ? "live" : "mock",
    locations: async () => {
      const open = await locations("all");
      return live ? webCompany.listed(open) : open;
    },
    locationsForManage: () => locations("all"),
    classes: (id) => classes(id.toUpperCase()),
    policies: (id) => policies(id.toUpperCase()),
    cards: (id) => cards(id.toUpperCase()),
    extras: (id) => extras(id.toUpperCase()),
  };

}

let instance: Tsd | undefined;

/** Process-wide instance, so the credential and location caches are shared between requests. */
export function getTsd(): Tsd {
  return (instance ??= createTsd());
}
