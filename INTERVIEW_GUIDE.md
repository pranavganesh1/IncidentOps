# IncidentOps walkthrough

## Four-minute demo

1. Open Overview as a member. Follow Critical and compare the active count with the queue. Filter by owner, open a record and return to the filtered list.
2. Report a checkout outage, assign Maya and add a comment. Reload to demonstrate persistence. Show the actor and time in the timeline.
3. Open a second session, update the same incident and attempt a stale save. Reload the retained draft and review it. Resolve with a note, reopen and show that the note remains.
4. Compare current counts with Analytics. Demonstrate that only the seeded administrator sees deletion. Use a disposable record.

## Trace two requests

Registration starts in client/src/App.tsx. Shared Zod rules normalize email and bound the password. api.ts sends JSON. Express checks the origin and rate limit, validates again, hashes with bcrypt and inserts a member. MongoDB's unique index settles simultaneous registrations. The response includes a public profile and a one-hour cookie. Refresh calls /auth/me and reloads the role.

A response starts in Workspace.tsx. The editor sends the version, fields and optional resolution note. incidents.ts validates the assignee and lifecycle and builds events. A conditional findOneAndUpdate appends them with the update and version increment. The detail reloads from the API. Reopening clears resolvedAt and retains history.

## Questions to practice

**How do two responders edit safely?** Both read version 4. One saves version 5. The other conditional update matches nothing and returns 409. The UI preserves edited fields for comparison. A comment also increments the version.

**Why embed history?** A standalone MongoDB document gives atomic changes and history. Document limits and large reads are the cost. Split and paginate events when measured workloads require it.

**Why can two resolutions appear for one incident?** Current totals describe state. A resolution, reopening and second resolution generate two events. The trend counts both on their UTC dates.

**Which checks give confidence?** Shared boundary tests, isolated MongoDB API tests, component tests with controlled responses and two-session Chrome checks cover different failure modes. Explain the regression for trailing slashes and why a separate size allowance protects resolution.

**What would change before rollout?** Restrict membership, add revocation and HTTPS, plan recovery and audit retention, measure query plans and move expensive analytics to incremental aggregates. See [architecture](docs/ARCHITECTURE.md) for the index and module map.

Use the [activity log](CODE0_USAGE.md) to distinguish observed agent work from personal verification. Reproduce the checks you want to discuss.
