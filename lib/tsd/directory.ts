import "server-only";
import type { TsdCustomer } from "./envelope";
import { TsdError } from "./errors";

/**
 * Resolves which TSD account to use. Advantage is a chain: every affiliate location has its
 * own Customer Number + Passcode, and a reservation lives in the account that created it.
 */
export interface CredentialDirectory {
  /** The account used for chain-wide calls (REQLOC with ChainCode). */
  master(): TsdCustomer;
  /** The account that owns a location. Throws (kind "location_unavailable") for a location the chain doesn't list. */
  forLocation(locationId: string): Promise<TsdCustomer>;
  /** The location that issued a confirmation number, from its prefix. */
  locationForConfirmation(confirmation: string): string | undefined;
  /** Whether the site offers the location for new business (search, quote, booking). */
  allows(locationId: string, fresh?: boolean): Promise<boolean>;
}

export interface ChainLocationCredential {
  locationId: string;
  customer: TsdCustomer;
}

export interface DirectoryOptions {
  master: TsdCustomer;
  /** Loads every chain location's own account (REQLOC with ChainCode). Omit for a single-account setup. */
  loadChain?: () => Promise<ChainLocationCredential[]>;
  /** Confirmation prefix → location id, from Advantage's prefix list. */
  prefixes?: Record<string, string>;
  /**
   * Locations the site offers for new business: those open in TSD's hours. TSD keeps closed
   * affiliate accounts Active, so an account in the chain isn't necessarily a location
   * Advantage offers. Existing reservations still resolve through the chain, so a booking at
   * a location that later closes can be looked up and cancelled.
   */
  allow?: (locationId: string, fresh?: boolean) => boolean | Promise<boolean>;
  ttlMs?: number;
  /** Minimum gap between refreshes triggered by an unknown location. */
  missRefreshMs?: number;
  now?: () => number;
  onStale?: (err: unknown) => void;
}

export function createDirectory(opts: DirectoryOptions): CredentialDirectory {
  const ttl = opts.ttlMs ?? 60 * 60 * 1000;
  const missGap = opts.missRefreshMs ?? 60 * 1000;
  const now = opts.now ?? Date.now;
  let cache: { at: number; map: Map<string, TsdCustomer> } | undefined;
  let lastAttempt = Number.NEGATIVE_INFINITY;
  let loading: Promise<Map<string, TsdCustomer>> | undefined;
  // Longest prefix first, so "WFLX" wins over "WFL".
  const prefixes = Object.entries(opts.prefixes ?? {})
    .map(([p, loc]) => [p.toUpperCase(), loc] as const)
    .sort((a, b) => b[0].length - a[0].length);

  function refresh(): Promise<Map<string, TsdCustomer>> {
    loading ??= (async () => {
      lastAttempt = now();
      try {
        const list = await opts.loadChain!();
        const map = new Map(list.map((c) => [c.locationId.toUpperCase(), c.customer]));
        cache = { at: now(), map };
        return map;
      } catch (err) {
        // Keep serving the last good list: those credentials are still valid. Back off so
        // an outage doesn't make every request wait on another failing refresh.
        if (cache) {
          opts.onStale?.(err);
          cache = { at: now() - ttl + missGap, map: cache.map };
          return cache.map;
        }
        throw err;
      } finally {
        loading = undefined;
      }
    })();
    return loading;
  }

  async function chain(): Promise<Map<string, TsdCustomer>> {
    return cache && now() - cache.at < ttl ? cache.map : refresh();
  }

  return {
    master: () => opts.master,
    async forLocation(locationId) {
      // Single-account setup: the master account is the only account.
      if (!opts.loadChain) return opts.master;
      const id = locationId.toUpperCase();
      let found = (await chain()).get(id);
      // A new affiliate may have joined since the last load: refresh once (rate-limited).
      if (!found && cache && now() - lastAttempt >= missGap) found = (await refresh()).get(id);
      // Never fall back to the master account: a booking made under the wrong account
      // lands in the wrong affiliate's system.
      if (!found) throw new TsdError("DIRECTORY", "CAR COMPANY NOT AT LOCATION");
      return found;
    },
    allows: async (locationId, fresh) => !opts.allow || (await opts.allow(locationId.toUpperCase(), fresh)),
    locationForConfirmation(confirmation) {
      const c = confirmation.trim().toUpperCase();
      return prefixes.find(([p]) => c.startsWith(p))?.[1];
    },
  };
}
