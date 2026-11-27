-- Campus Companion Incremental Migration 002
-- Non-destructive migration:
-- 1. Ensures CSE - Data Science (br-cse-ds) branch and starter subjects are merged into workspace_store
--    (applied idempotently by server/db.ts without resetting existing data).
-- 2. Keeps all existing users, branches, resources, synced Google Drive items, and settings intact.

CREATE INDEX IF NOT EXISTS idx_users_college_branch ON users(college_id, branch_id);
