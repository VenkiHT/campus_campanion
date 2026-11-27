import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { NHCE_SEED_STATE } from '../src/data/nhceSeed';
import type {
  CampusState,
  ExamSurvivalQuestion,
  GpaCourseEntry,
  TimetableSlot,
} from '../src/types/campus';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'campus_companion.db');
const MIGRATION_PATH = path.resolve(process.cwd(), 'migrations', '001_campus_schema.sql');
const MIGRATION_002_PATH = path.resolve(process.cwd(), 'migrations', '002_cse_ds_branch.sql');

export const CSE_DATA_SCIENCE_BRANCH = {
  id: 'br-cse-ds',
  collegeId: 'col-nhce',
  code: 'CSE-DS',
  name: 'CSE – Data Science',
  active: true,
};

export const CSE_DATA_SCIENCE_STARTER_SUBJECTS = [
  {
    id: 'sub-22cds31',
    collegeId: 'col-nhce',
    academicYearId: 'yr-2',
    branchId: 'br-cse-ds',
    schemeId: 'sch-2022',
    semesterId: 'sem-3',
    code: '22CDS31',
    name: 'Data Science Foundations & Python Analytics',
    credits: 4,
    active: true,
  },
  {
    id: 'sub-22cds32',
    collegeId: 'col-nhce',
    academicYearId: 'yr-2',
    branchId: 'br-cse-ds',
    schemeId: 'sch-2022',
    semesterId: 'sem-3',
    code: '22CDS32',
    name: 'Probability, Statistics & Data Visualization',
    credits: 4,
    active: true,
  },
  {
    id: 'sub-24cds31',
    collegeId: 'col-nhce',
    academicYearId: 'yr-2',
    branchId: 'br-cse-ds',
    schemeId: 'sch-2024',
    semesterId: 'sem-3',
    code: '24CDS31',
    name: 'Exploratory Data Analysis & Statistical Computing',
    credits: 4,
    active: true,
  },
];

/**
 * Pure, idempotent helper that merges the CSE - Data Science branch and starter
 * subjects into shared campus taxonomy without altering or duplicating existing records.
 */
export function mergeCseDataScienceTaxonomy(
  shared: Omit<CampusState, 'profile'>
): { updated: Omit<CampusState, 'profile'>; changed: boolean } {
  let changed = false;
  const branches = [...shared.branches];
  const hasCseDs = branches.some(
    (b) => b.id === CSE_DATA_SCIENCE_BRANCH.id || b.code.toUpperCase() === 'CSE-DS'
  );
  if (!hasCseDs) {
    const cseIdx = branches.findIndex((b) => b.id === 'br-cse');
    if (cseIdx >= 0) {
      branches.splice(cseIdx + 1, 0, { ...CSE_DATA_SCIENCE_BRANCH });
    } else {
      branches.push({ ...CSE_DATA_SCIENCE_BRANCH });
    }
    changed = true;
  }

  const subjects = [...shared.subjects];
  const existingSubIds = new Set(subjects.map((s) => s.id));
  for (const starter of CSE_DATA_SCIENCE_STARTER_SUBJECTS) {
    if (!existingSubIds.has(starter.id)) {
      subjects.push({ ...starter });
      existingSubIds.add(starter.id);
      changed = true;
    }
  }

  return {
    updated: changed ? { ...shared, branches, subjects } : shared,
    changed,
  };
}

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

  const migrationSql = fs.readFileSync(MIGRATION_PATH, 'utf8');
  db.exec(migrationSql);

  const applied = db
    .prepare('SELECT version FROM schema_migrations WHERE version = ?')
    .get('001_campus_schema') as { version: string } | undefined;

  if (!applied) {
    db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(
      '001_campus_schema',
      new Date().toISOString()
    );
  }

  dbInstance = db;
  seedDefaultsIfEmpty(db);
  applyCseDataScienceMigration(db);
  return db;
}

