# Development Guide — Campus Companion

## 1. Prerequisites
- Node.js 20+ (environment tested with Node `v25.7.0`, npm `11.10.1`)
- Supabase project (PostgreSQL + Auth + Storage)
- Google Cloud project with **Google Drive API** enabled (for Drive scanning/import)

## 2. Environment Variables (`.env.local`)
Copy `.env.example` to `.env.local`:

```env
# Required for Auth, Database, and Private Storage
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key

# Optional server-only Supabase key for privileged background processing
SUPABASE_SERVICE_ROLE_KEY=

# Optional Google Drive API (Option A: Service Account)
GOOGLE_SERVICE_ACCOUNT_EMAIL=
GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"

# Optional Google Drive API (Option B: OAuth 2.0 Refresh Token)
GOOGLE_OAUTH_CLIENT_ID=
GOOGLE_OAUTH_CLIENT_SECRET=
GOOGLE_OAUTH_REFRESH_TOKEN=

# Optional OCR & AI Verification (Server-Only)
OCR_PROVIDER=none
OCR_API_KEY=
GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.5-flash
```

## 3. Google Drive Setup Guide

1. In Google Cloud Console, create/select a project and enable **Google Drive API**.
2. **Option A — Service Account (Recommended for controlled folder sync):**
   - Create a Service Account and generate a JSON key.
   - Set `GOOGLE_SERVICE_ACCOUNT_EMAIL` (`client_email`) and `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` (`private_key`) in `.env.local`.
   - Open the 1st Year (`1QLwB2fpusZA4W2HB00iXXOrMPrKXnZE9`) and 2nd Year (`1GlBvNNFVxTcDCqLZya23kKp22W0ETCUe`) Google Drive folders and share both **read-only (Viewer)** with the Service Account email. Do **not** make folders publicly accessible.
3. **Option B — OAuth 2.0 Refresh Token:**
   - Create an OAuth 2.0 Client ID, authorize scope `https://www.googleapis.com/auth/drive.readonly` as an administrator who has access to the folders, and set `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, and `GOOGLE_OAUTH_REFRESH_TOKEN`.
4. **Access Limitations:** Files larger than 25 MB or with Google Drive `canDownload = false` cannot be copied to Supabase Storage; restricted files are recorded as permission-aware external fallbacks.

## 4. Supabase Database & Storage Setup
1. Run [`supabase/migrations/0001_phase1_foundation.sql`](./supabase/migrations/0001_phase1_foundation.sql) in the Supabase SQL Editor.
2. Run [`supabase/migrations/0002_phase2_resource_hub.sql`](./supabase/migrations/0002_phase2_resource_hub.sql) (creates Phase 2 tables, RLS, triggers, and private bucket `campus-resources`).
3. Run [`supabase/seed.sql`](./supabase/seed.sql) to seed NHCE and the two initial Drive source configs.
4. Add `http://localhost:3000/auth/callback` to Supabase Auth Redirect URLs.

## 5. Development & Validation Commands

```bash
npm install          # Install dependencies from package-lock.json
npm run dev          # Start Next.js development server (--turbopack)
npm run typecheck    # Run tsc --noEmit
npm run lint         # Run ESLint
npm run build        # Run production build
npm run start        # Start production server
```

> **Windows Troubleshooting:** If PowerShell blocks `npm.ps1`, use `npm.cmd`. If a previous process holds an OS file lock inside `node_modules`, close locking tools (e.g., OneDrive/editors) or reboot before running `npm.cmd ci`.
