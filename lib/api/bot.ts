import "server-only";
import { checkBotId } from "botid/server";

export type BotVerdict = "human" | "bot" | "unavailable";

/**
 * Vercel BotID for a protected route (the browser side is declared in instrumentation-client.ts).
 * Off Vercel there is nothing to ask: mock builds (local, tests) pass, but live TSD refuses, so a
 * real booking is never made without the check. On Vercel a failed check also refuses.
 */
export async function botCheck(env: Record<string, string | undefined> = process.env): Promise<BotVerdict> {
  if (!env.VERCEL) return env.TSD_MODE === "live" ? "unavailable" : "human";
  try {
    const v = await checkBotId();
    return v.isBot ? "bot" : "human";
  } catch (err) {
    console.error(JSON.stringify({ at: "botid", error: "check_failed", detail: err instanceof Error ? err.message : String(err) }));
    return "unavailable";
  }
}
