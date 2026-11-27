# Campus Companion

> **Your Engineering Journey, Connected.**

Campus Companion is a unified, college-scoped engineering student workspace piloted for **New Horizon College of Engineering (NHCE), Bengaluru, India**, and architected for multi-college scalability.

## Features Completed

- **Phase 1 — Foundation & Core Workspace:** Tactile Campus Workspace design system, responsive shell (`AppShell`, `Sidebar`, `TopBar`, `MobileNav`), Supabase SSR auth (`/login`, `/signup`, `/reset-password`, `/auth/callback`), onboarding (`/onboarding`), profile (`/profile`), settings (`/settings`), 5-tier RBAC (`student`, `trusted_contributor`, `moderator`, `college_admin`, `platform_admin`), NHCE pilot college scope, and 7-level locked academic taxonomy (`/academics`, `/admin/academic-structure` with create/rename/deactivate & platform-admin college switcher).
- **Phase 2 — Academic & Community Resource Hub:** Full-text + facet search (`/hub` with Year, Branch, Scheme, Semester, Subject, Category, File Type, Bookmarks, and exact total pagination), 120s signed-URL previews (`/hub/resources/[id]`), student uploads up to 25 MB with XHR progress & safe `.md`/`.txt` validation (`/hub/upload`), peer resource requests with edit/cancel/fulfillment (`/hub/requests`), tamper-resistant contribution ledger, Exam Survival Mode (`/hub/exam-survival`), Lab Viva Bank (`/hub/lab-viva`), server-side Google Drive v3 folder scan/import/sync (`/admin/drive`), moderation queue with staged version promotion & archive (`/admin/moderation`), privacy-preserving college analytics (`/admin/resources`), and database-grounded Horizon lookup (`/api/horizon/query`).
- **Phase 3 — Campus Events, Opportunities & Notifications:** Campus Events directory, atomic capacity/deadline registration & cancellation (`/events`, `/events/[id]`), organizer dashboard (`/events/create`, `/events/manage`), HMAC-SHA256 signed QR attendance pass & organizer check-in, verifiable certificates, Opportunities explorer & moderation (`/opportunities`, `/opportunities/[id]`), and user-scoped in-app notifications (`/notifications`).

## Architecture & Technology Stack

- **Framework:** Next.js `15.2.4` (App Router), React `19.0.0`, TypeScript `5.8.2`
- **Styling & Icons:** Tailwind CSS v4 (`@tailwindcss/postcss`), `lucide-react`
- **Backend:** Supabase (`@supabase/supabase-js`, `@supabase/ssr`) — PostgreSQL with Row-Level Security, Auth, and private Storage (`campus-resources`)
- **External Integrations (Server-Only, Optional):** Google Drive v3 REST API (Service Account JWT or OAuth 2.0 refresh token), Gemini API (`GEMINI_API_KEY`), OCR (`OCR_PROVIDER` + `OCR_API_KEY`)

## Quick Installation & Local Development

See [SETUP_GUIDE.md](./SETUP_GUIDE.md) for the complete Windows setup walkthrough and [HANDOFF.md](./HANDOFF.md) for transfer notes.

```bash
npm.cmd ci                # Install exact dependencies from package-lock.json
copy .env.example .env.local
# Populate .env.local, then apply supabase/migrations/0001..0003 + supabase/seed.sql
npm.cmd run typecheck     # tsc --noEmit
npm.cmd run lint          # eslint .
npm.cmd run build         # next build
npm.cmd run dev           # next dev --turbopack
```

## Roadmap & Known Limitations

- **Phase 4+ (Deferred / Not Implemented):** Career tracking, skill tracking, ATS resume builder, project portfolio showcase, SGPA/CGPA planner.
- **Known Limitations:** Live Supabase, Google Drive, OCR, and Gemini flows require valid credentials in `.env.local` and have not yet been executed against a live Supabase project. See [PROJECT_STATUS.md](./PROJECT_STATUS.md).
