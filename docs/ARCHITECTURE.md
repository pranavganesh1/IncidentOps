# Architecture

```mermaid
flowchart LR
  UI[React + Vite] -->|JSON and HttpOnly cookie| API[Express]
  Z[Shared Zod schemas] --> UI
  Z --> API
  API --> Auth[Authentication and current role]
  Auth --> Write[Incident mutations]
  Auth --> Read[Queue and reporting]
  Write --> Models[Mongoose]
  Read --> Models
  Models --> DB[(MongoDB)]
```

Vite proxies /api in development. Express serves the compiled SPA and its history fallback in built mode. server/src/index.ts connects before listening and handles shutdown. app.ts owns HTTP middleware, session handlers and mounting. incidents.ts groups controllers with write helpers. reporting.ts handles reads. This keeps the policy in the server and lets Supertest exercise the same app without the listener.

## Persistence

User stores normalized unique email, display name, hidden bcrypt hash and role. Incident stores severity, status, reporter and nullable assignee references, title, description, timestamps, resolvedAt, version and an embedded event array. Actor IDs come from the authenticated user. Editor changes, comments and status notes are append-only through the API. One conditional MongoDB update writes the event, fields and version increment together. Comments append against the latest version. Deletion checks role and version. Comments stop at 12 MiB and other edits at 15 MiB of existing BSON size to reserve headroom. For larger histories, move events to a paginated collection with a transactional outbox or transactions.

A text index supports title and description terms. Compound indexes cover updated time and ID, status and severity, and owner and updated time. The queue uses a shared match and facet for count and stable pagination. Computed severity rank and facet sorting may require in-memory work. Measure with explain before adding indexes. Analytics streams projected records separately. Active excludes Resolved. UTC buckets count each resolution event, even if the record later reopens. Cache daily aggregates at higher volumes.

## Trust boundary

Only the server loads environment configuration. Registration never accepts a role. Passwords are checked against bcrypt's byte boundary and hashed at cost 12. An HS256 cookie expires after one hour and uses HttpOnly, SameSite=Lax and production Secure. Requests resolve the current role from MongoDB. Logout clears the cookie. A copied token remains usable until expiry. Browser writes check Origin when present. Body size, allowed keys and IDs are constrained before writes. Error responses omit stacks.

React Router keeps queue filters in the URL. The request hook ignores obsolete results. Local drafts survive stale-write reloads while untouched fields use fresh server values. The dashboard loads separately to keep Recharts off the initial authentication path.
