import { NextResponse } from "next/server";
import { failure } from "@/lib/api/respond";
import type { Location } from "@/lib/domain/types";
import { getTsd } from "@/lib/tsd";

export const dynamic = "force-dynamic";

/**
 * What anyone may see about a location: named fields only, so free text TSD holds for staff
 * (confirmMessage) or a contact detail added later can't come out by default.
 */
function publicLocation(l: Location) {
  const { id, name, type, status, address, geo, phone, currency, airport, shuttle, pickup24h, dropoff24h, mileageUnit, hours } = l;
  return { id, name, type, status, address, geo, phone, currency, airport, shuttle, pickup24h, dropoff24h, mileageUnit, hours };
}

/** Active locations for the search box and location pages. */
export async function GET() {
  try {
    const locations = await getTsd().locations();
    return NextResponse.json(
      { locations: locations.filter((l) => l.status === "active").map(publicLocation) },
      { headers: { "Cache-Control": "public, max-age=0, s-maxage=300, stale-while-revalidate=3600" } },
    );
  } catch (err) {
    return failure(err);
  }
}
