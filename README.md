# advantage-web

Concept build of the Advantage Rent A Car website and booking engine, by RideFleet.

- **Phase A:** a new front end on Advantage's current reservation platform (TSD).
- **Phase B:** the same front end on RideFleet Manager.

Nothing here is live for customers. Every page sends `noindex`, and the Vercel
deployments sit behind Vercel Authentication.

## What's here now

| Path | What it is |
| --- | --- |
| `/` | Redirects to `/en`. |
| `/en`, `/es` | Home: search widget (locations, hours-aware dates, driver details). |
| `/[lang]/results` | Cars with the pay-at-pickup estimate, filters, sort, total/per-day, compare. |
| `/[lang]/locations`, `/[lang]/locations/[code]` | Location list and pages: hours, directions, deposit, counter charges, protection, policies, cards. |
| `/[lang]/manage` | Placeholder until the manage-booking release (lookup/change/cancel ships with rate limiting). |

Pages are built from the prototype's styles (`app/site.css`) and texts (`lib/i18n/*.json`, EN/ES).
Car classes are read from their ACRISS code (`lib/fleet/acriss.ts`), which also carries Advantage's debit-card rule.

The original v6.3 clickable prototype is kept for reference in `doc/prototype/` and is **not
served** (removed from the site 2026-09-29: it carried pre-launch claims such as free
cancellation and "Concept prototype by RideFleet"). It is generated: edit `mockup/v6/src.html` in
the project workspace and run `python mockup/v6/build.py <artifact-out>`, which refreshes
`doc/prototype/index.html` here as well. Never put it back under `public/`.

## Develop

```bash
npm install
npm run dev
```

Open http://localhost:3000. Before pushing, run the same checks as CI:

```bash
npm run lint && npm run typecheck && npm test && npm run build
```

## TSD integration (`lib/tsd`)

Server-only client for TSD REZ Central (XML over HTTPS):

| File | What it does |
| --- | --- |
| `client.ts` | One method per message: locations, rates, estimated bill, classes, optional services, policies, cards, create / modify / look up / cancel a reservation |
| `envelope.ts`, `xml.ts` | Builds the `<TRNXML>` request (every value escaped) and parses responses |
| `map.ts` | Turns responses into our types (`lib/domain/types.ts`). Reservations are mapped from an allow-list, so card, date-of-birth, license and address data never leave the server |
| `directory.ts` | Picks the TSD account: each affiliate location has its own, loaded through the chain code; confirmation prefixes map a booking to its location |
| `mock/` | A fake REZ Central with sample MCO / MIA / CUN data, used when `TSD_MODE=mock` (the default) and by the tests |

Around it:

- `lib/pricing/estimate.ts` builds the pay-at-pickup estimate: TSD's rate, taxes and fees, plus counter
  charges from the location's content that TSD doesn't carry, without counting anything twice.
- `lib/booking/manage.ts` handles look up and cancel. The last name must match, and a wrong name gets the
  same answer as a missing booking.
- `content/locations.json` holds per-location information TSD doesn't have (deposits, directions, counter
  charges, protection prices, confirmation prefix). It is validated by `lib/content/locations.ts` and mirrors
  the info request sent to Advantage. Each counter charge must name its TSD code, or `null` if TSD doesn't carry it.
  Entries marked `"sample": true` hold placeholder values and are ignored in live mode.

In live mode the website checks each otherwise eligible office with a read-only TSD rate request using
the website company number (default `ADWEB`). Removing or deactivating that number in TSD takes
the office off the website when TSD rejects it. Restoring the number relists an office that still
meets the website’s active-list and opening-hours rules. The site checks on demand and caches
the answer for five minutes. A sold-out search alone does not close the office. Checkout checks
again before submitting a booking. Existing reservation lookup and cancellation use the office’s
own account independently of website eligibility.

API: `GET /api/locations`, `GET /api/rates?location=MCO&pickupDate=2026-10-17&pickupTime=10:00&dropoffDate=2026-10-20&dropoffTime=10:00`.

Tests: `npm test` (vitest). CI runs lint, typecheck, tests and build.

## Secrets

Reservation-platform credentials go in Vercel environment variables and `.env.local`
(git-ignored), never in the repo. They are used only from server code.
