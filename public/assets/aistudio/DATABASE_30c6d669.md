# Database Architecture — Campus Companion

Migrations (apply in order):
1. [`supabase/migrations/0001_phase1_foundation.sql`](./supabase/migrations/0001_phase1_foundation.sql) (Phase 1 — preserved)
2. [`supabase/migrations/0002_phase2_resource_hub.sql`](./supabase/migrations/0002_phase2_resource_hub.sql) (Phase 2 — Resource Hub & Private Storage)
3. [`supabase/migrations/0003_phase3_events_opportunities.sql`](./supabase/migrations/0003_phase3_events_opportunities.sql) (Phase 3 — Events, QR Attendance, Certificates, Opportunities & Notifications)
4. [`supabase/seed.sql`](./supabase/seed.sql) (NHCE pilot college + 1st/2nd Year Drive source configurations)

## 1. Phase 1 Entities (Unchanged)
`public.colleges`, `public.academic_years`, `public.branches`, `public.curriculum_schemes`, `public.semesters`, `public.subjects`, `public.resource_categories`, `public.profiles`, `public.user_roles`, `public.audit_logs`.

## 2. Phase 2 Entities (`0002_phase2_resource_hub.sql`)

### Google Drive Integration (Admin-Only RLS)
- **`public.drive_sources`**: College-scoped Drive root folders (`drive_folder_id`, `year_tag`, `last_scanned_at`, `last_synced_at`, `last_sync_status`). Seeded for NHCE with 1st Year (`1QLwB2fpusZA4W2HB00iXXOrMPrKXnZE9`) and 2nd Year (`1GlBvNNFVxTcDCqLZya23kKp22W0ETCUe`).
- **`public.drive_sync_runs`**: Tracks scan, import, and sync runs with folder/file counts and errors.
- **`public.drive_discovered_items`**: Stores discovered Drive folders/files, hashes, modification times, taxonomy mapping fields, `import_status` (`discovered`, `import_pending`, `imported`, `failed`, `duplicate_candidate`, `source_deleted`, `external_only`), and `source_missing_since`.
- **`public.drive_import_logs`**: Detailed per-run and per-file event logs.

### Resource Registry, Versioning & Processing
- **`public.resources`**: Linked to the Phase 1 taxonomy (`college_id`, `academic_year_id`, `branch_id`, `scheme_id`, `semester_id`, `subject_id`, `category_id`), plus `sha256_hash`, `storage_bucket`, `storage_path`, `is_external_fallback`, `status` (`pending_review`, `ai_reviewed`, `needs_correction`, `approved`, `rejected`, `archived`), `processing_status`, `ocr_status`, `is_exam_relevant`, `is_lab_relevant`, `duplicate_of_resource_id`, `ai_verification_summary`, and a GIN-indexed `search_vector`.
- **`public.resource_versions`**: Tracks `v1..vN` storage paths and hashes so Drive edits stage `pending_review` versions without overwriting approved versions.
- **`public.resource_extracted_content`**: Stores extracted/OCR text and a GIN-indexed `search_vector`, protected by RLS mirroring the parent resource.
- **`public.resource_processing_jobs`**: Tracks `text_extraction`, `ocr`, and `ai_verification` job statuses and errors.

### Engagement, Moderation & Study Modes
- **`public.resource_bookmarks`** & **`public.resource_access_history`**: Strictly user-scoped (`user_id = auth.uid()`).
- **`public.resource_analytics_events`**: Privacy-preserving aggregate access log (no `user_id` stored; readable only by moderators/admins).
- **`public.resource_moderation_actions`**: Records moderator decisions and notes.
- **`public.resource_requests`**: College-scoped missing-material requests (`open`, `in_progress`, `fulfilled`, `closed`).
- **`public.contribution_ledger`**: Unique `(user_id, event_key)` ledger. Points (`+15`) are awarded automatically by `award_points_on_resource_approval()` trigger only when a `student_upload` transitions to `'approved'`.
- **`public.resource_feedback`**: Structured quality/utility reports (`unique (resource_id, user_id, feedback_type)`).
- **`public.lab_viva_items`**: Lab viva Q&A distinguishing `verified_academic`, `faculty_manual`, and `ai_suggestion`.

## 3. Private Storage Bucket (`campus-resources`)
- `public = false`, 25 MiB limit, restricted document/image MIME types.
- `storage.objects` RLS enforces college-scoped read (approved/own/moderator only) and scoped upload paths (`{college_id}/submissions/{user_id}/...` for students; `{college_id}/library/...` for admins).

## 4. Phase 3 Entities (`0003_phase3_events_opportunities.sql`)
- **`public.events`** & **`public.event_qr_secrets`**: Campus events (`pending_review`, `approved`, `rejected`, `cancelled`, `completed`, `archived`) with per-event HMAC secrets stored in an isolated table (`event_qr_secrets`) inaccessible to regular students.
- **`public.event_registrations`**, **`public.event_attendance`**, & **`public.event_certificates`**: Atomic `register_for_event()` and `cancel_event_registration()` RPCs (`FOR UPDATE` row lock on `events`), unique attendance records, and verifiable certificates (`certificate_code`).
- **`public.opportunities`** & **`public.opportunity_bookmarks`**: College-scoped opportunities (`internship`, `scholarship`, `hackathon`, etc.) and user bookmarks.
- **`public.notifications`**: User-isolated in-app notifications (`user_id = auth.uid()`).
- **`public.event_moderation_actions`** & **`public.opportunity_moderation_actions`**: Moderator action logs.
