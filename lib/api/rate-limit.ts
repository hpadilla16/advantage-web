/**
 * A small fixed-window limiter, per server instance. It's a second line behind BotID and
 * Vercel's firewall, not a guarantee: serverless instances don't share it.
 */
const windows = new Map<string, { count: number; resetAt: number }>();
const MAX_KEYS = 5000;

/** True when the request may go ahead; false once `key` has used `limit` in the window. */
export function allow(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
  const w = windows.get(key);
  if (!w || w.resetAt <= now) {
    if (windows.size >= MAX_KEYS) {
      for (const [k, v] of windows) if (v.resetAt <= now) windows.delete(k);
      // Still full of live windows: drop the oldest entries rather than grow without bound.
      if (windows.size >= MAX_KEYS) for (const k of [...windows.keys()].slice(0, MAX_KEYS / 10)) windows.delete(k);
    }
    windows.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (w.count >= limit) return false;
  w.count++;
  return true;
}

/** For tests. */
export function resetRateLimits() {
  windows.clear();
}
