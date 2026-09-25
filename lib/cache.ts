/**
 * A small in-memory cache for TSD reference data (locations, classes, policies, cards).
 *
 * - Fresh values are served from memory.
 * - A stale value is served immediately while one background refresh runs.
 * - If a refresh fails, the last good value keeps being served and retries wait a cooldown,
 *   so a TSD outage doesn't make every page wait on another failing call.
 * - With no value yet, the caller waits for the load; failures are not cached.
 *
 * Holds mapped data only: never raw TSD responses (a chain REQLOC carries passcodes).
 */
export interface CacheOptions {
  ttlMs: number;
  failCooldownMs?: number;
  now?: () => number;
  onStaleError?: (key: string, err: unknown) => void;
}

interface Entry<V> {
  value?: V;
  at: number;
  retryAfter: number;
  pending?: Promise<V>;
}

export function ttlCache<V>(load: (key: string) => Promise<V>, opts: CacheOptions): (key: string) => Promise<V> {
  const entries = new Map<string, Entry<V>>();
  const now = opts.now ?? Date.now;
  const cooldown = opts.failCooldownMs ?? 30_000;

  function refresh(key: string, e: Entry<V>): Promise<V> {
    e.pending ??= load(key)
      .then((value) => {
        e.value = value;
        e.at = now();
        e.retryAfter = 0;
        return value;
      })
      .catch((err) => {
        e.retryAfter = now() + cooldown;
        if (e.value !== undefined) {
          opts.onStaleError?.(key, err);
          return e.value;
        }
        throw err;
      })
      .finally(() => {
        e.pending = undefined;
      });
    return e.pending;
  }

  return (key) => {
    let e = entries.get(key);
    if (!e) {
      e = { at: 0, retryAfter: 0 };
      entries.set(key, e);
    }
    if (e.value === undefined) {
      // Cold start during an outage: don't make every request wait on another failing load.
      if (!e.pending && now() < e.retryAfter) return Promise.reject(new Error(`cache: ${key} unavailable (cooling down)`));
      return e.pending ?? refresh(key, e);
    }
    const stale = now() - e.at >= opts.ttlMs;
    if (stale && now() >= e.retryAfter && !e.pending) void refresh(key, e).catch(() => {});
    return Promise.resolve(e.value);
  };
}
