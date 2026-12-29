# Security Review — Community Issue Map (CM-PROJ-038)

## Implemented & Verified Security Controls
- **Authentication:** `bcrypt` password hashing (`passwordHash` has `select: false`). HS256 JWT verified against MongoDB `User` record (`isActive` check) on every HTTP request; `httpOnly` + `SameSite=Lax` cookie plus Bearer support.
- **Socket.IO Authentication:** `createSocketServer` in `backend/src/config/socket.ts` rejects missing or invalid JWT handshakes before attaching users strictly to their own `user:<id>` room. Verified by unit/integration tests.
- **Authorization & Anti-Spoofing:** Server-side `authorize(...roles)` guards moderation, coordinator, assistant, flagging, assignment, and resolution-evidence endpoints. Self-registration schema uses `.strict()` and rejects client-supplied `role`.
- **IDOR Prevention:** Residents can view, edit, delete, and stream photos only for their own reports (`403` otherwise); editing/deleting is restricted to `Pending` reports (`409` otherwise).
- **Input & Query Validation:** Zod schemas validate bodies, query params, and route IDs (`ObjectId` 24-hex regex). Search strings are regex-escaped prior to MongoDB `$regex` matching.
- **File Upload Hardening:** Multer **2.5.0** validates allowed extensions (`.jpg`, `.jpeg`, `.png`, `.webp`), MIME types, 5 MB limit, and **image magic bytes** before saving with UUID filenames. Unapproved photos require authenticated owner/staff access and are served with `X-Content-Type-Options: nosniff`.
- **Dual-Location Privacy:** Exact coordinates reside in `Report.privateLocation` (`select: false`). Public APIs, map markers, heatmaps, and DBSCAN hotspots expose only grid-snapped coordinates (±250m standard, ±450m sensitive with street numbers stripped).
- **Concurrency Safety:** `Issue.sourceReportId` has a unique index; approval runs inside MongoDB transactions when supported (`ordered: true` for multi-doc creates) with atomic `Pending` guard fallback on standalone instances.
- **HTTP Hardening:** Helmet headers, environment-based CORS allowlist, global + auth rate limiters, safe JSON error responses without production stack traces.

## Secret & Repo Hygiene Scan
- Source scan across `backend/src/` and `frontend/src/` for hardcoded `mongodb+srv://`, `sk-...`, `AKIA...`, or `cloudinary://` patterns returned **0 matches**.
- `.gitignore` excludes `node_modules/`, `dist/`, `.next/`, `**/.env`, `**/.env.local`, `backend/uploads/*`, `test-results/`, and `playwright-report/`.
- Note: local `backend/.env` and `frontend/.env.local` exist on disk for dev convenience and are ignored by Git rules.

## Real `npm audit` Findings (Recorded Honestly)
Executed `npm audit --json` in both `backend/` and `frontend/`:

### Backend (`backend/` — 7 advisories: 2 high, 5 critical)
- **`mongoose` (`8.9.5`) / `mongodb` driver & `mongodb-memory-server` (`10.1.3`)**: Advisories `GHSA-qmhq-mh7j-xr7c` (SRV validation), `GHSA-77w5-j825-v4qm`, `GHSA-c5cf-gf4q-92vj`. Remediation requires semver-major upgrade to `mongoose@9.x` / `mongodb-memory-server@12.x` (deferred here to avoid unverified breaking changes).
- **`tar` / `@mapbox/node-pre-gyp`**: Transitive dependency advisories (`GHSA-34x7-hfp2-rc4v`, `GHSA-8qq5-rm4j-mr97`).
- **`zod` (`3.24.1`)**: `GHSA-mrhx-c7xc-m3w5` (oversized collection DoS). Remediation requires semver-major `zod@4.x` (note: Express JSON body limit is already capped at `1mb` to mitigate oversized inputs).

### Frontend (`frontend/` — 4 advisories: 3 high, 1 critical)
- **`next` (`15.5.12`)**: Already upgraded past CVE-2025-66478 (`15.1.6` → `15.5.12`). Transitive `postcss` (`GHSA-6g55-p6wh-862q`, `GHSA-r28c-9q8g-f849`, `GHSA-fxqj-rqcc-2cmp`) and `sharp` (`GHSA-f88m-g3jw-g9cj`, `GHSA-rgj7-g3m4-5g8c`, `GHSA-wq5f-xc86-pv6w`) advisories remain flagged by npm audit (`next` uses `images: { unoptimized: true }`).
- **`zod` (`3.24.1`)**: `GHSA-mrhx-c7xc-m3w5` (semver-major `zod@4.x` upgrade deferred).

> Recommended follow-up before public production launch: schedule tested major-version migrations for `mongoose@9`, `zod@4`, `mongodb-memory-server@12`, and newer `next` minor/patch releases.