function applyCseDataScienceMigration(db: DatabaseSync): void {
  if (fs.existsSync(MIGRATION_002_PATH)) {
    const sql002 = fs.readFileSync(MIGRATION_002_PATH, 'utf8');
    db.exec(sql002);
  }

  const row = db
    .prepare('SELECT value_json FROM workspace_store WHERE key = ?')
    .get('campus_shared_state') as { value_json: string } | undefined;

  if (row) {
    const shared = JSON.parse(row.value_json) as Omit<CampusState, 'profile'>;
    const { updated, changed } = mergeCseDataScienceTaxonomy(shared);
    if (changed) {
      db.prepare(
        'UPDATE workspace_store SET value_json = ?, updated_at = ? WHERE key = ?'
      ).run(JSON.stringify(updated), new Date().toISOString(), 'campus_shared_state');
    }
  }

  const applied002 = db
    .prepare('SELECT version FROM schema_migrations WHERE version = ?')
    .get('002_cse_ds_branch') as { version: string } | undefined;

  if (!applied002) {
    db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(
      '002_cse_ds_branch',
      new Date().toISOString()
    );
  }
}

export const DEFAULT_CURRENT_GPA_COURSES: GpaCourseEntry[] = [
  { id: 'gpa-1', subjectCode: '24MAC31', subjectName: 'Engineering Mathematics III', credits: 4, grade: 'A+' },
  { id: 'gpa-2', subjectCode: '22CSE31', subjectName: 'Applied Data Structures', credits: 4, grade: 'O' },
  { id: 'gpa-3', subjectCode: '24CSK33', subjectName: 'Digital Logic & Computer Org', credits: 4, grade: 'A' },
  { id: 'gpa-4', subjectCode: '24CSK34', subjectName: 'Optimization Techniques', credits: 3, grade: 'A+' },
  { id: 'gpa-5', subjectCode: '22CSE35', subjectName: 'Software Engineering & PM', credits: 3, grade: 'A' },
  { id: 'gpa-6', subjectCode: '22CSE36', subjectName: 'Web Design Lab', credits: 2, grade: 'O' },
];

export const DEFAULT_PROJECTED_GPA_COURSES: GpaCourseEntry[] = [
  { id: 'proj-1', subjectCode: '22CSE41', subjectName: 'Database Management Systems', credits: 4, grade: 'A+' },
  { id: 'proj-2', subjectCode: '22CSE42', subjectName: 'Design & Analysis of Algorithms', credits: 4, grade: 'O' },
  { id: 'proj-3', subjectCode: '22CSE43', subjectName: 'Microcontrollers & Embedded Lab', credits: 3, grade: 'A' },
  { id: 'proj-4', subjectCode: '22CSE44', subjectName: 'Operating Systems Lab', credits: 2, grade: 'O' },
];

export const DEFAULT_TIMETABLE_TEMPLATE: Omit<TimetableSlot, 'id' | 'userId'>[] = [
  { dayOfWeek: 'Mon', startHour: 9, durationHours: 1, subjectId: 'sub-22cse31', subjectCode: '22CSE31', subjectName: 'Data Structures & Applications', slotType: 'Theory', room: 'C-304', faculty: 'Prof. Ramesh Kulkarni' },
  { dayOfWeek: 'Mon', startHour: 11, durationHours: 1, subjectId: 'sub-24csk33', subjectCode: '24CSK33', subjectName: 'Digital Logic & Design', slotType: 'Theory', room: 'C-304', faculty: 'Dr. Kavitha S.' },
  { dayOfWeek: 'Tue', startHour: 10, durationHours: 2, subjectId: 'sub-22cse31', subjectCode: '22CSE31', subjectName: 'Data Structures Lab (C)', slotType: 'Lab', room: 'CSE Lab 2', faculty: 'Prof. Ramesh Kulkarni' },
  { dayOfWeek: 'Wed', startHour: 9, durationHours: 1, subjectId: 'sub-24mac31', subjectCode: '24MAC31', subjectName: 'Numerical Methods & Interpolation', slotType: 'Theory', room: 'B-201', faculty: 'Dr. S. Narayanan' },
  { dayOfWeek: 'Thu', startHour: 14, durationHours: 2, subjectId: 'sub-22cse36', subjectCode: '22CSE36', subjectName: 'Web Design Practical', slotType: 'Lab', room: 'Web Studio 1', faculty: 'Prof. Deepa M.' },
  { dayOfWeek: 'Fri', startHour: 10, durationHours: 1, subjectId: 'sub-24csk34', subjectCode: '24CSK34', subjectName: 'Optimization Techniques', slotType: 'Theory', room: 'C-302', faculty: 'Prof. Arvind Menon' },
];

