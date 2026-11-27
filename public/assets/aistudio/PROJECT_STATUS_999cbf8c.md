# Campus Companion — Project Status

## Phase Summary
- **Phase 1 (Foundation & Core Workspace):** **Implemented & Stabilized** (pending live Supabase project credentials for E2E verification).
- **Phase 2 (Academic & Community Resource Hub):** **Implemented & Stabilized** (known audit bugs fixed; pending live Supabase & Google Drive credentials for E2E verification).
- **Phase 3 (Campus Events, Opportunities & Notifications):** **Implemented** (pending live Supabase migration execution & E2E verification).
- **Phase 4+ (Career, Skills, Portfolio, Resume, SGPA/CGPA):** **Not Implemented** (intentionally deferred).

## Completed Features
- **Phase 1:** Landing, Sign Up, Sign In, Forgot Password & `/reset-password` recovery, Auth Callback, SSR Middleware, Onboarding, Profile completion & editing, 5-tier RBAC, Locked 7-level Academic Taxonomy browser & admin editor (create, rename, deactivate/reactivate, platform-admin college switcher), Settings (`compact_density`, password change, sign-out).
- **Phase 2:** `/hub` search & filtering (Year, Branch, Scheme, Semester, Subject, Category, File Type, Bookmarks, accurate total pagination), `/hub/resources/[id]` signed-URL previews & feedback & version history, `/hub/upload` (25 MB limit, XHR progress bar, safe `.md`/`.txt` handling, SHA-256 duplicate checks, text extraction, optional OCR/Gemini), `/hub/requests` (create, edit, cancel, moderator fulfillment), `contribution_ledger` DB trigger, `/hub/exam-survival`, `/hub/lab-viva`, `/admin/drive`, `/admin/moderation` (including staged `v2+` version promotion & archive), `/admin/resources` analytics, Horizon DB-grounded lookup.
- **Phase 3:** `/events`, `/events/[id]`, `/events/create`, `/events/manage`, atomic capacity/deadline registration RPCs, HMAC-SHA256 event-bound QR pass tokens (`event_qr_secrets` isolated from students), organizer check-in, verifiable certificates, `/opportunities`, `/opportunities/[id]`, `/notifications`.

## Verified vs. Unverified
- **Verified (via clean verification build mirror):** TypeScript (`tsc --noEmit`), ESLint (`eslint .`), production build (`next build`), unauthenticated/unconfigured HTTP route probes & fail-closed admin redirects, secret & client-bundle leak scans.
- **Unverified (requires external credentials):** Live Supabase Auth, PostgreSQL & Storage RLS execution, Google Drive 1st/2nd Year folder scanning/import, live OCR/Gemini calls, live event registration/QR/certificate DB execution, and interactive multi-viewport browser testing.

## Known Bugs & Limitations
- Original workspace `node_modules` has an OS file lock on `node_modules\next\dist\server\request\root-params.js`; run `npm.cmd ci` after extracting on a clean local path (outside OneDrive).
- Lightweight PDF text extractor uses built-in `zlib` stream parsing; complex compressed object streams (`ObjStm`) or scanned PDFs rely on optional OCR (`OCR_PROVIDER`).
- `OCR_PROVIDER=google_vision` supports direct image files only; use `ocr_space` for direct scanned PDF OCR.
