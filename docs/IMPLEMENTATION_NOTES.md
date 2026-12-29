# Implementation Notes — Community Issue Map

## Key Choices & Tradeoffs

- **Folder Naming:** Preserved `backend/` and `frontend/` structure (with clean MVC layering inside `backend/src/` and Next.js App Router inside `frontend/src/`).
- **Database Transactions:** `backend/src/config/db.ts` detects replica-set support via `hello` command. On replica sets / Atlas / Docker Compose / `MongoMemoryReplSet`, approval, rejection, and duplicate linking run inside multi-document ACID transactions. On standalone MongoDB instances, approval safely falls back to atomic conditional `findOneAndUpdate({ _id, moderationStatus: 'Pending' })` paired with the unique `sourceReportId` index on `Issue`.
- **Fonts:** Used a zero-network-fetch Inter/system sans-serif stack in `layout.tsx` and `globals.css` so production `next build` succeeds reliably in offline/firewalled CI environments.
- **Image Storage:** Local disk storage with UUID filenames, extension/MIME/size checks, **magic-byte verification**, and authenticated streaming for unapproved reports. Cloudinary env placeholders (`CLOUDINARY_*`) are documented in `.env.example` for optional cloud object storage integration.
- **Map Clustering:** Uses `leaflet` and `leaflet.markercluster` loaded client-side via `next/dynamic(..., { ssr: false })` to avoid Next.js SSR window errors and prevent duplicate marker rendering on filter updates.
- **Security Note on Dependency Advisories:** During install, npm reported advisories on `next@15.1.6` (CVE-2025-66478) and `multer@1.4.5-lts.2`. Before public production launch, upgrade `next` to the latest patched 15.x release and `multer` to 2.x, then re-run `npm run build` and tests.

## Future Enhancements
- Real Cloudinary upload adapter wired to `CLOUDINARY_*` env vars
- Database-backed resident issue update subscriptions & in-app notifications
- Automated Playwright end-to-end browser test suite
- Email verification and password reset flow