const SEED_EXAM_SURVIVAL_QUESTIONS: ExamSurvivalQuestion[] = [
  {
    id: 'esq-1',
    collegeId: 'col-nhce',
    subjectId: 'sub-24mac31',
    branchId: 'br-cse',
    semesterId: 'sem-3',
    moduleNumber: 1,
    questionType: 'pyq',
    question: 'Use Newton-Raphson method to find a real root of x·sin(x) + cos(x) = 0 near x0 = π correct to four decimal places.',
    guidance: 'Compute f(x) and f′(x) = x·cos(x). Iterate x_{n+1} = x_n - f(x_n)/f′(x_n) until |x_{n+1} - x_n| < 0.00005. Frequently asked in 24MAC31 CIE-1 & SEE Part B.',
    sourceLabel: 'NHCE 24MAC31 Module 1 Question Bank (Drive)',
    provenance: 'verified_academic',
    examYear: '2025',
    createdById: 'usr-mod-1',
    createdByName: 'Prof. S. Narayanan',
    verifiedByName: 'Prof. S. Narayanan',
    createdAt: '2026-11-18T10:00:00+05:30',
  },
  {
    id: 'esq-2',
    collegeId: 'col-nhce',
    subjectId: 'sub-24csk33',
    branchId: 'br-cse',
    semesterId: 'sem-3',
    moduleNumber: 2,
    questionType: 'important',
    question: 'Simplify F(A,B,C,D) = Σm(0,1,2,5,8,9,10) + d(3,7) using a 4-variable Karnaugh Map and realize with NAND gates only.',
    guidance: 'Include don’t-care minterms only when they double an implicant group size. Convert final SOP expression using double-inversion De Morgan’s identity.',
    sourceLabel: '24CSK33 Digital Logic Module 2 Notes (Drive)',
    provenance: 'faculty_curated',
    examYear: '2025',
    createdById: 'usr-mod-1',
    createdByName: 'Dr. Kavitha S.',
    verifiedByName: 'Dr. Kavitha S.',
    createdAt: '2026-11-19T11:30:00+05:30',
  },
  {
    id: 'esq-3',
    collegeId: 'col-nhce',
    subjectId: 'sub-24csk34',
    branchId: 'br-cse',
    semesterId: 'sem-3',
    moduleNumber: 2,
    questionType: 'important',
    question: 'Solve a Linear Programming Problem using the Simplex Method and identify when an alternate optimal solution or unboundedness occurs.',
    guidance: 'Check net evaluation row (Zj - Cj). Zero under a non-basic variable at optimality signals alternate optima; no positive entry in the pivot column signals unboundedness.',
    sourceLabel: '24CSK34 Simplex Method Extra Question (Drive)',
    provenance: 'verified_academic',
    examYear: '2025',
    createdById: 'usr-mod-1',
    createdByName: 'Prof. Arvind Menon',
    verifiedByName: 'Prof. Arvind Menon',
    createdAt: '2026-11-20T09:00:00+05:30',
  },
  {
    id: 'esq-4',
    collegeId: 'col-nhce',
    subjectId: 'sub-22cse32',
    branchId: 'br-cse',
    semesterId: 'sem-3',
    moduleNumber: 3,
    questionType: 'pyq',
    question: 'Given Allocation, Max, and Available matrices for 5 processes and 3 resource types, apply Banker’s Safety Algorithm to determine whether the system is in a safe state.',
    guidance: 'Always write the Need = Max - Allocation matrix first, then track Work and Finish[] step by step showing the exact safe sequence <P_i, ...>.',
    sourceLabel: 'NHCE 22CSE32 SEE Archive (2023–2025)',
    provenance: 'verified_academic',
    examYear: '2024',
    createdById: 'usr-mod-1',
    createdByName: 'Prof. Ramesh Kulkarni',
    verifiedByName: 'Prof. Ramesh Kulkarni',
    createdAt: '2026-11-21T14:00:00+05:30',
  },
  {
    id: 'esq-5',
    collegeId: 'col-nhce',
    subjectId: 'sub-22cse31',
    branchId: 'br-cse',
    semesterId: 'sem-3',
    moduleNumber: 4,
    questionType: 'revision',
    question: 'Compare AVL Tree rotations (LL, RR, LR, RL) and trace insertions of keys 30, 20, 10, 25, 40, 50 showing balance factors at each step.',
    guidance: 'Remember Balance Factor = height(left) - height(right). Trigger rebalancing on the deepest ancestor whose |BF| becomes 2.',
    sourceLabel: 'Practice Study Prompt (Unverified AI Suggestion)',
    provenance: 'ai_suggestion',
    createdById: 'system-study',
    createdByName: 'Horizon Study Draft (Unverified)',
    createdAt: '2026-11-22T16:15:00+05:30',
  },
  {
    id: 'esq-6',
    collegeId: 'col-nhce',
    subjectId: 'sub-22mat11',
    branchId: 'br-cse',
    semesterId: 'sem-1',
    moduleNumber: 1,
    questionType: 'pyq',
    question: 'Find the angle between the polar curves r = a(1 + cos θ) and r = b(1 - cos θ) and verify whether they intersect orthogonally.',
    guidance: 'Compute tan φ = r·dθ/dr for both curves using logarithmic differentiation, then evaluate |φ1 - φ2| at the intersection point.',
    sourceLabel: '1st ODD Semester Question Papers 2022–23 (Drive)',
    provenance: 'verified_academic',
    examYear: '2023',
    createdById: 'usr-mod-1',
    createdByName: 'NHCE Basic Sciences Dept',
    verifiedByName: 'NHCE Basic Sciences Dept',
    createdAt: '2026-11-15T10:30:00+05:30',
  },
];

