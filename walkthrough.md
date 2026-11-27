# Security Summary

## Reviewed Files

- `/server.ts` — Express API server, route authorization guards, workspace serializer, SSRF-safe Google Drive download proxy, and static serving.
- `/server/auth.ts` — Salted `scrypt` password hashing, constant-time password comparison, SHA-256 hashed session token cookies, CSRF request-origin and custom-header guard, role-based access middleware, single-use password reset tokens, and security audit logging.
- `/server/db.ts` & `/migrations/001_campus_schema.sql` — SQLite schema migration and parameterized queries across users, sessions, password resets, workspace state, exam survival questions, GPA plans, timetable slots, Drive sync reports, and audit logs.
- `/server/driveSync.ts` — Server-side Google Drive folder crawler, system/binary noise filter, taxonomy mapper, and deduplication pipeline.
- `/src/components/AuthGateView.tsx` — Account registration, sign-in, and two-step password reset flow.
- `/src/components/SettingsView.tsx` — Profile preferences, one-time initial College Admin claim, admin-only user role management table, and development-only visual layout preview.
- `/src/components/EventsView.tsx` & `/src/App.tsx` — Server-signed QR attendance pass retrieval and server-verified organizer check-in.

## Issues Resolved

| Issue | Severity | File(s) | Remediation |
| --- | --- | --- | --- |
| Unrestricted frontend role switching allowed any user to self-elevate to `college_admin` or `platform_admin` | Critical | `src/components/SettingsView.tsx`, `src/App.tsx`, `server.ts` | Removed direct client role mutation. All accounts register as `student`; `PATCH /api/profile` explicitly rejects `role` and `collegeId` changes with HTTP `403`; role changes are restricted to verified admins via `PATCH /api/admin/users/:id/role`. |
| Missing real authentication, session management, and password storage | Critical | `server/auth.ts`, `server/db.ts`, `src/components/AuthGateView.tsx` | Implemented real Sign Up, Sign In, Sign Out, and single-use Password Reset backed by SQLite with per-user salted `scrypt` hashes and SHA-256 hashed `HttpOnly` session cookies. |
| Client-side exposure of event QR signing salts (`qrSecretSalt`) to students | High | `server.ts`, `src/components/EventsView.tsx` | Stripped `qrSecretSalt` from `/api/workspace` responses for non-organizer accounts; moved QR token signing to `GET /api/events/:id/qr-pass` and verification to `POST /api/events/:id/checkin` (organizer roles only). |
| Potential arbitrary URL fetching on Google Drive file downloads | High | `server.ts` | Restricted `GET /api/drive/download/:driveFileId` to validate Drive ID syntax and verify that the requested ID exists in the server's synced Drive inventory before streaming from `drive.google.com`. |
| Missing CSRF protection on cookie-authenticated state-changing endpoints | Medium | `server/auth.ts`, `src/lib/apiClient.ts` | Added `csrfGuard` middleware enforcing `X-Requested-With: CampusCompanion` and same-origin `Origin` validation on all non-GET `/api/*` requests. |
| Missing authorization enforcement on moderation, Drive sync, taxonomy, and exam question verification | High | `server.ts`, `server/auth.ts` | Applied `requireAuth` across all workspace routes and `requireRoles(...)` on moderation, Drive sync, taxonomy management, user role assignment, event check-in, and Exam Survival / Viva verification endpoints. |

## Safeguards Verified

| Area | Verification Result |
| --- | --- |
| Password Storage | Unique 16-byte random salt per user with `crypto.scryptSync` and constant-time `crypto.timingSafeEqual` verification; raw passwords are never stored or returned. |
| Session Cookies | 32-byte random token stored as a SHA-256 digest in SQLite `sessions`; issued as `HttpOnly`, `SameSite=Lax` (dev) / `SameSite=None; Secure; Partitioned` (prod), cleared and deleted on logout. |
| Role Escalation Guard | Self-registration ignores any client-supplied `role` field; `PATCH /api/profile` blocks `role`/`collegeId`; initial College Admin claim permanently locks after the first admin exists; `college_admin` cannot grant `platform_admin` or modify roles across colleges. |
| SQL & XSS Safety | All SQLite queries use bound parameters (`?`); all React UI binds text safely with zero `dangerouslySetInnerHTML`; Drive iframe previews use restricted `sandbox` attributes. |
| Dependency Hygiene | `bun audit` verified 0 vulnerabilities across 261 installed packages; no secrets or API keys exposed to the browser bundle. |

## PoC Verification

Each check below is executed directly against the running Express + SQLite server (`http://localhost:3000/api/*`):

1. **Unauthenticated Workspace Access Blocked (`401`)**: Calling `GET /api/workspace` without a valid session cookie returns HTTP `401 Authentication required`.
2. **Registration Role Injection Ignored + Profile Role Escalation Blocked (`403`)**:
   - Submitting `POST /api/auth/register` with `"role": "platform_admin"` creates an account whose persisted DB role is strictly `"student"`.
   - Submitting `PATCH /api/profile` as that student with `{"role": "college_admin"}` returns HTTP `403 Role and college changes cannot be performed through profile updates` and records a `security_audit_log` entry.
3. **Unauthorized Student Admin Actions Blocked (`403`)**: Calling `POST /api/drive/sync`, `GET /api/admin/users`, and `PATCH /api/admin/users/:id/role` with a `student` session all return HTTP `403`.
4. **One-Time Admin Claim Locks Permanently (`403`)**: After the first account claims `college_admin` via `POST /api/auth/bootstrap-admin`, a second student attempting `POST /api/auth/bootstrap-admin` receives HTTP `403 An administrator already exists for this college`.
5. **Privilege Ceiling on Role Assignment (`403`)**: A `college_admin` promoting a peer student to `moderator` succeeds (`200`), while attempting to assign `platform_admin` returns HTTP `403 Only platform administrators can assign platform_admin`.
6. **Allowlisted Drive Download Proxy (`404` vs `200`)**: Requesting `GET /api/drive/download/INVALID_ID_12345678` returns HTTP `404 Resource not found in synced Drive inventory`, whereas requesting an actual synced NHCE Drive PDF ID streams the document with HTTP `200`.
