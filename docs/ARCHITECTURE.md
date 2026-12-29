# System Architecture — Community Issue Map

## High-Level Architecture

```
Browser (Next.js 15 App Router + Leaflet + OpenStreetMap tiles)
        │  REST/JSON + multipart/form-data (JWT Bearer / httpOnly Cookie)
        ▼
Express.js API Server (/api/v1)
  ├── Security Middleware (Helmet, CORS, Rate Limit, Cookie Parser)
  ├── Auth & RBAC Middleware (JWT verify -> DB user lookup -> Role guard)
  ├── Validation Middleware (Zod schemas + ObjectId regex)
  ├── Upload Middleware (Multer + extension/MIME/size/magic-byte check)
  ├── Controllers -> Services -> Mongoose Models
  └── Centralized Error Handler (safe JSON, no prod stack traces)
        │
        ▼
MongoDB (Mongoose ODM, 2dsphere + unique indexes, replica-set transactions)
```

## Key Design Decisions

1. **Separated `frontend/` and `backend/` folders** in one repository for independent deployment (Vercel for frontend, Render/Docker for backend).
2. **Dual-Location Privacy Model:**
   - `Report.privateLocation` stores exact `[lng, lat]` with `select: false` so it is never accidentally leaked.
   - `Report.publicLocation` and `Issue.location` store grid-snapped coordinates (~275m standard cell, ~550m sensitive cell) with `approximateRadiusMeters` (250m or 450m).
   - Leading house numbers are stripped from `publicAreaLabel` when `isSensitiveLocation` is `true`.
3. **Exactly-Once Issue Creation on Approval:**
   - `Issue.sourceReportId` has a `{ unique: true }` MongoDB index.
   - Approval uses `withOptionalTransaction` (MongoDB multi-document transaction on replica sets/Atlas/sharded clusters; safe atomic conditional `findOneAndUpdate({ _id, moderationStatus: 'Pending' })` fallback on standalone instances).
4. **Protected Media Handling:**
   - Uploaded files are stored with UUID filenames in `backend/uploads/` after verifying extension, MIME type, size (5 MB), and **image magic bytes**.
   - Unapproved report photos are served strictly through `GET /api/v1/reports/:id/photo` after owner/moderator/coordinator authorization checks.
   - Approved issue photos are served through `GET /api/v1/issues/:id/photo` with `X-Content-Type-Options: nosniff`.
5. **Strict Issue Lifecycle:**
   - `Open → Assigned → In Progress → Resolved`
   - Invalid jumps (e.g., `Open → Resolved`, `Resolved → Open`) return HTTP `400`.
   - Every submission, edit, moderation outcome, assignment, reassignment, and status update appends an immutable `StatusHistory` record.
6. **Smart Duplicate Suggestions (Human-in-the-Loop):**
   - `GET /api/v1/moderation/reports/:id/potential-duplicates` scores approved issues using Haversine proximity, category match, and Jaccard text overlap.
   - Suggestions never auto-merge; a moderator must explicitly link a duplicate report.

## Authentication Flow

1. User submits credentials to `POST /api/v1/auth/login` (or registers via `POST /api/v1/auth/register` — always receives `resident` role).
2. Backend verifies bcrypt hash, signs HS256 JWT (`sub`, `role`, `email`), sets `httpOnly`, `SameSite=Lax` cookie **and** returns token in JSON body.
3. `authenticate` middleware verifies token, queries MongoDB for the active user, and attaches `{ id, email, name, role }` to `req.user` (never trusting client-supplied IDs or roles).
4. `authorize(...roles)` enforces server-side RBAC on every protected route.
