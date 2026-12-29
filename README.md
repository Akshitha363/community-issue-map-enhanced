# Community Issue Map (CM-PROJ-038)

**Team ID:** TEAM-34161  
A full-stack, privacy-aware neighborhood issue reporting and civic coordination platform built with **Next.js App Router**, **React**, **TypeScript**, **Tailwind CSS**, **Leaflet + OpenStreetMap**, **Node.js**, **Express.js**, **MongoDB**, and **Mongoose**.

> **Demonstration Disclaimer:** All seeded locations, accounts, issues, and assignments are fictional demonstration records centered on the fictional *Riverdale Commons* demo district. This application is **not** connected to any real municipal authority.

---

## Features by Role

### Public Visitors
- Responsive landing page with live district metrics and recent approved issues
- Interactive **Leaflet + OpenStreetMap** issue map with **category-specific markers**, **marker clustering**, popups, approximate privacy radius indicators, and list/map toggle
- Searchable, filterable, paginated public issues directory (`/issues`) and issue detail view (`/issues/[id]`) with immutable status history timeline
- Pending, rejected, and duplicate reports are never exposed publicly

### Residents
- Secure self-registration (always assigns `resident` role; client-supplied roles are rejected)
- Submit reports with title, description, category, urgency, approximate location label, interactive map pin selection, optional extra privacy masking, and optional photo upload (JPEG/PNG/WebP, max 5 MB, magic-byte verified)
- **My Reports Dashboard** (`/my-reports`) with summary counts, status filter tabs, detail views, and edit/delete actions strictly limited to their own **Pending** reports
- Profile management & password change (`/profile`)

### Moderators
- Dedicated **Moderation Dashboard** (`/moderator`) with summary cards, Recharts distribution charts, and status-filtered report queue
- Inspect full report details and protected photo previews (unapproved photos are never served publicly)
- **Smart duplicate suggestions** based on proximity, category, and text overlap (moderator must confirm; never auto-merges)
- **Approve** (creates **exactly one** public `Issue` using MongoDB transactions when supported + atomic conditional update & unique `sourceReportId` index), **Reject** (with required reason), or **Mark Duplicate** (preserves original report and links it to the existing issue)

### Civic Coordinators
- Dedicated **Coordinator Dashboard** (`/coordinator`) with workflow summary cards, charts, and filters by category, status, urgency, area, and assignee
- Assign and reassign approved issues (records structured `Assignment` documents and `StatusHistory` audit entries)
- Enforce strict sequential status transitions: `Open → Assigned → In Progress → Resolved`
- Record coordinator remarks and resolution notes

---

## Architecture Overview

```
Community Issue Map/
├── frontend/                  # Next.js 15 App Router, React 19, TypeScript, Tailwind CSS v4, Leaflet
│   ├── src/app/               # Landing, map, issues, submit, my-reports, reports, moderator, coordinator, profile, auth
│   ├── src/components/        # Reusable UI, map clients, charts, timeline, layout, route guards
│   ├── src/context/           # AuthContext (JWT Bearer + cookie session)
│   ├── src/lib/               # Typed API client, constants, formatting helpers
│   ├── src/types/             # Shared TypeScript DTO interfaces
│   ├── Dockerfile
│   └── vercel.json
├── backend/                   # Node.js, Express, TypeScript, Mongoose, JWT, bcrypt, Zod, Multer
│   ├── src/
│   │   ├── config/            # Env validation (Zod) & DB connection + optional transaction helper
│   │   ├── models/            # User, Report, Issue, StatusHistory, Assignment
│   │   ├── middleware/        # auth, authorize, validate, upload (magic-byte check), rateLimit, errorHandler
│   │   ├── validators/        # Strict Zod schemas for auth, reports, moderation, issues
│   │   ├── services/          # Business logic & duplicate detection service
│   │   ├── controllers/       # Express controllers
│   │   ├── routes/            # /api/v1/* modular routes
│   │   ├── utils/             # ApiError, ApiResponse, geo privacy, transitions, pagination, jwt
│   │   └── scripts/seed.ts    # Idempotent fictional seed script
│   ├── tests/                 # Jest + Supertest unit & integration tests (MongoMemoryReplSet)
│   └── Dockerfile
├── docs/                      # Architecture, API, Database Schema, Plan, Implementation & Testing docs
├── docker-compose.yml         # MongoDB replica set (rs0) + backend + frontend
├── render.yaml                # Render backend deployment blueprint
└── package.json               # Root convenience scripts
```

