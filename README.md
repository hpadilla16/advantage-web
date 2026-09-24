# advantage-web

Concept build of the Advantage Rent A Car website and booking engine, by RideFleet.

- **Phase A:** a new front end on Advantage's current reservation platform (TSD).
- **Phase B:** the same front end on RideFleet Manager.

Nothing here is live for customers. Every page sends `noindex`, and the Vercel
deployments sit behind Vercel Authentication.

## What's here now

| Path | What it is |
| --- | --- |
| `/` | Redirects to the prototype until the Phase A app replaces it. |
| `/prototype` | The v6 clickable prototype (static HTML in `public/prototype/`). |

The prototype is generated. Edit `mockup/v6/src.html` in the project workspace and
run `python mockup/v6/build.py <artifact-out>`, which refreshes
`public/prototype/index.html` here as well.

## Develop

```bash
npm install
npm run dev
```

Open http://localhost:3000. Before pushing, run the same checks as CI:

```bash
npm run lint && npm run typecheck && npm run build
```

## Secrets

Reservation-platform credentials go in Vercel environment variables and `.env.local`
(git-ignored), never in the repo. They are used only from server code.
