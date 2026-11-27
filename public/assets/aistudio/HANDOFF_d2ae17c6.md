# Developer Handoff Guide — Campus Companion

## 1. Project Overview
**Campus Companion** (*Your Engineering Journey, Connected.*) is a Next.js 15 + Supabase engineering student workspace piloted for **New Horizon College of Engineering (NHCE), Bengaluru**, with multi-college isolation enforced via PostgreSQL Row-Level Security (RLS).

## 2. Repository Structure
- `src/app/` — App Router pages and `/api/*` Route Handlers:
  - Phase 1: `/`, `/login`, `/signup`, `/reset-password`, `/auth/callback`, `/onboarding`, `/dashboard`, `/academics`, `/profile`, `/settings`, `/admin`, `/admin/academic-structure`
  - Phase 2: `/hub`, `/hub/resources/[id]`, `/hub/upload`, `/hub/requests`, `/hub/exam-survival`, `/hub/lab-viva`, `/admin/drive`, `/admin/moderation`, `/admin/resources`
  - Phase 3: `/events`, `/events/[id]`, `/events/create`, `/events/manage`, `/opportunities`, `/opportunities/[id]`, `/notifications`
- `src/components/` — Reusable UI primitives (`ui/`), shell (`layout/`), mascot/guide (`horizon/`), and feature clients (`auth/`, `profile/`, `academics/`, `hub/`, `events/`, `opportunities/`, `notifications/`, `admin/`, `settings/`).
- `src/lib/` — Env normalization (`env.ts` public, `env.server.ts` server-only), Supabase clients (`supabase/`), RBAC (`roles.ts`), validation (`validation.ts`), Drive v3 client & sync (`drive/`), processing & OCR/AI (`resources/`), QR HMAC tokens (`qr/token.ts`), Horizon guidance (`horizon/`).
- `supabase/migrations/` — Sequential SQL migrations (`0001`, `0002`, `0003`) + `supabase/seed.sql`.

## 3. Environment Variables & Secrets Hygiene
Use `.env.example` as the template for `.env.local`. **Never commit or share `.env.local`**, and never expose these server-only secrets to client code or `NEXT_PUBLIC_*`:
- `SUPABASE_SERVICE_ROLE_KEY`
- `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`
- `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_OAUTH_REFRESH_TOKEN`
- `OCR_API_KEY`, `GEMINI_API_KEY`

## 4. Database & Setup Summary
Apply `0001_phase1_foundation.sql` → `0002_phase2_resource_hub.sql` → `0003_phase3_events_opportunities.sql` → `seed.sql` in Supabase SQL Editor. See [SETUP_GUIDE.md](./SETUP_GUIDE.md) for step-by-step instructions.

## 5. Important Development Rules
- Never weaken PostgreSQL RLS or expose private Storage bucket `campus-resources` publicly.
- Never trust client payloads for `role`, `college_id`, `status = 'approved'`, `contribution_ledger`, or `event_attendance`.
- Keep all Phase 1–3 migrations append-only (`0004_*.sql` for future Phase 4 work).

## 6. Phase 4 Roadmap (Next)
- Career tracking & skill matrix
- Student project portfolio showcase
- ATS resume builder
- SGPA / CGPA academic planning tools
