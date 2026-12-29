# Database Schema Documentation (MongoDB / Mongoose)

## Collections & Relationships

### 1. `users` (`User`)
| Field | Type | Constraints / Notes |
|---|---|---|
| `name` | String | Required, 2–100 chars |
| `email` | String | Required, unique, normalized lowercase & trimmed, indexed |
| `passwordHash` | String | Required, `select: false` (bcrypt hash only) |
| `role` | Enum | `resident` \| `moderator` \| `coordinator`, default `resident`, indexed |
| `neighborhood` | String | Optional, max 120 chars |
| `phone` | String | Optional, max 30 chars (never exposed publicly) |
| `isActive` | Boolean | Default `true` |
| `createdAt`, `updatedAt` | Date | Auto timestamps |

### 2. `reports` (`Report`)
| Field | Type | Constraints / Notes |
|---|---|---|
| `reporterId` | ObjectId → `User` | Required, indexed |
| `title` | String | Required, 5–140 chars |
| `description` | String | Required, 15–2500 chars |
| `category` | Enum | `Pothole`, `Garbage`, `Water Leakage`, `Streetlight`, `Drainage`, `Sidewalk`, `Traffic Signal`, `Other` |
| `urgency` | Enum | `Low`, `Medium`, `High`, `Critical` |
| `approximateLocation` | String | Raw resident input (authorized views only) |
| `publicAreaLabel` | String | Privacy-sanitized label for public issues |
| `isSensitiveLocation` | Boolean | Default `false` (triggers wider masking radius) |
| `approximateRadiusMeters` | Number | `250` (standard) or `450` (sensitive) |
| `privateLocation` | GeoJSON Point | `[lng, lat]`, `select: false`, `2dsphere` index |
| `publicLocation` | GeoJSON Point | Generalized `[lng, lat]`, `2dsphere` index |
| `photo` | Embedded | `{ filename, originalName, mimeType, sizeBytes }` |
| `moderationStatus` | Enum | `Pending` \| `Approved` \| `Rejected` \| `Duplicate` |
| `moderationRemarks` | String | Optional (required on Reject) |
| `moderatedBy` | ObjectId → `User` | Actor who moderated |
| `moderatedAt` | Date | Timestamp of decision |
| `linkedIssueId` | ObjectId → `Issue` | Set on Approve or Duplicate link |
| `duplicateOfIssueId` | ObjectId → `Issue` | Set on Duplicate link (original report preserved) |

### 3. `issues` (`Issue`)
| Field | Type | Constraints / Notes |
|---|---|---|
| `issueCode` | String | Required, unique (e.g. `CIM-2026-A101`) |
| `sourceReportId` | ObjectId → `Report` | Required, **unique index** (guarantees exactly-once creation) |
| `title`, `description`, `category`, `urgency` | String/Enum | Copied on approval |
| `status` | Enum | `Open` \| `Assigned` \| `In Progress` \| `Resolved` |
| `areaLabel` | String | Sanitized public label only |
| `approximateRadiusMeters` | Number | `250` or `450` |
| `location` | GeoJSON Point | Generalized `[lng, lat]` only, `2dsphere` index |
| `hasPhoto`, `photoFilename`, `photoMimeType` | Bool/String | Filename & MIME `select: false` |
| `approvedBy`, `approvedAt` | ObjectId/Date | Approval audit |
| `assignedTo`, `assignedBy`, `assignedAt` | ObjectId/Date | Current assignment |
| `latestRemarks`, `resolutionNotes`, `resolvedAt` | String/Date | Progress & resolution info |
| `duplicateCount` | Number | Incremented atomically when duplicate reports are linked |

### 4. `statushistories` (`StatusHistory`)
| Field | Type | Constraints / Notes |
|---|---|---|
| `entityType` | Enum | `Report` \| `Issue` |
| `entityId` | ObjectId | Indexed with `entityType` + `createdAt` |
| `action` | String | e.g., `REPORT_SUBMITTED`, `REPORT_APPROVED`, `DUPLICATE_LINKED`, `ISSUE_ASSIGNED`, `ISSUE_REASSIGNED`, `STATUS_CHANGED` |
| `previousStatus`, `newStatus` | String | Transition snapshot |
| `actorId` | ObjectId → `User` | Verified authenticated actor |
| `actorRole` | String | Role at time of action |
| `remarks` | String | Optional description |
| `previousAssigneeId`, `newAssigneeId` | ObjectId → `User` | Assignment audit |
| `relatedIssueId`, `relatedReportId` | ObjectId | Cross-entity link |

### 5. `assignments` (`Assignment`)
| Field | Type | Constraints / Notes |
|---|---|---|
| `issueId` | ObjectId → `Issue` | Required, indexed |
| `assignedTo` | ObjectId → `User` | Required, indexed |
| `assignedBy` | ObjectId → `User` | Required |
| `notes` | String | Optional dispatch remarks |
| `assignmentStatus` | Enum | `Active` \| `Reassigned` \| `Completed` |
