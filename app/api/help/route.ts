import { NextResponse, type NextRequest } from "next/server";
import { failure } from "@/lib/api/respond";
import { helpFor } from "@/lib/help";
import { isLocale } from "@/lib/i18n";

export const dynamic = "force-dynamic";

/** The Help drawer's location picker and, with ?location=, that location's answers. */
export async function GET(req: NextRequest) {
  const lang = req.nextUrl.searchParams.get("lang") ?? "en";
  const code = req.nextUrl.searchParams.get("location") ?? undefined;
  if (!isLocale(lang) || (code !== undefined && !/^[A-Za-z0-9-]{2,30}$/.test(code))) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  try {
    const data = await helpFor(lang, code);
    // Never let the CDN hold on to an outage: an empty list or unloadable answers are retried.
    const failed = data.locations.length === 0 || data.answers === null;
    return NextResponse.json(data, {
      headers: { "Cache-Control": failed ? "no-store" : "public, max-age=0, s-maxage=300, stale-while-revalidate=3600" },
    });
  } catch (err) {
    return failure(err);
  }
}