See detailed documentation in [`docs/`](./docs/):
- [`docs/PROJECT_PLAN.md`](./docs/PROJECT_PLAN.md)
- [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md)
- [`docs/API_DOCUMENTATION.md`](./docs/API_DOCUMENTATION.md)
- [`docs/DATABASE_SCHEMA.md`](./docs/DATABASE_SCHEMA.md)
- [`docs/AI_FEATURES.md`](./docs/AI_FEATURES.md)
- [`docs/SECURITY.md`](./docs/SECURITY.md)
- [`docs/DEPLOYMENT_GUIDE.md`](./docs/DEPLOYMENT_GUIDE.md)
- [`docs/USER_GUIDE.md`](./docs/USER_GUIDE.md)
- [`docs/CONTRIBUTING.md`](./docs/CONTRIBUTING.md)
- [`docs/IMPLEMENTATION_NOTES.md`](./docs/IMPLEMENTATION_NOTES.md)
- [`docs/TESTING_REPORT.md`](./docs/TESTING_REPORT.md)

---

## Prerequisites

- **Node.js** 20+ (tested on v24.13.1)
- **npm** 10+
- **MongoDB** 6+/8+ (replica set recommended for multi-document ACID transactions; standalone mode is supported safely via atomic updates and unique indexes)
- Optional: Docker & Docker Compose

---

## Local Setup & Installation

1. **Install dependencies**
   ```bash
   npm --prefix backend install
   npm --prefix frontend install
   ```

2. **Configure environment variables**
   ```bash
   cp backend/.env.example backend/.env
   cp frontend/.env.example frontend/.env.local
   ```
   Edit `backend/.env` with your `MONGODB_URI`, a strong `JWT_SECRET` (min 32 chars in production), and `SEED_DEFAULT_PASSWORD`.

3. **Seed fictional demonstration data**
   ```bash
   npm --prefix backend run seed
   ```
   To clear and re-seed from scratch:
   ```bash
   npm --prefix backend run seed:reset
   ```

4. **Start backend and frontend**
   In terminal 1 (API on `http://localhost:5000/api/v1`):
   ```bash
   npm run backend:dev
   ```
   In terminal 2 (Web App on `http://localhost:3000`):
   ```bash
   npm run frontend:dev
   ```

---

## Environment Variables

### Backend (`backend/.env`)
| Variable | Description | Default |
|---|---|---|
| `NODE_ENV` | `development`, `test`, or `production` | `development` |
| `PORT` | Express listen port | `5000` |
| `MONGODB_URI` | MongoDB connection string (replica set recommended) | `mongodb://127.0.0.1:27017/community_issue_map` |
| `TEST_MONGODB_URI` | Optional dedicated DB URI for Jest tests | *(uses local MongoMemoryReplSet)* |
| `JWT_SECRET` | Secret for HS256 JWT signing (min 32 chars in prod) | *(dev placeholder — must replace)* |
| `JWT_EXPIRES_IN` | Token lifetime | `7d` |
| `CORS_ORIGINS` | Comma-separated allowed browser origins | `http://localhost:3000,http://127.0.0.1:3000` |
| `COOKIE_SECURE` | Set `true` in HTTPS production | `false` |
| `UPLOAD_DIR` | Local upload directory fallback | `uploads` |
| `MAX_UPLOAD_SIZE_MB` | Maximum photo upload size | `5` |
| `RATE_LIMIT_WINDOW_MS` | Rate limiter window (ms) | `900000` |
| `RATE_LIMIT_MAX` | Max requests per window (global) | `300` |
| `AUTH_RATE_LIMIT_MAX` | Max auth attempts per window | `30` |
| `SEED_DEFAULT_PASSWORD` | Password assigned to fictional seed accounts | `ChangeMe123!` |
| `CLOUDINARY_*` | Optional Cloudinary credentials (documented placeholder) | *(empty → local disk)* |

### Frontend (`frontend/.env.local`)
| Variable | Description | Default |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | Backend REST API base URL | `http://localhost:5000/api/v1` |
| `NEXT_PUBLIC_MAP_DEFAULT_LAT` | Default map center latitude | `39.7817` |
| `NEXT_PUBLIC_MAP_DEFAULT_LNG` | Default map center longitude | `-89.6501` |
| `NEXT_PUBLIC_MAP_DEFAULT_ZOOM` | Default map zoom level | `13` |

---

## Development Seed Accounts

Created by `npm --prefix backend run seed` using the password from `SEED_DEFAULT_PASSWORD` (default template value: `ChangeMe123!`). Never use these accounts or default password in production.

| Role | Email | Name |
|---|---|---|
| Resident | `maya.resident@example.com` | Maya Patel |
| Resident | `devon.resident@example.com` | Devon Brooks |
| Moderator | `moderator@example.com` | Elena Morales |
| Civic Coordinator | `coordinator@example.com` | Marcus Chen |
| Civic Coordinator | `priya.coordinator@example.com` | Priya Nair |

---

## Testing & Verification Commands