function getInitialSharedCampusData(): Omit<CampusState, 'profile'> {
  const seed = structuredClone(NHCE_SEED_STATE);

  // Add the authentic NHCE subjects matching both real Google Drive folders while preserving existing seed subjects
  const driveAlignedSubjects = [
    {
      id: 'sub-22phy12',
      collegeId: 'col-nhce',
      academicYearId: 'yr-1',
      branchId: 'br-cse',
      schemeId: 'sch-2022',
      semesterId: 'sem-2',
      code: '22PHY12',
      name: 'Engineering Physics (Physics Cycle)',
      credits: 4,
      active: true,
    },
    {
      id: 'sub-22pop13',
      collegeId: 'col-nhce',
      academicYearId: 'yr-1',
      branchId: 'br-cse',
      schemeId: 'sch-2022',
      semesterId: 'sem-1',
      code: '22POP13',
      name: 'Python Programming & Lab',
      credits: 3,
      active: true,
    },
    {
      id: 'sub-24mac31',
      collegeId: 'col-nhce',
      academicYearId: 'yr-2',
      branchId: 'br-cse',
      schemeId: 'sch-2024',
      semesterId: 'sem-3',
      code: '24MAC31',
      name: 'Numerical Solutions & Engineering Math III',
      credits: 4,
      active: true,
    },
    {
      id: 'sub-24csk33',
      collegeId: 'col-nhce',
      academicYearId: 'yr-2',
      branchId: 'br-cse',
      schemeId: 'sch-2024',
      semesterId: 'sem-3',
      code: '24CSK33',
      name: 'Digital Logic & Verilog Basics',
      credits: 4,
      active: true,
    },
    {
      id: 'sub-24csk34',
      collegeId: 'col-nhce',
      academicYearId: 'yr-2',
      branchId: 'br-cse',
      schemeId: 'sch-2024',
      semesterId: 'sem-3',
      code: '24CSK34',
      name: 'Optimization Techniques (OT)',
      credits: 3,
      active: true,
    },
    {
      id: 'sub-22cse35',
      collegeId: 'col-nhce',
      academicYearId: 'yr-2',
      branchId: 'br-cse',
      schemeId: 'sch-2022',
      semesterId: 'sem-3',
      code: '22CSE35',
      name: 'Software Engineering & Project Management',
      credits: 3,
      active: true,
    },
    {
      id: 'sub-22cse36',
      collegeId: 'col-nhce',
      academicYearId: 'yr-2',
      branchId: 'br-cse',
      schemeId: 'sch-2022',
      semesterId: 'sem-3',
      code: '22CSE36',
      name: 'Web Design & Development Lab',
      credits: 2,
      active: true,
    },
    {
      id: 'sub-22csk37',
      collegeId: 'col-nhce',
      academicYearId: 'yr-2',
      branchId: 'br-cse',
      schemeId: 'sch-2022',
      semesterId: 'sem-3',
      code: '22CSK37',
      name: 'Design Thinking Fundamentals (DTF)',
      credits: 2,
      active: true,
    },
  ];

  const existingIds = new Set(seed.subjects.map((s) => s.id));
  for (const sub of driveAlignedSubjects) {
    if (!existingIds.has(sub.id)) {
      seed.subjects.push(sub);
    }
  }

  const { profile: _omit, ...shared } = seed;
  return shared;
}

