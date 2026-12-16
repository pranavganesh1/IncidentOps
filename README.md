# IncidentOps

A shared response console for one engineering team. Report customer impact, assign an owner, record changes and resolve incidents with a durable note. The dashboard links to the exact queue filters behind each count.

![Seeded overview](docs/screenshots/overview.png)

[Queue](docs/screenshots/queue.png) · [Incident and timeline](docs/screenshots/detail.png) · [Mobile overview](docs/screenshots/mobile-360.png) · [Architecture](docs/ARCHITECTURE.md) · [Interview walkthrough](INTERVIEW_GUIDE.md)

## Run locally

Use Node 24, npm, MongoDB 8 running on loopback port 27017 and Chrome for the optional browser checks. Run from the checkout root in PowerShell. Skip the copy if you already have a local configuration.

```powershell
npm.cmd ci
if (!(Test-Path server/.env)) { Copy-Item server/.env.example server/.env }
```

Edit the ignored server/.env before startup. Keep secrets local.

| Variable | Local setting |
|---|---|
| PORT | 3100 |
| APP_ORIGIN | http://localhost:5173 for Vite or http://127.0.0.1:3100 for the built server |
| MONGODB_URI | mongodb://127.0.0.1:27017/incidentops_demo |
| JWT_SECRET | Generate 32 random bytes as hex, unique to this installation |
| NODE_ENV | development for local HTTP. Production cookies require HTTPS |
| DEMO_PASSWORD | Choose a unique local fixture password of 10–72 ASCII characters |

Generate a secret locally with `node -p "require('node:crypto').randomBytes(32).toString('hex')"`. Never share the output.

```powershell
npm.cmd run seed
npm.cmd run dev:server
# In a second terminal
npm.cmd run dev:client
```

Open http://localhost:5173. Sign in as maya@example.test (admin) or liam@example.test (member) with the configured demo password, or register a member. Seeding inserts four users and 28 incidents on a fresh demo database. Repeating it skips existing IDs and preserves edits and original passwords. The seed refuses other URIs and production mode.

For a single server stop the development processes, set APP_ORIGIN to http://127.0.0.1:3100, then run `npm.cmd run build` and `npm.cmd start`. Open that exact URL. A 403 on writes can mean the browser origin differs from configuration. If startup fails, verify MongoDB and local environment settings. Restart after changing them.

## Checks

```powershell
npm.cmd run typecheck
npm.cmd run test:api
npm.cmd run test:client
npm.cmd test
npm.cmd run build
npm.cmd audit
node checks/browser.mjs
node checks/browser.mjs --dev
node checks/browser.mjs --layout
node checks/browser.mjs --capture
```

Vitest runs shared schemas, Supertest against random isolated local MongoDB databases, and React Testing Library with jsdom. Browser checks start their own processes. Keep ports 3199, 3100 and 5173 available. Use synthetic demo data only. Workflow runs register a synthetic member that remains in the demo database and delete the test incident as admin. Capture writes real Chrome screenshots to docs/screenshots.

## HTTP contract

Use JSON and the session cookie under /api. Responses use data, with meta for lists. Only health and authentication entry points are public.

| Route | Behavior |
|---|---|
| GET /health | Storage readiness |
| POST /auth/register, POST /auth/login | Name on registration, email and password. Starts a one-hour session |
| GET /auth/me, POST /auth/logout | Restore or end session |
| GET /users | Team IDs and names |
| GET /incidents | q, severity, status, active, assigneeId (or unassigned), sort, order, page and pageSize (1–100) |
| POST /incidents | Create an Open incident |
| GET /incidents/:id | Detail with version and chronological history |
| PATCH /incidents/:id | Version and changed fields. Send resolutionNote when resolving |
| POST /incidents/:id/comments | Plain text in text, up to 2,000 characters |
| DELETE /incidents/:id | Admin only. Send current decimal version in If-Match |
| GET /analytics | Counts, severity, status and 14 UTC days of events |

Example report and subsequent resolution on the returned ID, assuming no intervening change

```json
{"title":"Checkout timeout","description":"Orders stall during payment","severity":"High"}
```

```json
{"version":0,"status":"Resolved","resolutionNote":"Restored the previous gateway release"}
```

A stale edit returns HTTP 409. Reload, compare changes and submit the retained draft only after review.

```json
{"error":{"code":"STALE_WRITE","message":"Incident changed. Reload before saving."}}
```

## Scope and development

This is a trusted-team demo. Open registration grants shared access. Add invitations, session revocation, shared rate limiting, durable archival and operational monitoring before private deployment. Deletion removes history. Updates refresh on navigation or writes. Text search uses indexed words. Rapid typing can drop search characters and create extra browser history entries.

## AI development experience

I used Code0 in VS Code to clarify filter validation errors, inspect MongoDB query plans, reproduce a search input issue and add a regression test for combined filters and browser navigation. The [Code0 activity log](CODE0_USAGE.md) includes the prompts, decisions, test results and remaining search issue.
