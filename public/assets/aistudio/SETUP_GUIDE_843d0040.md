# Windows Developer Setup Guide — Campus Companion

Follow these steps to set up Campus Companion cleanly on a new Windows workstation.

## 1. Required Software
1. **Git for Windows:** Install from `https://git-scm.com/download/win`.
2. **Node.js (Recommended: v20 LTS or v22 LTS; tested on v25.7.0):** Install from `https://nodejs.org/` (includes `npm`).
3. **VS Code** (recommended editor) + a **Supabase** account/project.

## 2. Repository Setup
- Extract the project archive (or `git clone <repo-url>`) into a **non-OneDrive local folder**, such as `C:\dev\Campus-Companion` (avoids OneDrive background file locks on `node_modules`).
- Open the folder in VS Code or PowerShell.

## 3. Dependency Installation
- If Windows PowerShell execution policy blocks `npm.ps1`, run `npm.cmd` instead of `npm`:
  ```powershell
  npm.cmd ci
  ```
- **Do not** run multiple `npm` commands concurrently.

## 4. Environment Configuration
1. Copy `.env.example` to `.env.local`:
   ```powershell
   Copy-Item .env.example .env.local
   ```
2. Fill in your Supabase project keys in `.env.local`:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-only; never prefix with `NEXT_PUBLIC_`)

## 5. Supabase Database & Auth Setup
In your Supabase Dashboard → **SQL Editor**, run these files **in order**:
1. `supabase/migrations/0001_phase1_foundation.sql`
2. `supabase/migrations/0002_phase2_resource_hub.sql`
3. `supabase/migrations/0003_phase3_events_opportunities.sql`
4. `supabase/seed.sql` (seeds NHCE pilot college + 1st/2nd Year Drive source records)

Then in Supabase Dashboard → **Authentication → URL Configuration**:
- Set **Site URL** to `http://localhost:3000`
- Add `http://localhost:3000/auth/callback` to **Redirect URLs**

To promote a test user to `college_admin` or `platform_admin`:
- Sign up via `/signup`, then update that user's row in `public.user_roles` in the Supabase SQL Editor.

## 6. Optional Google Drive Integration
1. Enable **Google Drive API** in Google Cloud Console.
2. **Service Account (Recommended):** Create a Service Account key JSON, set `GOOGLE_SERVICE_ACCOUNT_EMAIL` and `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` in `.env.local`, and share the 1st Year (`1QLwB2fpusZA4W2HB00iXXOrMPrKXnZE9`) and 2nd Year (`1GlBvNNFVxTcDCqLZya23kKp22W0ETCUe`) Drive folders **Viewer (read-only)** with that service account email.
3. **Or OAuth 2.0:** Set `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, and `GOOGLE_OAUTH_REFRESH_TOKEN`.

## 7. Optional AI & OCR Configuration
- **OCR:** Set `OCR_PROVIDER=ocr_space` (or `google_vision`) and `OCR_API_KEY=...` in `.env.local`.
- **AI Verification & Horizon Grounding:** Set `GEMINI_API_KEY=...` and `GEMINI_MODEL=gemini-2.5-flash`.

## 8. Local Startup & Testing
```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run build
npm.cmd run dev
```
Open `http://localhost:3000` in your browser.

## 9. Common Troubleshooting
- **`npm.ps1 cannot be loaded because running scripts is disabled`:** Use `npm.cmd` (or `npx.cmd`).
- **`EPERM` / file lock inside `node_modules`:** Ensure the project is outside OneDrive-synced `Documents`, close other VS Code/dev servers, and re-run `npm.cmd ci`.
- **Auth callback redirects to `/login?error=auth_callback_failed`:** Confirm `http://localhost:3000/auth/callback` is whitelisted in Supabase Auth Redirect URLs.
