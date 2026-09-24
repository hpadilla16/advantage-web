import { NextResponse } from "next/server";
import { failure } from "@/lib/api/respond";
import { getTsd } from "@/lib/tsd";

export const dynamic = "force-dynamic";

/** Active locations for the search box and location pages. */
export async function GET() {
  try {
    const locations = await getTsd().client.listLocations();
    return NextResponse.json(
      { locations: locations.filter((l) => l.status === "active") },
      { headers: { "Cache-Control": "public, max-age=0, s-maxage=300, stale-while-revalidate=3600" } },
    );
  } catch (err) {
    return failure(err);
  }
}
