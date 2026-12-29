# Security Review — Community Issue Map (CM-PROJ-038)

## Implemented Controls

- **Authentication & Passwords:** `bcrypt` hashing (`passwordHash` has `select: false`); HS256 JWT validated against database user record (`isActive` check) on every request; `httpOnly` + `SameSite=Lax` cookie plus Bearer support.
- **Role-Based Access Control (RBAC):** Server-side `authorize(...roles)` middleware guards moderation, coordinator, assignment, and resolution evidence endpoints. Self-registration validator uses `.strict()` and rejects client-supplied `role`.
- **Input & Query Validation:** Zod validates params, queries, and bodies; MongoDB IDs checked against 24-char hex ObjectId regex; search strings are regex-escaped before querying.
- **File Upload Security:** Multer 2.x enforces allowed extensions (`.jpg`, `.jpeg`, `.png`, `.webp`), MIME types, 5 MB limit, and **image magic-byte verification** before keeping files. Unapproved report photos are streamed only after owner/staff authorization with `X-Content-Type-Options: nosniff`.
- **Location Privacy:** Exact coordinates stored in `Report.privateLocation` (`select: false`); public APIs expose only grid-snapped coordinates (±250m standard, ±450m sensitive with street numbers stripped).
- **Concurrency & Data Integrity:** `Issue.sourceReportId` has a unique index; approval runs inside MongoDB transactions when supported (with atomic conditional fallback) so concurrent approvals produce exactly one Issue.
- **HTTP Hardening:** Helmet headers, environment-based CORS allowlist, global and auth rate limiters, safe error envelopes (no production stack traces).

## Dependency Audit Notes

- Upgraded `multer` from `1.4.5-lts.2` → `2.x` in `backend/`.
- Upgraded `next` from `15.1.6` (CVE-2025-66478) → `15.5.12` in `frontend/`.
- Remaining npm audit items reported during install should be reviewed periodically via `npm audit` before public production deployment.
