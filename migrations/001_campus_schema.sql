-- Campus Companion SQLite Schema Migration 001
-- Preserves all Phase 1-3 NHCE Campus Companion domain tables and adds
-- secure authentication, server-enforced RBAC, Google Drive sync inventory,
-- Exam Survival question bank, GPA projection entries, and Weekly Timetable slots.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  usn TEXT NOT NULL,
  college_id TEXT NOT NULL DEFAULT 'col-nhce',
  academic_year_id TEXT NOT NULL DEFAULT 'yr-2',
  branch_id TEXT NOT NULL DEFAULT 'br-cse',
  scheme_id TEXT NOT NULL DEFAULT 'sch-2022',
  semester_id TEXT NOT NULL DEFAULT 'sem-3',
  role TEXT NOT NULL DEFAULT 'student'
    CHECK (role IN ('student', 'trusted_contributor', 'moderator', 'college_admin', 'platform_admin')),
  compact_density INTEGER NOT NULL DEFAULT 0,
  avatar_url TEXT NOT NULL DEFAULT '/src/assets/images/avatar_student_profile_1795721283110.jpg',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS workspace_store (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS exam_survival_questions (
  id TEXT PRIMARY KEY,
  college_id TEXT NOT NULL DEFAULT 'col-nhce',
  subject_id TEXT NOT NULL,
  branch_id TEXT NOT NULL,
  semester_id TEXT NOT NULL,
  module_number INTEGER NOT NULL CHECK (module_number BETWEEN 1 AND 5),
  question_type TEXT NOT NULL CHECK (question_type IN ('important', 'pyq', 'revision')),
  question TEXT NOT NULL,
  guidance TEXT NOT NULL,
  source_label TEXT NOT NULL,
  provenance TEXT NOT NULL CHECK (provenance IN ('verified_academic', 'faculty_curated', 'ai_suggestion')),
  exam_year TEXT,
  created_by_id TEXT NOT NULL,
  created_by_name TEXT NOT NULL,
  verified_by_name TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS gpa_plans (
  user_id TEXT PRIMARY KEY,
  prior_credits REAL NOT NULL DEFAULT 40,
  prior_cgpa REAL NOT NULL DEFAULT 8.45,
  current_courses_json TEXT NOT NULL,
  projected_courses_json TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS timetable_slots (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  day_of_week TEXT NOT NULL CHECK (day_of_week IN ('Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat')),
  start_hour INTEGER NOT NULL CHECK (start_hour BETWEEN 8 AND 17),
  duration_hours INTEGER NOT NULL CHECK (duration_hours BETWEEN 1 AND 3),
  subject_id TEXT NOT NULL,
  subject_code TEXT NOT NULL,
  subject_name TEXT NOT NULL,
  slot_type TEXT NOT NULL CHECK (slot_type IN ('Theory', 'Lab')),
  room TEXT NOT NULL DEFAULT '',
  faculty TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS drive_sync_reports (
  id TEXT PRIMARY KEY,
  synced_at TEXT NOT NULL,
  triggered_by TEXT NOT NULL,
  imported_count INTEGER NOT NULL,
  duplicate_count INTEGER NOT NULL,
  skipped_count INTEGER NOT NULL,
  error_count INTEGER NOT NULL,
  report_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS security_audit_log (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT,
  action TEXT NOT NULL,
  target_id TEXT,
  outcome TEXT NOT NULL,
  detail TEXT,
  created_at TEXT NOT NULL
);
