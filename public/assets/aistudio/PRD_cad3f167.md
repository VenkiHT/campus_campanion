# Product Requirements Document (PRD) — Campus Companion

## 1. Product Vision

**Campus Companion** (*Your Engineering Journey, Connected.*) is a unified student workspace for engineering students, piloted at **New Horizon College of Engineering (NHCE), Bengaluru, India**, and architected for multi-college scalability.

## 2. Phase 1 Objectives (Foundation — Preserved)

- Responsive Tactile Campus Workspace shell, Supabase SSR authentication, onboarding & profile persistence, 5-tier RBAC, NHCE pilot college scoping, 7-level locked academic taxonomy, settings, and Horizon guide.

## 3. Phase 2 Objectives (Academic & Community Resource Hub)

| Capability | Phase 2 Implementation |
| --- | --- |
| Google Drive Integration | Server-side Drive v3 REST API (`service_account` or `oauth`) scanning NHCE 1st Year (`1QLwB2fpusZA4W2HB00iXXOrMPrKXnZE9`) & 2nd Year (`1GlBvNNFVxTcDCqLZya23kKp22W0ETCUe`) folders into `/admin/drive` |
| Private Storage & Access | Private `campus-resources` Supabase bucket (`public = false`), RLS policies, and 120s signed URLs via `/api/resources/[id]/access` |
| Academic Hub & Search | `/hub` with full-text search across metadata + extracted content, multi-facet filtering, sorting, pagination, bookmarks, and recent access history |
| Preview & Feedback | `/hub/resources/[id]` supporting PDF, image, and text previews, download fallback, version history, and structured quality feedback |
| Uploads & Processing | `/hub/upload` (25 MB limit, SHA-256 hashing, duplicate detection, PDF/DOCX/text extraction, configurable OCR & Gemini advisory checks) |
| Moderation & Points | `/admin/moderation` review queue, metadata reclassification, duplicate resolution, and tamper-resistant `contribution_ledger` point awards on approval |
| Resource Requests | `/hub/requests` creation, editing/closing open requests, and moderator fulfillment linking |
| Study Modes | `/hub/exam-survival` (PYQs/question papers/revision notes) & `/hub/lab-viva` (lab manuals, programs & source-labelled viva Q&A) |
| Horizon & Analytics | Database-grounded Horizon resource lookup (`/api/horizon/query`) and privacy-preserving college metrics (`/admin/resources`) |

## 4. Phase 3 Objectives (Campus Events, Opportunities & Notifications)

| Capability | Phase 3 Implementation |
| --- | --- |
| Campus Events | `/events`, `/events/[id]`, `/events/create`, `/events/manage` with categories, search, timeframe filters, atomic `register_for_event` capacity/deadline enforcement, and cancellation notifications |
| QR Attendance | Isolated `event_qr_secrets` table, opaque HMAC-SHA256 tokens (`ccqr1...`, zero PII), and organizer/moderator check-in (`/api/events/[id]/attendance`) |
| Certificates | Verifiable certificates issued strictly to eligible registered/attended participants (`/api/events/[id]/certificates`) |
| Opportunities | `/opportunities`, `/opportunities/[id]` with search, category filters, expired badges, bookmarks, authorized submission, and moderation |
| Notifications | User-isolated in-app notifications (`/notifications`, `/api/notifications`) for confirmations, updates, cancellations, and certificates |

## 5. Strict Phase Boundaries (Not Implemented)

- **Phase 4 (Deferred):** Career tracking, skill tracking, resume builder, portfolio showcase, SGPA/CGPA planning tools.
- **Phase 5–6 (Deferred):** Alumni networking and cross-campus analytics.

## 5. Non-Fabrication & Content Integrity

- Zero fabricated Drive files, curriculum records, exam dates, questions, or analytics counts are generated.
- Drive files deleted from source are flagged (`source_deleted_flag = true`) rather than auto-deleted, and changed files stage a new `resource_versions` record without silently overwriting approved material.
- AI verification outputs and unconfigured OCR/AI states are explicitly labelled.
