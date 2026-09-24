import type { TsdCustomer } from "./envelope";

/**
 * Resolves which TSD account to use. Advantage is a chain: every affiliate location has its
 * own Customer Number + Passcode, and a reservation lives in the account that created it.
 */
export interface CredentialDirectory {
  /** The account used for chain-wide calls (REQLOC with ChainCode). */
  master(): TsdCustomer;
  /** The account that owns a location. */
  forLocation(locationId: string): Promise<TsdCustomer>;
  /** The location that issued a confirmation number, from its prefix. */
  locationForConfirmation(confirmation: string): string | undefined;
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
  ttlMs?: number;
  now?: () => number;
}

export function createDirectory(opts: DirectoryOptions): CredentialDirectory {
  const ttl = opts.ttlMs ?? 60 * 60 * 1000;
  const now = opts.now ?? Date.now;
  let cache: { at: number; map: Map<string, TsdCustomer> } | undefined;
  let loading: Promise<Map<string, TsdCustomer>> | undefined;
  // Longest prefix first, so "WFLX" wins over "WFL".
  const prefixes = Object.entries(opts.prefixes ?? {})
    .map(([p, loc]) => [p.toUpperCase(), loc] as const)
    .sort((a, b) => b[0].length - a[0].length);

  async function chain(): Promise<Map<string, TsdCustomer>> {
    if (cache && now() - cache.at < ttl) return cache.map;
    loading ??= (async () => {
      try {
        const list = await opts.loadChain!();
        const map = new Map(list.map((c) => [c.locationId.toUpperCase(), c.customer]));
        cache = { at: now(), map };
        return map;
      } finally {
        loading = undefined;
      }
    })();
    return loading;
  }

  return {
    master: () => opts.master,
    async forLocation(locationId) {
      if (!opts.loadChain) return opts.master;
      const map = await chain();
      // Fall back to the master account for a location the chain listing doesn't carry.
      return map.get(locationId.toUpperCase()) ?? opts.master;
    },
    locationForConfirmation(confirmation) {
      const c = confirmation.trim().toUpperCase();
      return prefixes.find(([p]) => c.startsWith(p))?.[1];
    },
  };
}
