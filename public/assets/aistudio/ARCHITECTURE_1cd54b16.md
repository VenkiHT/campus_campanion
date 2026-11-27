# System Architecture — Campus Companion

## 1. High-Level Architecture

Campus Companion runs on **Next.js 15 App Router** with **Supabase Auth**, **PostgreSQL + RLS**, **Private Supabase Storage**, and server-side **Google Drive v3 REST API** integration.

```text
Browser / Student & Admin UI
  ├── Workspace Shell (src/components/layout/*) + Horizon (src/components/horizon/*)
  ├── Academic Hub (/hub, /hub/resources/[id], /hub/upload, /hub/requests, /hub/exam-survival, /hub/lab-viva)
  ├── Governance (/admin, /admin/academic-structure, /admin/drive, /admin/moderation, /admin/resources)
  └── @supabase/ssr Browser Client
        │
        ▼
Next.js Server & Route Handlers
  ├── Middleware Session & Route Protection (src/middleware.ts -> src/lib/supabase/middleware.ts)
  ├── Google Drive v3 Client & Sync Service (src/lib/drive/{client,sync-service}.ts) [Server-Only]
  ├── Processing Pipeline: SHA-256, Duplicate Match, Text Extraction, OCR, AI Verification (src/lib/resources/*)
  └── Protected API Routes (/api/resources/*, /api/moderation, /api/requests, /api/lab-viva, /api/admin/drive/*, /api/horizon/query)
        │
        ▼
Supabase Platform
  ├── PostgreSQL (0001_phase1_foundation.sql + 0002_phase2_resource_hub.sql) + RLS
  └── Private Storage Bucket: campus-resources (signed URL access only)
```

## 2. Key Phase 2 Modules

- **Google Drive Sync (`src/lib/drive/`):** Uses Node `crypto` RS256 JWT assertion (Service Account) or OAuth 2.0 refresh token to obtain `drive.readonly` tokens, traverses nested folders recursively with rate-limit retry and pagination, imports permitted files into `campus-resources`, stages version updates without overwriting approved resources, and flags source-deleted files for admin review.
- **Content Processing (`src/lib/resources/processing.ts`, `processing-pipeline.ts`):**
  - Computes SHA-256 hashes for exact duplicate detection alongside Drive ID and metadata checks.
  - Extracts text from plain text/Markdown, digital PDFs (FlateDecode stream parsing), and DOCX (`word/document.xml` ZIP inflation).
  - Invokes configured OCR (`ocr_space` or `google_vision`) for scanned PDFs/images when `OCR_PROVIDER` and `OCR_API_KEY` are set.
  - Invokes Gemini (`GEMINI_API_KEY`) for advisory moderation suggestions when configured; reports `unconfigured` honestly otherwise.
- **Secure Resource Delivery (`/api/resources/[id]/access`):** Re-verifies user authentication, college scope, and approval/ownership status, records privacy-safe access events (`record_resource_access`), and returns a 120-second signed URL (or inline text / permission-aware external fallback).
