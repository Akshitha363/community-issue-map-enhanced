# Testing Report — Community Issue Map

All results below reflect **actual executed commands** in this workspace.

## Automated Checks Executed

| Check | Command | Result |
|---|---|---|
| Backend TypeScript typecheck | `npm --prefix backend run typecheck` | **PASSED** (0 errors) |
| Backend production build | `npm --prefix backend run build` | **PASSED** (`tsc -p tsconfig.json`, 0 errors) |
| Backend Jest unit & integration tests | `npm --prefix backend run test` | **PASSED** (**11/11 suites, 31/31 tests**, 75.97s) |
| Backend dependency audit | `npm --prefix backend audit --json` | 7 advisories (2 high, 5 critical — semver-major deferred, documented in `docs/SECURITY.md`) |
| Frontend dependency audit | `npm --prefix frontend audit --json` | 4 advisories (3 high, 1 critical — `next` already upgraded to `15.5.12`, remaining documented in `docs/SECURITY.md`) |
| Frontend TypeScript typecheck | `npm --prefix frontend run typecheck` | **PASSED** (0 errors) |
| Frontend production build | `npm --prefix frontend run build` | **PASSED** (Next.js 15.5.12, 17/17 routes compiled cleanly) |
| Playwright E2E browser tests | `npx --prefix frontend playwright test` (Desktop Chrome + Pixel 5 Mobile, live seeded stack) | **PASSED** (**10/10 tests**, 9.8s) |

## Test Environment

- **Node.js:** v24.13.1
- **Database:** Local MongoDB 8.2.6 replica set (`MongoMemoryReplSet`, WiredTiger, single-node `rs0`) enabling real multi-document ACID transactions.

## Jest Suite Breakdown (10/10 Suites · 29/29 Passed)

| Suite | Tests | Verified Behaviors |
|---|---|---|
| `tests/unit/geo.test.ts` | 4 | GeoJSON `[lng, lat]` order, coordinate generalization, wider ±450m sensitive radius, street-number stripping |
| `tests/unit/transitions.test.ts` | 3 | Strict `Open → Assigned → In Progress → Resolved` state machine |
| `tests/unit/hotspot.test.ts` | 2 | **DBSCAN** density clustering, noise point isolation, weighted duplicate counts, severity classification |
| `tests/integration/auth.test.ts` | 5 | Registration, email normalization, rejecting client `role`, duplicate email conflict, login, profile & password change |
| `tests/integration/reports.test.ts` | 3 | Resident CRUD on own pending report, IDOR protection (`403`), spoofed upload rejection via magic-byte check |
| `tests/integration/moderation.test.ts` | 4 | RBAC (`403`), concurrent double-approval creating **exactly 1 Issue** (`[200, 409]`), rejection hiding report, duplicate linking preserving original |
| `tests/integration/issues.test.ts` | 1 | Assignment/reassignment (`Assignment` collection), invalid transition rejection, full `StatusHistory` audit sequence |
| `tests/integration/privacy_pagination.test.ts` | 2 | Public location privacy, sensitive address masking, no PII leakage, pagination metadata, invalid ObjectId (`400`) |
| `tests/integration/intelligence_community.test.ts` | 2 | Category/priority/summary suggestions, honest unconfigured image classifier, lifecycle notifications, issue follow, resolution feedback, real DB analytics |
| `tests/integration/socket_and_assistant.test.ts` | 3 | **Moderator Assistant dossier** & RBAC, flag/unflag, category/urgency override on approve, map bounds & overdue filtering, `/analytics/hotspots`, analytics date-range filter, neighborhood subscriptions, **Socket.IO JWT handshake auth** |
| `tests/integration/workflows_extended.test.ts` | 2 | Unique `reportCode` (`RPT-YYYY-XXXXXX`), `subcategory` persistence, department assignment, issue escalation, `byDepartment` analytics, `notificationPrefs` enforcement, resident reopen request → moderator reopen queue & `ISSUE_REOPENED` audit trail |

## Playwright E2E Browser Results (10/10 Passed — 9.8s)

Executed against a live production build of Express + Socket.IO (`:5000`), Next.js `15.5.12` (`:3000`), and a freshly seeded temporary MongoDB 8.2.6 replica set (`16` reports, `10` issues).

- **Desktop Chrome (5/5 passed):** Public routes (`/`, `/map`, `/issues`, `/analytics`, `/transparency`) zero JS errors; resident login + RBAC blocks + 3-step wizard w/ AI suggest & `RPT-` receipt; moderator pending queue + Assistant dossier; coordinator approved issues & controls; notifications preferences page.
- **Pixel 5 Mobile (5/5 passed):** Same 5 journeys verified on mobile viewport.
- **Real Bug Caught & Fixed by Playwright:** On Step 2 → Step 3 of `/submit`, React reused the `<Button>` DOM slot when transitioning from `Next Step` to `Submit Report` (`type="submit"`), causing an accidental auto-submit before the user could review Step 3. Fixed in `frontend/src/app/submit/page.tsx` with distinct React keys, a `step !== 3` guard, and explicit click submission.
- **Evaluation Screenshots Captured:** Saved in `docs/screenshots/` (`01-landing.png`, `02-map.png`, `03-analytics.png`, `04-moderator.png`, `05-transparency.png`).
