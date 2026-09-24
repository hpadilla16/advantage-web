import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { badRequest, failure, requestContext } from "@/lib/api/respond";
import { counterChargesFor } from "@/lib/content/locations";
import { buildEstimate } from "@/lib/pricing/estimate";
import { getTsd } from "@/lib/tsd";
import { isLocalDateTime } from "@/lib/tsd/dates";

export const dynamic = "force-dynamic";

const code = z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,20}$/);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const time = z.string().regex(/^\d{2}:\d{2}$/);

const query = z
  .object({
    location: code,
    returnLocation: code.optional(),
    pickupDate: date,
    pickupTime: time,
    dropoffDate: date,
    dropoffTime: time,
    discountCode: z.string().trim().max(10).regex(/^[\w-]*$/).optional(),
    companyNumber: z.string().trim().max(20).regex(/^[\w-]*$/).optional(),
  })
  .refine((q) => isLocalDateTime({ date: q.pickupDate, time: q.pickupTime }), { path: ["pickupDate"] })
  .refine((q) => isLocalDateTime({ date: q.dropoffDate, time: q.dropoffTime }), { path: ["dropoffDate"] })
  .refine((q) => `${q.dropoffDate}T${q.dropoffTime}` > `${q.pickupDate}T${q.pickupTime}`, { path: ["dropoffDate"] });

/** Search: every available class with an itemized, pay-at-pickup estimate. */
export async function GET(req: NextRequest) {
  const parsed = query.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!parsed.success) return badRequest(parsed.error);
  const q = parsed.data;
  try {
    const tsd = getTsd();
    const { offers, pickupHours, returnHours } = await tsd.client.searchRates(
      {
        locationId: q.location,
        returnLocationId: q.returnLocation,
        pickup: { date: q.pickupDate, time: q.pickupTime },
        dropoff: { date: q.dropoffDate, time: q.dropoffTime },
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
