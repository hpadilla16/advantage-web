import "server-only";
import { after } from "next/server";

/**
 * Post-response work (consent log, emails) for something already done. If `after` can't schedule
 * it (no request scope), run it detached: such work must never turn a done booking into an error.
 */
export function afterResponse(task: () => Promise<void>): void {
  try {
    after(task);
  } catch {
    void task().catch(() => {});
  }
}
