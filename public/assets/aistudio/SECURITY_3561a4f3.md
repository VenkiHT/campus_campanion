# Security Architecture & Audit — Campus Companion

## 1. Secrets & Credential Isolation
- Browser code uses only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- Server-only secrets (`SUPABASE_SERVICE_ROLE_KEY`, `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`, `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_OAUTH_REFRESH_TOKEN`, `OCR_API_KEY`, `GEMINI_API_KEY`) are read exclusively inside `src/lib/env.server.ts` and never imported into client components.

## 2. Google Drive Security
- Uses minimum `https://www.googleapis.com/auth/drive.readonly` scope.
- Folders remain private/restricted; Service Account mode requires explicit read-only folder sharing with the service account email, or OAuth 2.0 mode uses an administrator's refresh token.
- Raw Drive source URLs and sync logs are restricted by RLS (`is_college_admin_for`) and are not exposed as the normal student browsing interface.

## 3. Private Storage & Access Control
- Supabase Storage bucket `campus-resources` has `public = false`.
- `/api/resources/[id]/access` verifies user session, college scope, and `status = 'approved'` (or owner/moderator/admin) before issuing a 120-second signed URL.
- Student uploads in `/api/resources` validate file size (`<= 25 MiB`), file extension, and MIME type server-side, store files under `{college_id}/submissions/{user_id}/...`, and enforce `status = 'pending_review'` in both API logic and RLS.

## 4. Anti-Tampering & Role Enforcement
- **Moderation & Drive APIs:** `/api/moderation`, `/api/lab-viva` (`PATCH`), `/api/requests` (`action=moderate`), and `/api/admin/drive/*` enforce server-side role checks and PostgreSQL RLS.
- **Contribution Points:** Students have zero `INSERT`/`UPDATE`/`DELETE` RLS permissions on `public.contribution_ledger`. Points are granted only by backend `SECURITY DEFINER` triggers/moderators with unique `event_key` constraints preventing duplicate awards.
- **Extracted Text Protection:** `public.resource_extracted_content` RLS mirrors parent resource visibility so unapproved/other-college extracted text is never searchable across boundaries.
- **SQL Migration Hardening:** Storage policies validate UUID folder prefixes via regex before casting to `uuid`, and `record_resource_access()` validates caller college & resource authorization before recording events.

## 5. Phase 3 Security (Events, QR Attendance, Certificates & Notifications)
- **QR Secret & Pass Isolation:** Per-event HMAC-SHA256 signing secrets are stored in `public.event_qr_secrets` (strictly accessible only to that event's organizer or college moderators/admins). Student attendance tokens (`ccqr1.<registrationId>.<issuedAt>.<sig>`) contain zero PII and are verified server-side with `crypto.timingSafeEqual`.
- **Atomic Registration Limits:** `register_for_event()` locks the target `events` row (`FOR UPDATE`) to prevent capacity overbooking and enforces deadlines server-side.
- **Certificate Integrity:** Certificates can only be issued by authorized organizers/moderators for registered (and checked-in, when required) participants.
- **Notification Isolation:** `public.notifications` RLS restricts `SELECT` and read-state `UPDATE` strictly to `user_id = auth.uid()`.
