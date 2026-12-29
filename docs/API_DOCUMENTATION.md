# REST API Documentation — Community Issue Map (`/api/v1`)

All responses use a consistent JSON envelope:

**Success:**
```json
{
  "success": true,
  "message": "Optional message",
  "data": {},
  "meta": { "pagination": { "page": 1, "limit": 12, "total": 24, "totalPages": 2, "hasNext": true, "hasPrev": false } }
}
```

**Error:**
```json
{
  "success": false,
  "error": {
    "code": "BAD_REQUEST",
    "message": "Human-readable message",
    "details": [{ "field": "title", "message": "Title must be at least 5 characters" }]
  }
}
```

---

## Health

### `GET /api/v1/health`
- **Auth:** Public
- **Response (`200`):** Service status, uptime, MongoDB connection flag, `transactionsSupported` flag.

---

## Authentication (`/api/v1/auth`)

### `POST /api/v1/auth/register`
- **Auth:** Public (rate-limited)
- **Body:** `{ name, email, password, neighborhood?, phone? }` (`strict()` — passing `role` returns `400`)
- **Response (`201`):** `{ user, token }` (role is always `"resident"`)
- **Errors:** `400` validation error, `409` email already exists

### `POST /api/v1/auth/login`
- **Auth:** Public (rate-limited)
- **Body:** `{ email, password }`
- **Response (`200`):** `{ user, token }` + sets `cim_token` httpOnly cookie
- **Errors:** `401` invalid credentials

### `POST /api/v1/auth/logout`
- **Auth:** Public
- **Response (`200`):** Clears `cim_token` cookie

### `GET /api/v1/auth/me`
- **Auth:** Required
- **Response (`200`):** `{ user }`

### `PATCH /api/v1/auth/profile`
- **Auth:** Required
- **Body:** `{ name?, neighborhood?, phone? }`
- **Response (`200`):** `{ user }`

### `POST /api/v1/auth/change-password`
- **Auth:** Required
- **Body:** `{ currentPassword, newPassword }`
- **Response (`200`):** `{ updated: true }`

### `PATCH /api/v1/auth/notification-prefs`
- **Auth:** Required
- **Body:** `{ issueUpdates?: boolean, areaAlerts?: boolean, moderationAlerts?: boolean }`
- **Response (`200`):** `{ user }` (updated preferences respected during fan-out delivery)

### `GET /api/v1/auth/coordinators`
- **Auth:** `moderator` or `coordinator`
- **Response (`200`):** Active Civic Coordinator accounts (`id`, `name`, `email`, `neighborhood`, `role`)

---

## Reports (`/api/v1/reports`) — Authenticated

### `POST /api/v1/reports`
- **Content-Type:** `multipart/form-data` or `application/json`
- **Fields:** `title`, `description`, `category`, `urgency`, `approximateLocation`, `latitude`, `longitude`, `isSensitiveLocation?`, `photo?` (JPEG/PNG/WebP ≤ 5 MB)
- **Response (`201`):** Created report DTO (`moderationStatus: "Pending"`)

### `GET /api/v1/reports/mine`
- **Query:** `page`, `limit`, `status`, `category`, `urgency`, `search`
- **Response (`200`):** Paginated list of authenticated user's reports only

### `GET /api/v1/reports/:id`
- **Auth:** Owner, `moderator`, or `coordinator` (other residents receive `403`)
- **Response (`200`):** `{ report, history }`

### `GET /api/v1/reports/:id/photo`
- **Auth:** Owner, `moderator`, or `coordinator`
- **Response (`200`):** Image bytes with `X-Content-Type-Options: nosniff`

### `PATCH /api/v1/reports/:id`
- **Auth:** Owner only; report must be `Pending` (otherwise `409`)
- **Response (`200`):** Updated report DTO

### `DELETE /api/v1/reports/:id`
- **Auth:** Owner only; report must be `Pending` (otherwise `409`)
- **Response (`200`):** `{ deleted: true, id }`

---

## Moderation (`/api/v1/moderation`) — `moderator` role only

### `GET /api/v1/moderation/queue`
- **Query:** `page`, `limit`, `status` (defaults to `Pending`), `category`, `urgency`, `search`
- **Response (`200`):** Paginated report queue

### `GET /api/v1/moderation/reports/:id/potential-duplicates`
- **Response (`200`):** Array of scored duplicate issue suggestions (`issueId`, `issueCode`, `title`, `distanceMeters`, `similarityScore`, `confidence`, `reasons`)

