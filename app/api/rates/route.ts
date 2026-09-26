import { NextResponse, type NextRequest } from "next/server";
import { botCheck } from "@/lib/api/bot";
import { badRequest, requestContext } from "@/lib/api/respond";
import { isLocale } from "@/lib/i18n";
import { parseSearch } from "@/lib/search/query";
import { searchResults } from "@/lib/search/results";

export const dynamic = "force-dynamic";

/**
 * Search as JSON: the same offers (and estimates) the results page shows. Every call is a live
 * TSD search, so it's behind BotID: scripts scraping Advantage's rates get a 403.
 */
export async function GET(req: NextRequest) {
  const bot = await botCheck();
  if (bot !== "human") return NextResponse.json({ error: bot }, { status: bot === "bot" ? 403 : 503 });
  const parsed = parseSearch(req.nextUrl.searchParams);
  if (!parsed.success) return badRequest(parsed.error);
  const lang = req.nextUrl.searchParams.get("lang") ?? "en";
  const outcome = await searchResults(parsed.data, isLocale(lang) ? lang : "en", requestContext(req));
  if (!outcome.ok) {
    const ours = outcome.error === "unavailable";
    return NextResponse.json(
      { error: outcome.error === "unknown-location" ? "location_unavailable" : outcome.error },
      { status: ours ? 503 : 422 },
    );
  }
  return NextResponse.json(
    { currency: outcome.currency, rules: outcome.rules, chargesKnown: outcome.chargesKnown, offers: outcome.offers },
    { headers: { "Cache-Control": "no-store" } },
  );
}
