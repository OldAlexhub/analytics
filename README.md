# Compass Analytics frontend

React, TypeScript, and Vite frontend for the Compass Analytics API.

## Deploy to Render

This repository contains the frontend at its root. Configure the Render **Static Site** with:

| Setting | Value |
| --- | --- |
| Root Directory | Leave blank |
| Build Command | `npm ci && npm run build` |
| Publish Directory | `dist` |
| Environment variable | `VITE_API_URL=https://warehouse-analytics-backend.onrender.com` |

Add a redirect/rewrite rule with source `/*`, destination `/index.html`, and action **Rewrite** so direct links to reports and other pages work.

On the backend service, include the frontend's exact public origin (for example, `https://your-frontend.onrender.com`, without a trailing slash) in `ALLOWED_ORIGINS`. Preserve any other required origins as comma-separated entries.

Vite embeds `VITE_API_URL` during the build. Rebuild the frontend after changing it. See [Render static sites](https://render.com/docs/static-sites) and [rewrite rules](https://render.com/docs/redirects-rewrites).

## Develop locally

Run `npm ci`, then `npm run dev`. The development server runs on port 5173 and proxies `/api` to port 4000. Leave `VITE_API_URL` unset or set it to `/` to use this proxy; a remote URL sends API requests to that backend instead.

`npm run build` creates `dist/` inside this repository, including compressed assets. `npm run preview` serves that build for inspection; use a reachable API URL for preview because the development proxy only applies to `npm run dev`.

If the backend is checked out alongside this repository at `../server`, use `npm run build:server` to write the app into `../server/public`. Set `VITE_API_URL=/` before building when the backend will serve both the app and API at the same origin.

## Verify

Toll lookup separates **Source-linked** transactions from **Needs review** matches. Only source-linked amounts enter the headline total; missing amounts are identified as a subtotal. Reused unit numbers require a vehicle choice by VIN/plate. Tag-only matches, conflicting source records, and incomplete historical ownership stay in review. Each CSV downloads the selected group and includes its connection reason. Refresh lookup reads the sources again. Deploy the matching backend changes together with this frontend.

Source layer labels use the connected schema and table names. Bronze means raw, Silver means cleaned, and Gold means prepared for reporting. These are inferred preparation stages, not confirmation that a pipeline or quality check ran. SQL views without an explicit layer, conflicting names, and unclassified sources show **Layer unconfirmed**. Reports and joined results show the layer of every source. The backend supplies this metadata; deploy both repositories for complete source evidence.

- `npm run build`: type checking and production build.
- `npm run lint`: lint checks.
- `node scripts/toll-lookup-smoke.mjs`: checks the authenticated local toll API, ambiguous vehicle selection, totals/refunds, separate CSV scopes, unavailable coverage, fresh reads, and mobile layout. Uses synthetic vehicle records for browser edge cases and screenshots.
- `node scripts/data-layer-smoke.mjs`: checks layer visibility, filtering, mixed-source results, source evidence, and mobile layout against the local backend.
- `npm run test:ux`: live browser checks; requires the sibling backend, its local credentials, and Chrome. The backend must be running with the latest frontend built using `npm run build:server`.