function seedDefaultsIfEmpty(db: DatabaseSync): void {
  const existingStore = db
    .prepare('SELECT key FROM workspace_store WHERE key = ?')
    .get('campus_shared_state');

  if (!existingStore) {
    const shared = getInitialSharedCampusData();
    db.prepare(
      'INSERT INTO workspace_store (key, value_json, updated_at) VALUES (?, ?, ?)'
    ).run('campus_shared_state', JSON.stringify(shared), new Date().toISOString());
  }

  const qCount = db
    .prepare('SELECT COUNT(*) as c FROM exam_survival_questions')
    .get() as { c: number };
  if (qCount.c === 0) {
    const insert = db.prepare(`
      INSERT INTO exam_survival_questions (
        id, college_id, subject_id, branch_id, semester_id, module_number,
        question_type, question, guidance, source_label, provenance, exam_year,
        created_by_id, created_by_name, verified_by_name, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const q of SEED_EXAM_SURVIVAL_QUESTIONS) {
      insert.run(
        q.id,
        q.collegeId,
        q.subjectId,
        q.branchId,
        q.semesterId,
        q.moduleNumber,
        q.questionType,
        q.question,
        q.guidance,
        q.sourceLabel,
        q.provenance,
        q.examYear ?? null,
        q.createdById,
        q.createdByName,
        q.verifiedByName ?? null,
        q.createdAt
      );
    }
  }
}

export function readSharedCampusData(): Omit<CampusState, 'profile'> {
  const db = getDb();
  const row = db
    .prepare('SELECT value_json FROM workspace_store WHERE key = ?')
    .get('campus_shared_state') as { value_json: string } | undefined;
  if (!row) {
    const initial = getInitialSharedCampusData();
    writeSharedCampusData(initial);
    return initial;
  }
  return JSON.parse(row.value_json) as Omit<CampusState, 'profile'>;
}

export function writeSharedCampusData(data: Omit<CampusState, 'profile'>): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO workspace_store (key, value_json, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
  ).run('campus_shared_state', JSON.stringify(data), new Date().toISOString());
}

export function appendSecurityAudit(entry: {
  actorUserId: string | null;
  action: string;
  targetId?: string;
  outcome: 'allowed' | 'denied';
  detail?: string;
}): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO security_audit_log (id, actor_user_id, action, target_id, outcome, detail, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `aud-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    entry.actorUserId,
    entry.action,
    entry.targetId ?? null,
    entry.outcome,
    entry.detail ?? null,
    new Date().toISOString()
  );
}
