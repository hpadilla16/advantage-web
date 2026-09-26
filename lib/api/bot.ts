import "server-only";
import { checkBotId } from "botid/server";

export type BotVerdict = "human" | "bot" | "unavailable";

/**
 * Vercel BotID for a protected route (the browser side is declared in instrumentation-client.ts).
 * Off Vercel (local `next dev`/`next start`, tests) there is nothing to ask, so it passes: those
 * builds run on mock TSD. On Vercel a failed check refuses the request rather than letting an
 * unverified booking through.
 */
export async function botCheck(env: Record<string, string | undefined> = process.env): Promise<BotVerdict> {
  if (!env.VERCEL) return "human";
  try {
    const v = await checkBotId();
    return v.isBot ? "bot" : "human";
  } catch (err) {
    console.error(JSON.stringify({ at: "botid", error: "check_failed", detail: err instanceof Error ? err.message : String(err) }));
    return "unavailable";
  }
}