### `GET /api/v1/moderation/reports/:id/assistant`
- **Auth:** `moderator`
- **Response (`200`):** Full Moderator Assistant dossier (`summary`, `categorySuggestion`, `prioritySuggestion`, `potentialDuplicates`, `checklist`, `methodsUsed`)

### `PATCH /api/v1/moderation/reports/:id/flag`
- **Auth:** `moderator`
- **Body:** `{ isFlagged: boolean, reason?: string }`
- **Response (`200`):** Updated report DTO

### `POST /api/v1/moderation/issues/:id/reopen`
- **Auth:** `moderator`
- **Body:** `{ reason }` (min 5 chars)
- **Behavior:** Returns a `Resolved` issue to `Open`, clears pending reopen flags, records `ISSUE_REOPENED` history, and notifies the original reporter

### `GET /api/v1/moderation/reopen-requests`
- **Auth:** `moderator`
- **Response (`200`):** List of resolved issues with pending resident reopen requests

### `POST /api/v1/moderation/reports/:id/approve`
- **Body:** `{ remarks?, category?, urgency? }` (optional moderator overrides for final category/urgency)
- **Response (`200`):** `{ report, issue, usedTransaction }` — creates **exactly one** Issue atomically

### `POST /api/v1/moderation/reports/:id/reject`
- **Body:** `{ remarks }` (required, min 5 chars)
- **Response (`200`):** `{ report, usedTransaction }`

### `POST /api/v1/moderation/reports/:id/duplicate`
- **Body:** `{ issueId, remarks? }`
- **Response (`200`):** `{ report, issue: { id, issueCode, title, duplicateCount }, usedTransaction }`

---

## Issues (`/api/v1/issues`)

### `GET /api/v1/issues`
- **Auth:** Public (optional auth enables `assignedTo=me`)
- **Query:** `page`, `limit`, `status`, `category`, `urgency`, `area`, `search`, `assignedTo` (`me` | `unassigned` | ObjectId), `sort` (`newest` | `oldest` | `urgency`), `fromDate`, `toDate`, `overdueOnly`, `north`, `south`, `east`, `west`
- **Privacy:** Returns only approved issues with generalized `location` coordinates; omits `privateLocation`, reporter email, phone, and ID

### `GET /api/v1/analytics`
- **Auth:** Public (aggregate stats only, zero PII)
- **Query:** `fromDate`, `toDate`
- **Response (`200`):** `totals`, `byStatus`, `byModerationStatus`, `byUrgency`, `byCategory`, `byArea`, `monthlyTrends`, `resolutionTrends`, `recurringHotspots`, `coordinatorWorkload`, `moderationPerformance`, `communityFeedback`, `insights`

### `GET /api/v1/analytics/hotspots`
- **Auth:** Public (DBSCAN over generalized public coordinates only)
- **Query:** `epsMeters` (150–2500, default 550), `minPoints` (2–10, default 2), `status`, `category`
- **Response (`200`):** `algorithm`, `parameters`, `totalAnalyzedIssues`, `clusterCount`, `noiseCount`, `hotspots[]`

### `GET /api/v1/issues/:id`
- **Auth:** Public
- **Response (`200`):** `{ issue, history }`

### `GET /api/v1/issues/:id/photo`
- **Auth:** Public (only approved issues have public photo routes)

### `GET /api/v1/issues/:id/history`
- **Auth:** Public

### `GET /api/v1/issues/:id/assignments`
- **Auth:** `moderator` or `coordinator`

### `POST /api/v1/issues/:id/assign`
- **Auth:** `coordinator`
- **Body:** `{ assigneeId, department?, remarks? }`

### `POST /api/v1/issues/:id/escalate`
- **Auth:** `coordinator`
- **Body:** `{ reason }` (min 5 chars)
- **Behavior:** Flags issue as escalated, records `ISSUE_ESCALATED` history, notifies followers
- **Behavior:** Transitions `Open → Assigned` or reassigns an active issue, writes `Assignment` doc and `StatusHistory` entry

### `PATCH /api/v1/issues/:id/status`
- **Auth:** `coordinator`
- **Body:** `{ status, remarks?, resolutionNotes?, assigneeId? }`
- **Transitions:** Only `Open → Assigned`, `Assigned → In Progress`, `In Progress → Resolved` are allowed

---

## Statistics (`/api/v1/stats`)

### `GET /api/v1/stats/public`
- **Auth:** Public — counts by status, category, urgency, resolution rate

### `GET /api/v1/stats/moderation`
- **Auth:** `moderator` or `coordinator` — moderation outcome counts, pending by category, nested public issue summary
