# AI & Algorithmic Intelligence Features — Community Issue Map

This document clearly distinguishes **actual deterministic/NLP/spatial algorithms** implemented in this repository from **external ML model interfaces** that are not yet connected to a live model.

## 1. Category Suggestion (`POST /api/v1/intelligence/suggest`)
- **Method:** Deterministic weighted keyword NLP (`suggestCategory` in `backend/src/services/intelligence.service.ts`).
- **Behavior:** Scores issue title & description across 8 civic categories (`Pothole`, `Garbage`, `Water Leakage`, `Streetlight`, `Drainage`, `Sidewalk`, `Traffic Signal`, `Other`). Returns top suggestion, normalized match ratio, matched terms, alternatives, and disclaimer.
- **Human-in-the-loop:** Residents can apply or override the suggestion before submitting; moderators can also override the category on approval.
- **Honest Note:** This is a deterministic rule/keyword algorithm — **not** a fine-tuned neural language model.

## 2. Explainable Priority Recommendation (`POST /api/v1/intelligence/suggest`)
- **Method:** Explainable heuristic scoring (`suggestPriority`).
- **Factors:** Issue category safety baseline, critical/high/low severity phrases, and count of nearby similar issues.
- **Output:** Recommended urgency (`Low` | `Medium` | `High` | `Critical`), numeric score, human-readable reasons, and explicit disclaimer that it does not declare an emergency or override moderator authority.

## 3. Pre-Submission & Moderation Duplicate Detection
- **Endpoints:** `POST /api/v1/intelligence/check-duplicates` (resident, approved public issues only) and `GET /api/v1/moderation/reports/:id/potential-duplicates` (moderator).
- **Method:** Haversine geographic proximity + category equality + Jaccard token overlap over issue titles, descriptions, and area labels.
- **Safety:** Never auto-merges or auto-rejects reports. Moderators retain final decision authority and duplicate reports are preserved and linked.

## 4. Extractive Report Summarization
- **Method:** Extractive sentence scoring (`generateReportSummary`) using lead-sentence bonus, title-word overlap, and high-severity terms.
- **Transparency:** Original full descriptions are always preserved unchanged alongside summaries.

## 5. Moderator Assistant Dossier (`GET /api/v1/moderation/reports/:id/assistant`)
- **Auth:** `moderator` role only.
- **Combines:** Extractive summary, category suggestion, explainable priority (including duplicate count), potential duplicate candidates, and a recommended human review checklist. Also explicitly reports `methodsUsed` in its JSON payload.

## 6. Spatial Hotspot Detection (`GET /api/v1/analytics/hotspots`)
- **Method:** Pure **DBSCAN** density-based spatial clustering (`runDbscan` in `backend/src/services/hotspot.service.ts`) using Haversine distance over **generalized public coordinates** only (`epsMeters` default `550`, `minPoints` default `2`).
- **Output:** Cluster centroid, approximate radius, dominant category, weighted report count (including duplicates), unresolved count, high-urgency count, and severity (`Emerging` | `Elevated` | `High`).

## 7. Image Classification Interface (`POST /api/v1/intelligence/classify-image`)
- **Status:** **External model interface implemented — no live trained vision model connected.**
- **Interface:** `IImageClassifier` in `backend/src/services/intelligence.service.ts` currently binds `UnconfiguredImageClassifier`, which truthfully returns `{ status: 'unconfigured', provider: 'none', disclaimer: '...' }` with zero fabricated confidence scores.
- **Connecting a Real Model:** Implement `IImageClassifier.classify(buffer, mimeType)` backed by an ONNX/TensorFlow microservice, Cloud Vision, or Gemini Vision API using server-side environment secrets.