```bash
# TypeScript checks (both apps)
npm run typecheck

# Production builds
npm run backend:build
npm run frontend:build

# Backend Jest unit + integration tests (uses real MongoDB replica set transactions)
npm --prefix backend run test
```

See [`docs/TESTING_REPORT.md`](./docs/TESTING_REPORT.md) for actual executed test results.

---

## API Overview (`/api/v1`)

| Group | Method & Path | Access | Description |
|---|---|---|---|
| Health | `GET /health` | Public | API & MongoDB/transaction status |
| Auth | `POST /auth/register` | Public | Register resident (rejects role field) |
| Auth | `POST /auth/login` | Public | Login (returns JWT + httpOnly cookie) |
| Auth | `POST /auth/logout` | Public | Clears auth cookie |
| Auth | `GET /auth/me` | Auth | Current user profile |
| Auth | `PATCH /auth/profile` | Auth | Update name, neighborhood, phone |
| Auth | `POST /auth/change-password` | Auth | Change password |
| Auth | `GET /auth/coordinators` | Mod / Coord | List active coordinators |
| Reports | `POST /reports` | Auth | Submit report (+ optional photo) |
| Reports | `GET /reports/mine` | Auth | Paginated own reports |
| Reports | `GET /reports/:id` | Owner / Staff | Authorized report + history |
| Reports | `GET /reports/:id/photo` | Owner / Staff | Protected report photo stream |
| Reports | `PATCH /reports/:id` | Owner (Pending) | Edit own pending report |
| Reports | `DELETE /reports/:id` | Owner (Pending) | Delete own pending report |
| Moderation | `GET /moderation/queue` | Moderator | Paginated report review queue |
| Moderation | `GET /moderation/reports/:id/potential-duplicates` | Moderator | Proximity & text similarity suggestions |
| Moderation | `POST /moderation/reports/:id/approve` | Moderator | Approve & create exactly one Issue |
| Moderation | `POST /moderation/reports/:id/reject` | Moderator | Reject with reason |
| Moderation | `POST /moderation/reports/:id/duplicate` | Moderator | Link report as duplicate of existing Issue |
| Issues | `GET /issues` | Public | Paginated approved issues (generalized coords) |
| Issues | `GET /issues/:id` | Public | Issue detail + status history |
| Issues | `GET /issues/:id/photo` | Public | Approved issue photo |
| Issues | `GET /issues/:id/history` | Public | Issue status history |
| Issues | `GET /issues/:id/assignments` | Mod / Coord | Assignment records |
| Issues | `POST /issues/:id/assign` | Coordinator | Assign or reassign coordinator |
| Issues | `PATCH /issues/:id/status` | Coordinator | Strict transition update |
| Stats | `GET /stats/public` | Public | Public counts & chart aggregations |
| Stats | `GET /stats/moderation` | Mod / Coord | Moderation & workflow summary |

Full request/response examples are in [`docs/API_DOCUMENTATION.md`](./docs/API_DOCUMENTATION.md).

---

## Deployment

### Option A: Docker Compose (Local/VPS with Replica Set)
```bash
cp backend/.env.example backend/.env
docker compose up --build
```
Starts MongoDB 8 (`rs0`), backend (`:5000`), and frontend (`:3000`).

### Option B: Cloud (MongoDB Atlas + Render + Vercel)
1. **MongoDB Atlas:** Create an M0/dedicated cluster (supports multi-document transactions natively), whitelist egress IPs, and copy the `mongodb+srv://...` URI.
2. **Render (Backend):** Connect this repository using [`render.yaml`](./render.yaml). Set `MONGODB_URI`, `CORS_ORIGINS` (your Vercel URL), and verify `/api/v1/health`.
3. **Vercel (Frontend):** Import `frontend/` as the root directory (uses `frontend/vercel.json`). Set `NEXT_PUBLIC_API_URL=https://<your-render-service>.onrender.com/api/v1`.
4. **Verify:** Check CORS, HTTPS cookie behavior (`COOKIE_SECURE=true`), and run `npm run seed` against a non-production staging database only.

---

## Security & Privacy Controls

- `bcrypt` password hashing; `passwordHash` excluded by default (`select: false`)
- HS256 JWT with strong secret validation in production, `httpOnly` + `SameSite=Lax` cookie + Bearer support
- Server-side RBAC on every privileged route; self-registration rejects client-supplied roles
- Exact coordinates stored in `Report.privateLocation` (`select: false`); public APIs expose only grid-snapped `Issue.location` with ±250m (or ±450m sensitive) radius
- Unapproved report photos served strictly via authenticated owner/staff endpoint with `X-Content-Type-Options: nosniff`
- Upload validation checks extension, MIME type, file size (5 MB), **and magic bytes**
- Strict Zod input validation, ObjectId regex validation, Helmet headers, environment-based CORS, rate limiting, and centralized safe error responses (no stack trace leakage)
