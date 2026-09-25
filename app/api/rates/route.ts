import { NextResponse, type NextRequest } from "next/server";
import { badRequest, failure, requestContext } from "@/lib/api/respond";
import { counterChargesFor } from "@/lib/content/locations";
import { buildEstimate } from "@/lib/pricing/estimate";
import { dropoffOf, parseSearch, pickupOf } from "@/lib/search/query";
import { getTsd } from "@/lib/tsd";

export const dynamic = "force-dynamic";

/** Search: every available class with an itemized, pay-at-pickup estimate. */
export async function GET(req: NextRequest) {
  const parsed = parseSearch(req.nextUrl.searchParams);
  if (!parsed.success) return badRequest(parsed.error);
  const q = parsed.data;
  try {
    const tsd = getTsd();
    const { offers, pickupHours, returnHours } = await tsd.client.searchRates(
      {
        locationId: q.location,
        returnLocationId: q.returnLocation,
        pickup: pickupOf(q),
        dropoff: dropoffOf(q),
        discountCode: q.discountCode || undefined,
        companyNumber: q.companyNumber || undefined,
      },
      requestContext(req),
    );
    // Placeholder (sample) content is only used against the mock, never with live prices.
    const counterCharges = counterChargesFor(q.location, { includeSample: tsd.mode === "mock" });
    return NextResponse.json(
      {
        pickupHours,
        returnHours,
        // Pay-now pricing isn't offered in P1, so it isn't sent.
        offers: offers.map(({ pricing, prepaid, ...offer }) => {
          void prepaid;
          return {
            ...offer,
            estimate: pricing ? buildEstimate({ pricing, currency: offer.currency, counterCharges }) : undefined,
          };
        }),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    return failure(err);
  }
}
