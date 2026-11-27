import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { createServer as createViteServer } from 'vite';
import {
  appendSecurityAudit,
  DEFAULT_CURRENT_GPA_COURSES,
  DEFAULT_PROJECTED_GPA_COURSES,
  getDb,
  readSharedCampusData,
  writeSharedCampusData,
} from './server/db';
import {
  attachSessionUser,
  clearSessionCookie,
  consumePasswordResetToken,
  createPasswordResetToken,
  createSessionForUser,
  hasAnyAdminAccount,
  hashPassword,
  initializeUserPersonalData,
  mapDbUserToProfile,
  requireAuth,
  requireRoles,
  revokeSessionByHash,
  setSessionCookie,
  verifyCsrfProtection,
  verifyPassword,
  type AuthenticatedRequest,
} from './server/auth';
import { getLatestDriveSyncReport, runLiveNhceDriveSync } from './server/driveSync';
import {
  deleteManagedAvatarFile,
  resolveSafeAvatarFilePath,
  saveUserAvatarFile,
  validateAndDecodeAvatarDataUrl,
} from './server/avatarStorage';
import {
  attemptEventRegistration,
  cancelEventRegistration,
  computeApprovalPointsAward,
  generateCertificateCode,
} from './src/lib/campusLogic';
import type {
  AcademicResource,
  CampusEvent,
  ExamSurvivalQuestion,
  GpaCourseEntry,
  GpaPlanState,
  NotificationItem,
  ResourceStatus,
  TimetableSlot,
  UserRole,
} from './src/types/campus';

const PORT = Number(process.env.PORT) || 3000;
const VALID_ROLES: UserRole[] = [
  'student',
  'trusted_contributor',
  'moderator',
  'college_admin',
  'platform_admin',
];

function appendNotification(
  notifications: NotificationItem[],
  userId: string,
  title: string,
  body: string,
  category: NotificationItem['category']
): NotificationItem[] {
  return [
    {
      id: `not-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      userId,
      title,
      body,
      category,
      createdAt: new Date().toISOString(),
      read: false,
    },
    ...notifications,
  ];
}

function getExamSurvivalQuestions(): ExamSurvivalQuestion[] {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM exam_survival_questions ORDER BY created_at DESC')
    .all() as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    collegeId: String(r.college_id),
    subjectId: String(r.subject_id),
    branchId: String(r.branch_id),
    semesterId: String(r.semester_id),
    moduleNumber: Number(r.module_number),
    questionType: r.question_type as ExamSurvivalQuestion['questionType'],
    question: String(r.question),
    guidance: String(r.guidance),
    sourceLabel: String(r.source_label),
    provenance: r.provenance as ExamSurvivalQuestion['provenance'],
    examYear: r.exam_year ? String(r.exam_year) : undefined,
    createdById: String(r.created_by_id),
    createdByName: String(r.created_by_name),
    verifiedByName: r.verified_by_name ? String(r.verified_by_name) : undefined,
    createdAt: String(r.created_at),
  }));
}

function getUserGpaPlan(userId: string): GpaPlanState {
  const db = getDb();
  initializeUserPersonalData(userId);
  const row = db
    .prepare('SELECT * FROM gpa_plans WHERE user_id = ?')
    .get(userId) as
    | {
        prior_credits: number;
        prior_cgpa: number;
        current_courses_json: string;
        projected_courses_json: string;
      }
    | undefined;
  if (!row) {
    return {
      priorCredits: 40,
      priorCgpa: 8.45,
      currentCourses: DEFAULT_CURRENT_GPA_COURSES,
      projectedCourses: DEFAULT_PROJECTED_GPA_COURSES,
    };
  }
  return {
    priorCredits: row.prior_credits,
    priorCgpa: row.prior_cgpa,
    currentCourses: JSON.parse(row.current_courses_json) as GpaCourseEntry[],
    projectedCourses: JSON.parse(row.projected_courses_json) as GpaCourseEntry[],
  };
}

function getUserTimetableSlots(userId: string): TimetableSlot[] {
  const db = getDb();
  initializeUserPersonalData(userId);
  const rows = db
    .prepare('SELECT * FROM timetable_slots WHERE user_id = ? ORDER BY start_hour ASC')
    .all(userId) as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    userId: String(r.user_id),
    dayOfWeek: r.day_of_week as TimetableSlot['dayOfWeek'],
    startHour: Number(r.start_hour),
    durationHours: Number(r.duration_hours),
    subjectId: String(r.subject_id),
    subjectCode: String(r.subject_code),
    subjectName: String(r.subject_name),
    slotType: r.slot_type as TimetableSlot['slotType'],
    room: String(r.room || ''),
    faculty: String(r.faculty || ''),
  }));
}

export function createCampusApp() {
  getDb(); // Ensure schema migrations run before serving traffic

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));
  app.use('/api', verifyCsrfProtection);
  app.use('/api', attachSessionUser);

  /* ========================================
     PUBLIC AVATAR FILE STREAMING (CONFINED)
     ======================================== */

  app.get('/api/avatars/:fileName', (req, res) => {
    const fileName = String(req.params.fileName || '').trim();
    const resolved = resolveSafeAvatarFilePath(fileName);
    if (!resolved.ok || !fs.existsSync(resolved.filePath)) {
      res.status(404).json({ error: 'Profile photo not found.' });
      return;
    }
    res.setHeader('Content-Type', resolved.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(resolved.filePath);
  });

  /* ========================================
     AUTHENTICATION ROUTES (REAL SCRYPT + DB)
     ======================================== */

  app.get('/api/auth/me', (req: AuthenticatedRequest, res) => {
    res.json({
      authenticated: Boolean(req.user),
      user: req.user ?? null,
      bootstrapAdminAvailable: !hasAnyAdminAccount(),
      passcodeConfigured: Boolean(process.env.CAMPUS_ADMIN_PASSCODE?.trim()),
    });
  });

  app.post('/api/auth/register', (req: AuthenticatedRequest, res) => {
    const { email, password, name, usn, branchId, semesterId, schemeId } = req.body ?? {};
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const cleanName = typeof name === 'string' ? name.trim() : '';
    const cleanUsn = typeof usn === 'string' ? usn.trim().toUpperCase() : '';

    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      return;
    }
    if (!cleanName || cleanName.length < 2) {
      res.status(400).json({ error: 'Full name is required.' });
      return;
    }
    if (!cleanUsn || cleanUsn.length < 5) {
      res.status(400).json({ error: 'Please provide a valid NHCE USN (e.g., 1NH24CS042).' });
      return;
    }

    // Security invariant: self-registration ALWAYS assigns the least-privilege 'student' role.
    if (req.body?.role && req.body.role !== 'student') {
      appendSecurityAudit({
        actorUserId: null,
        action: 'register_role_escalation_attempt',
        outcome: 'denied',
        detail: `Client attempted self-registration with role=${String(req.body.role)}`,
      });
    }

    const db = getDb();
    const existing = db
      .prepare('SELECT id FROM users WHERE email = ?')
      .get(normalizedEmail);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const sharedForValidation = readSharedCampusData();
    const activeBranchIds = new Set(
      sharedForValidation.branches.filter((b) => b.active).map((b) => b.id)
    );
    const requestedBranchId = typeof branchId === 'string' && branchId ? branchId : 'br-cse';
    if (!activeBranchIds.has(requestedBranchId)) {
      res.status(400).json({ error: 'Selected engineering branch is not valid.' });
      return;
    }

    const userId = `usr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const now = new Date().toISOString();
    const passwordHash = hashPassword(password);
    const safeSem = typeof semesterId === 'string' && semesterId ? semesterId : 'sem-3';
    const academicYearId =
      safeSem === 'sem-1' || safeSem === 'sem-2'
        ? 'yr-1'
        : safeSem === 'sem-3' || safeSem === 'sem-4'
        ? 'yr-2'
        : 'yr-3';

    db.prepare(
      `INSERT INTO users (
        id, email, password_hash, name, usn, college_id, academic_year_id,
        branch_id, scheme_id, semester_id, role, compact_density, avatar_url, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'col-nhce', ?, ?, ?, ?, 'student', 0, '', ?, ?)`
    ).run(
      userId,
      normalizedEmail,
      passwordHash,
      cleanName,
      cleanUsn,
      academicYearId,
      requestedBranchId,
      typeof schemeId === 'string' && schemeId ? schemeId : 'sch-2022',
      safeSem,
      now,
      now
    );

    initializeUserPersonalData(userId);
    const rawToken = createSessionForUser(userId);
    setSessionCookie(req, res, rawToken);

    const createdRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
    const profile = mapDbUserToProfile(createdRow);

    // Welcome notification scoped to this user
    const shared = readSharedCampusData();
    shared.notifications = appendNotification(
      shared.notifications,
      userId,
      'Welcome to Campus Companion (NHCE)',
      'Your student account is active. Browse NHCE Google Drive resources, Exam Survival packs, and campus events.',
      'system'
    );
    writeSharedCampusData(shared);

    res.status(201).json({
      user: profile,
      token: rawToken,
      bootstrapAdminAvailable: !hasAnyAdminAccount(),
    });
  });

  app.post('/api/auth/login', (req: AuthenticatedRequest, res) => {
    const { email, password } = req.body ?? {};
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!normalizedEmail || typeof password !== 'string' || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const db = getDb();
    const row = db
      .prepare('SELECT * FROM users WHERE email = ?')
      .get(normalizedEmail) as any;

    if (!row || !verifyPassword(password, row.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    initializeUserPersonalData(row.id);
    const rawToken = createSessionForUser(row.id);
    setSessionCookie(req, res, rawToken);

    res.json({
      user: mapDbUserToProfile(row),
      token: rawToken,
      bootstrapAdminAvailable: !hasAnyAdminAccount(),
    });
  });

  app.post('/api/auth/logout', (req: AuthenticatedRequest, res) => {
    if (req.sessionTokenHash) {
      revokeSessionByHash(req.sessionTokenHash);
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.post('/api/auth/password-reset/request', (req, res) => {
    const { email } = req.body ?? {};
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!normalizedEmail) {
      res.status(400).json({ error: 'Please enter your registered email address.' });
      return;
    }

    const db = getDb();
    const row = db
      .prepare('SELECT id FROM users WHERE email = ?')
      .get(normalizedEmail) as { id: string } | undefined;

    if (!row) {
      // Uniform response avoids email enumeration
      res.json({
        ok: true,
        message: 'If an account matches that email, a password reset code has been generated.',
      });
      return;
    }

    const token = createPasswordResetToken(row.id);
    const smtpConfigured = Boolean(process.env.SMTP_HOST?.trim());

    res.json({
      ok: true,
      message: smtpConfigured
        ? 'A password reset link has been emailed to your address.'
        : 'SMTP mail delivery is not configured in this preview environment. Use the one-time reset code below within 15 minutes.',
      previewResetToken: smtpConfigured ? undefined : token,
    });
  });

  app.post('/api/auth/password-reset/confirm', (req, res) => {
    const { token, newPassword } = req.body ?? {};
    if (typeof token !== 'string' || !token.trim()) {
      res.status(400).json({ error: 'Reset code is required.' });
      return;
    }
    if (typeof newPassword !== 'string' || newPassword.length < 8) {
      res.status(400).json({ error: 'New password must be at least 8 characters long.' });
      return;
    }
    const result = consumePasswordResetToken(token, newPassword);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ ok: true, message: 'Password updated successfully. Please sign in with your new password.' });
  });

  /**
   * One-time initial College Admin claim/bootstrap route.
   * Locks permanently once any college_admin/platform_admin exists (unless CAMPUS_ADMIN_PASSCODE matches).
   */
  app.post('/api/auth/bootstrap-admin', requireAuth, (req: AuthenticatedRequest, res) => {
    const configuredPasscode = process.env.CAMPUS_ADMIN_PASSCODE?.trim();
    const providedPasscode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    const adminAlreadyExists = hasAnyAdminAccount();

    if (configuredPasscode) {
      if (!providedPasscode || providedPasscode !== configuredPasscode) {
        appendSecurityAudit({
          actorUserId: req.user!.id,
          action: 'bootstrap_admin_invalid_passcode',
          outcome: 'denied',
        });
        res.status(403).json({ error: 'Invalid administrator setup passcode.' });
        return;
      }
    } else if (adminAlreadyExists) {
      appendSecurityAudit({
        actorUserId: req.user!.id,
        action: 'bootstrap_admin_already_claimed',
        outcome: 'denied',
      });
      res.status(403).json({
        error: 'Initial College Admin has already been claimed. Ask an existing College Admin to assign roles.',
      });
      return;
    }

    const db = getDb();
    db.prepare('UPDATE users SET role = ?, updated_at = ? WHERE id = ?').run(
      'college_admin',
      new Date().toISOString(),
      req.user!.id
    );
    appendSecurityAudit({
      actorUserId: req.user!.id,
      action: 'bootstrap_admin_claim',
      outcome: 'allowed',
      detail: 'Initial College Admin bootstrapped securely',
    });

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id) as any;
    res.json({ user: mapDbUserToProfile(updated), bootstrapAdminAvailable: false });
  });

  /* ========================================
     WORKSPACE BOOTSTRAP & PROFILE ROUTES
     ======================================== */

  app.get('/api/workspace', requireAuth, (req: AuthenticatedRequest, res) => {
    const shared = readSharedCampusData();
    const user = req.user!;
    const isModOrAdmin = ['moderator', 'college_admin', 'platform_admin'].includes(user.role);

    // Enforce server-side visibility: students only see approved resources + their own uploads
    const visibleResources = shared.resources.filter(
      (r) =>
        r.collegeId === user.collegeId &&
        (r.status === 'approved' || isModOrAdmin || r.uploadedById === user.id)
    );

    // Strip server QR secrets for non-organizers!
    const canSeeQrSecrets = user.role !== 'student';
    const safeEvents = shared.events
      .filter((e) => e.collegeId === user.collegeId)
      .map((e) => (canSeeQrSecrets ? e : { ...e, qrSecretSalt: '' }));

    // Isolate notifications strictly to the authenticated user
    const userNotifications = shared.notifications.filter((n) => n.userId === user.id);

    // Map contributor avatars within the user's college so uploaded photos display across cards/modals
    const db = getDb();
    const avatarRows = db
      .prepare('SELECT id, avatar_url FROM users WHERE college_id = ?')
      .all(user.collegeId) as { id: string; avatar_url: string }[];
    const userAvatars: Record<string, string> = {};
    for (const row of avatarRows) {
      if (row.avatar_url && row.avatar_url.startsWith('/api/avatars/')) {
        userAvatars[row.id] = row.avatar_url;
      }
    }

    res.json({
      state: {
        ...shared,
        profile: user,
        resources: visibleResources,
        events: safeEvents,
        notifications: userNotifications,
      },
      userAvatars,
      examSurvivalQuestions: getExamSurvivalQuestions(),
      gpaPlan: getUserGpaPlan(user.id),
      timetableSlots: getUserTimetableSlots(user.id),
      latestDriveReport: getLatestDriveSyncReport(),
    });
  });

  app.patch('/api/profile', requireAuth, (req: AuthenticatedRequest, res) => {
    // Explicitly block self-role modification
    if (req.body && ('role' in req.body || 'collegeId' in req.body)) {
      appendSecurityAudit({
        actorUserId: req.user!.id,
        action: 'profile_self_role_escalation_blocked',
        outcome: 'denied',
        detail: `Attempted to modify restricted field via /api/profile`,
      });
      res.status(403).json({
        error: 'Users cannot modify their own role or college scope. Roles must be assigned by an authorized administrator.',
      });
      return;
    }

    const { name, usn, branchId, semesterId, schemeId, compactDensity } = req.body ?? {};
    const db = getDb();
    const current = req.user!;
    const shared = readSharedCampusData();
    const activeBranchIds = new Set(
      shared.branches.filter((b) => b.active).map((b) => b.id)
    );
    const nextName = typeof name === 'string' && name.trim() ? name.trim() : current.name;
    const nextUsn = typeof usn === 'string' && usn.trim() ? usn.trim().toUpperCase() : current.usn;
    const nextBranch = typeof branchId === 'string' && branchId ? branchId : current.branchId;
    if (!activeBranchIds.has(nextBranch)) {
      res.status(400).json({ error: 'Selected engineering branch is not valid.' });
      return;
    }
    const nextSem = typeof semesterId === 'string' && semesterId ? semesterId : current.semesterId;
    const nextScheme = typeof schemeId === 'string' && schemeId ? schemeId : current.schemeId;
    const nextYear =
      nextSem === 'sem-1' || nextSem === 'sem-2'
        ? 'yr-1'
        : nextSem === 'sem-3' || nextSem === 'sem-4'
        ? 'yr-2'
        : 'yr-3';
    const nextCompact =
      typeof compactDensity === 'boolean'
        ? compactDensity
          ? 1
          : 0
        : current.compactDensity
        ? 1
        : 0;

    db.prepare(
      `UPDATE users
       SET name = ?, usn = ?, academic_year_id = ?, branch_id = ?, scheme_id = ?, semester_id = ?, compact_density = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      nextName,
      nextUsn,
      nextYear,
      nextBranch,
      nextScheme,
      nextSem,
      nextCompact,
      new Date().toISOString(),
      current.id
    );

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(current.id) as any;
    res.json({ user: mapDbUserToProfile(updated) });
  });

  app.post('/api/profile/avatar', requireAuth, (req: AuthenticatedRequest, res) => {
    const actor = req.user!;
    if (req.body && typeof req.body.userId === 'string' && req.body.userId !== actor.id) {
      appendSecurityAudit({
        actorUserId: actor.id,
        action: 'profile_avatar_cross_user_blocked',
        targetId: req.body.userId,
        outcome: 'denied',
        detail: 'Attempted to upload a profile photo for another user account',
      });
      res.status(403).json({
        error: 'You are not permitted to modify another user’s profile photo.',
      });
      return;
    }

    const validation = validateAndDecodeAvatarDataUrl(req.body?.dataUrl);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const db = getDb();
    const existing = db
      .prepare('SELECT avatar_url FROM users WHERE id = ?')
      .get(actor.id) as { avatar_url: string } | undefined;

    const saved = saveUserAvatarFile(actor.id, validation);
    db.prepare('UPDATE users SET avatar_url = ?, updated_at = ? WHERE id = ?').run(
      saved.avatarUrl,
      new Date().toISOString(),
      actor.id
    );

    if (existing?.avatar_url && existing.avatar_url !== saved.avatarUrl) {
      deleteManagedAvatarFile(existing.avatar_url);
    }

    appendSecurityAudit({
      actorUserId: actor.id,
      action: 'profile_avatar_updated',
      targetId: actor.id,
      outcome: 'allowed',
      detail: `${validation.mimeType} (${validation.sizeBytes} bytes)`,
    });

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(actor.id) as any;
    res.json({ user: mapDbUserToProfile(updated) });
  });

  app.delete('/api/profile/avatar', requireAuth, (req: AuthenticatedRequest, res) => {
    const actor = req.user!;
    if (req.body && typeof req.body.userId === 'string' && req.body.userId !== actor.id) {
      appendSecurityAudit({
        actorUserId: actor.id,
        action: 'profile_avatar_delete_cross_user_blocked',
        targetId: req.body.userId,
        outcome: 'denied',
        detail: 'Attempted to remove another user’s profile photo',
      });
      res.status(403).json({
        error: 'You are not permitted to modify another user’s profile photo.',
      });
      return;
    }

    const db = getDb();
    const existing = db
      .prepare('SELECT avatar_url FROM users WHERE id = ?')
      .get(actor.id) as { avatar_url: string } | undefined;

    if (existing?.avatar_url) {
      deleteManagedAvatarFile(existing.avatar_url);
    }

    db.prepare(`UPDATE users SET avatar_url = '', updated_at = ? WHERE id = ?`).run(
      new Date().toISOString(),
      actor.id
    );

    appendSecurityAudit({
      actorUserId: actor.id,
      action: 'profile_avatar_removed',
      targetId: actor.id,
      outcome: 'allowed',
    });

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(actor.id) as any;
    res.json({ user: mapDbUserToProfile(updated) });
  });

  /* ========================================
     ADMIN ROLE MANAGEMENT (STRICT SERVER RBAC)
     ======================================== */

  app.get(
    '/api/admin/users',
    requireRoles(['college_admin', 'platform_admin']),
    (req: AuthenticatedRequest, res) => {
      const db = getDb();
      const rows =
        req.user!.role === 'platform_admin'
          ? (db.prepare('SELECT * FROM users ORDER BY created_at DESC').all() as any[])
          : (db
              .prepare('SELECT * FROM users WHERE college_id = ? ORDER BY created_at DESC')
              .all(req.user!.collegeId) as any[]);

      res.json({ users: rows.map(mapDbUserToProfile) });
    }
  );

  app.patch(
    '/api/admin/users/:id/role',
    requireRoles(['college_admin', 'platform_admin']),
    (req: AuthenticatedRequest, res) => {
      const targetUserId = String(req.params.id);
      const nextRole = req.body?.role as UserRole;
      if (!VALID_ROLES.includes(nextRole)) {
        res.status(400).json({ error: 'Invalid role specified.' });
        return;
      }
      if (targetUserId === req.user!.id) {
        res.status(403).json({ error: 'Administrators cannot alter their own role.' });
        return;
      }
      if (nextRole === 'platform_admin' && req.user!.role !== 'platform_admin') {
        res.status(403).json({ error: 'Only a Platform Admin can assign the Platform Admin role.' });
        return;
      }

      const db = getDb();
      const target = db.prepare('SELECT * FROM users WHERE id = ?').get(targetUserId) as any;
      if (!target) {
        res.status(404).json({ error: 'Target user not found.' });
        return;
      }
      if (req.user!.role === 'college_admin' && target.college_id !== req.user!.collegeId) {
        res.status(403).json({ error: 'Cannot manage users outside your assigned college.' });
        return;
      }
      if (target.role === 'platform_admin' && req.user!.role !== 'platform_admin') {
        res.status(403).json({ error: 'Cannot modify a Platform Admin account.' });
        return;
      }

      db.prepare('UPDATE users SET role = ?, updated_at = ? WHERE id = ?').run(
        nextRole,
        new Date().toISOString(),
        targetUserId
      );
      appendSecurityAudit({
        actorUserId: req.user!.id,
        action: 'admin_assign_role',
        targetId: targetUserId,
        outcome: 'allowed',
        detail: `${target.role} -> ${nextRole}`,
      });

      const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(targetUserId) as any;
      res.json({ user: mapDbUserToProfile(updated) });
    }
  );

  /* ========================================
     RESOURCES, UPLOADS, MODERATION, REQUESTS
     ======================================== */

  app.post('/api/resources/upload', requireAuth, (req: AuthenticatedRequest, res) => {
    const p = req.body ?? {};
    if (!p.title || !p.subjectId || !p.categoryId || !p.sha256Hash) {
      res.status(400).json({ error: 'Title, subject, category, and SHA-256 fingerprint are required.' });
      return;
    }

    const shared = readSharedCampusData();
    const sub = shared.subjects.find((s) => s.id === p.subjectId);
    const now = new Date().toISOString();
    const newRes: AcademicResource = {
      id: `res-${Date.now().toString(36)}`,
      collegeId: req.user!.collegeId,
      academicYearId: sub?.academicYearId ?? req.user!.academicYearId,
      branchId: sub?.branchId ?? req.user!.branchId,
      schemeId: sub?.schemeId ?? req.user!.schemeId,
      semesterId: sub?.semesterId ?? req.user!.semesterId,
      subjectId: String(p.subjectId),
      categoryId: String(p.categoryId),
      title: String(p.title).trim(),
      description: String(p.description || '').trim(),
      fileName: String(p.fileName || 'notes.md'),
      fileType: p.fileType || 'md',
      fileSizeBytes: Number(p.fileSizeBytes) || 0,
      sha256Hash: String(p.sha256Hash),
      sourceType: 'student_upload',
      uploadedById: req.user!.id,
      uploadedByName: req.user!.name,
      uploadedAt: now,
      status: 'pending_review', // Always enforced server-side
      ocrStatus: p.fileType === 'md' || p.fileType === 'txt' ? 'not_needed' : 'unconfigured',
      aiVerificationSummary: p.duplicateOfResourceId
        ? 'Duplicate SHA-256 candidate flagged for moderator review.'
        : 'No duplicate SHA-256 detected. Queued for moderator verification.',
      isExamRelevant: Boolean(p.isExamRelevant),
      isLabRelevant: Boolean(p.isLabRelevant),
      accessCount: 0,
      duplicateOfResourceId: p.duplicateOfResourceId || undefined,
      extractedText: String(p.extractedText || p.description || ''),
      versions: [
        {
          version: 1,
          uploadedAt: now,
          sha256Hash: String(p.sha256Hash),
          fileSizeBytes: Number(p.fileSizeBytes) || 0,
          status: 'pending_review',
          summary: `Submitted by ${req.user!.name} (${req.user!.usn}).`,
        },
      ],
    };

    shared.resources = [newRes, ...shared.resources];
    shared.notifications = appendNotification(
      shared.notifications,
      req.user!.id,
      'Upload Queued for Moderation',
      `"${newRes.title}" was submitted with status pending_review.`,
      'resource'
    );
    writeSharedCampusData(shared);
    res.status(201).json({ resource: newRes });
  });

  app.post('/api/resources/:id/view', requireAuth, (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id);
    const shared = readSharedCampusData();
    shared.resources = shared.resources.map((r) =>
      r.id === id ? { ...r, accessCount: r.accessCount + 1 } : r
    );
    shared.recentAccessLog = [
      { resourceId: id, accessedAt: new Date().toISOString() },
      ...shared.recentAccessLog.filter((l) => l.resourceId !== id),
    ].slice(0, 12);
    writeSharedCampusData(shared);
    res.json({ ok: true });
  });

  app.post('/api/resources/:id/bookmark', requireAuth, (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id);
    const shared = readSharedCampusData();
    const exists = shared.bookmarkedResourceIds.includes(id);
    shared.bookmarkedResourceIds = exists
      ? shared.bookmarkedResourceIds.filter((x) => x !== id)
      : [id, ...shared.bookmarkedResourceIds];
    writeSharedCampusData(shared);
    res.json({ bookmarkedResourceIds: shared.bookmarkedResourceIds });
  });

  app.post('/api/resources/:id/feedback', requireAuth, (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id);
    const { type, note } = req.body ?? {};
    const shared = readSharedCampusData();
    const entry = {
      id: `fb-${Date.now().toString(36)}`,
      resourceId: id,
      userId: req.user!.id,
      type: type || 'helpful',
      note: typeof note === 'string' && note.trim() ? note.trim() : undefined,
      createdAt: new Date().toISOString(),
    };
    shared.feedbackEntries = [entry, ...shared.feedbackEntries];
    writeSharedCampusData(shared);
    res.status(201).json({ entry });
  });

  app.post(
    '/api/resources/:id/moderate',
    requireRoles(['moderator', 'college_admin', 'platform_admin']),
    (req: AuthenticatedRequest, res) => {
      const resourceId = String(req.params.id);
      const { newStatus, note } = req.body ?? {};
      const allowedStatuses: ResourceStatus[] = [
        'approved',
        'needs_correction',
        'rejected',
        'archived',
      ];
      if (!allowedStatuses.includes(newStatus)) {
        res.status(400).json({ error: 'Invalid moderation status.' });
        return;
      }

      const shared = readSharedCampusData();
      const target = shared.resources.find((r) => r.id === resourceId);
      if (!target) {
        res.status(404).json({ error: 'Resource not found.' });
        return;
      }

      const now = new Date().toISOString();
      shared.resources = shared.resources.map((r) => {
        if (r.id !== resourceId) return r;
        const versions = r.versions.map((v, idx) =>
          idx === r.versions.length - 1 && newStatus === 'approved'
            ? { ...v, status: 'approved' as const }
            : v
        );
        return {
          ...r,
          status: newStatus,
          moderationNote: typeof note === 'string' && note.trim() ? note.trim() : r.moderationNote,
          versions,
        };
      });

      if (newStatus === 'approved') {
        const award = computeApprovalPointsAward(shared.contributionLedger, target, now);
        if (award) {
          shared.contributionLedger = [award, ...shared.contributionLedger];
          shared.notifications = appendNotification(
            shared.notifications,
            target.uploadedById,
            'Contribution Points Awarded (+15 pts)',
            `Your upload "${target.title}" was approved and published to the NHCE Resource Hub.`,
            'resource'
          );
        }
      } else if (newStatus === 'needs_correction' || newStatus === 'rejected') {
        shared.notifications = appendNotification(
          shared.notifications,
          target.uploadedById,
          `Resource ${newStatus === 'rejected' ? 'Rejected' : 'Needs Correction'}`,
          `"${target.title}" was marked ${newStatus.replace('_', ' ')}${note ? `: ${note}` : '.'}`,
          'resource'
        );
      }

      writeSharedCampusData(shared);
      res.json({ ok: true });
    }
  );

  /* ========================================
     GOOGLE DRIVE LIVE SYNC & SAFE PROXY
     ======================================== */

  app.post(
    '/api/drive/sync',
    requireRoles(['college_admin', 'platform_admin']),
    async (req: AuthenticatedRequest, res) => {
      try {
        const report = await runLiveNhceDriveSync(req.user!.name);
        res.json({ ok: true, report });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Google Drive sync failed.',
        });
      }
    }
  );

  app.get('/api/drive/download/:driveFileId', requireAuth, async (req: AuthenticatedRequest, res) => {
    const driveFileId = String(req.params.driveFileId || '').trim();
    if (!/^[a-zA-Z0-9_-]{10,80}$/.test(driveFileId)) {
      res.status(400).json({ error: 'Invalid Google Drive file identifier.' });
      return;
    }

    // Strict SSRF prevention: only proxy Drive IDs that exist in our verified NHCE resources table
    const shared = readSharedCampusData();
    const matched = shared.resources.find(
      (r) => r.driveFileId === driveFileId && r.status === 'approved'
    );
    if (!matched) {
      res.status(404).json({ error: 'Resource not found in verified NHCE Drive catalog.' });
      return;
    }

    const downloadUrl = matched.driveViewUrl?.includes('docs.google.com/document')
      ? `https://docs.google.com/document/d/${encodeURIComponent(driveFileId)}/export?format=pdf`
      : `https://drive.google.com/uc?export=download&id=${encodeURIComponent(driveFileId)}`;

    try {
      const upstream = await fetch(downloadUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0 (CampusCompanionProxy/1.0)' },
        redirect: 'follow',
      });
      if (!upstream.ok) {
        res.status(502).json({
          error: `Google Drive file could not be downloaded (HTTP ${upstream.status}). Try opening the direct preview link.`,
        });
        return;
      }

      const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
      const safeFileName = matched.fileName.replace(/["\r\n]/g, '');
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}"`);
      const buffer = Buffer.from(await upstream.arrayBuffer());
      res.send(buffer);
    } catch {
      res.status(502).json({ error: 'Failed to download file from Google Drive.' });
    }
  });

  /* ========================================
     EXAM SURVIVAL QUESTION BANK ROUTES
     ======================================== */

  app.post('/api/exam-survival/questions', requireAuth, (req: AuthenticatedRequest, res) => {
    const { subjectId, branchId, semesterId, moduleNumber, questionType, question, guidance, sourceLabel, examYear } =
      req.body ?? {};
    if (!subjectId || !question?.trim() || !guidance?.trim()) {
      res.status(400).json({ error: 'Subject, question text, and revision guidance are required.' });
      return;
    }
    const modNum = Number(moduleNumber);
    if (!Number.isInteger(modNum) || modNum < 1 || modNum > 5) {
      res.status(400).json({ error: 'Module number must be between 1 and 5.' });
      return;
    }

    const isModerator = ['moderator', 'college_admin', 'platform_admin'].includes(req.user!.role);
    const provenance = isModerator ? 'verified_academic' : 'ai_suggestion';
    const id = `esq-${Date.now().toString(36)}`;
    const now = new Date().toISOString();
    const db = getDb();

    db.prepare(`
      INSERT INTO exam_survival_questions (
        id, college_id, subject_id, branch_id, semester_id, module_number,
        question_type, question, guidance, source_label, provenance, exam_year,
        created_by_id, created_by_name, verified_by_name, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      req.user!.collegeId,
      String(subjectId),
      String(branchId || req.user!.branchId),
      String(semesterId || req.user!.semesterId),
      modNum,
      ['important', 'pyq', 'revision'].includes(questionType) ? questionType : 'important',
      String(question).trim(),
      String(guidance).trim(),
      String(sourceLabel || (isModerator ? 'NHCE Faculty Verified' : 'Student / AI Study Draft (Unverified)')).trim(),
      provenance,
      examYear ? String(examYear).trim() : null,
      req.user!.id,
      req.user!.name,
      isModerator ? req.user!.name : null,
      now
    );

    res.status(201).json({ questions: getExamSurvivalQuestions() });
  });

  app.patch(
    '/api/exam-survival/questions/:id/verify',
    requireRoles(['moderator', 'college_admin', 'platform_admin']),
    (req: AuthenticatedRequest, res) => {
      const id = String(req.params.id);
      const db = getDb();
      db.prepare(
        `UPDATE exam_survival_questions SET provenance = 'verified_academic', verified_by_name = ? WHERE id = ?`
      ).run(req.user!.name, id);
      res.json({ questions: getExamSurvivalQuestions() });
    }
  );

  /* ========================================
     GPA PLANNER & WEEKLY TIMETABLE ROUTES
     ======================================== */

  app.put('/api/gpa', requireAuth, (req: AuthenticatedRequest, res) => {
    const { priorCredits, priorCgpa, currentCourses, projectedCourses } = req.body ?? {};
    const safeCredits = Math.max(0, Math.min(300, Number(priorCredits) || 0));
    const safeCgpa = Math.max(0, Math.min(10, Number(priorCgpa) || 0));
    if (!Array.isArray(currentCourses) || !Array.isArray(projectedCourses)) {
      res.status(400).json({ error: 'Invalid course lists for GPA projection.' });
      return;
    }

    const db = getDb();
    db.prepare(
      `INSERT INTO gpa_plans (user_id, prior_credits, prior_cgpa, current_courses_json, projected_courses_json, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         prior_credits = excluded.prior_credits,
         prior_cgpa = excluded.prior_cgpa,
         current_courses_json = excluded.current_courses_json,
         projected_courses_json = excluded.projected_courses_json,
         updated_at = excluded.updated_at`
    ).run(
      req.user!.id,
      safeCredits,
      safeCgpa,
      JSON.stringify(currentCourses),
      JSON.stringify(projectedCourses),
      new Date().toISOString()
    );

    res.json({ gpaPlan: getUserGpaPlan(req.user!.id) });
  });

  app.post('/api/timetable/slots', requireAuth, (req: AuthenticatedRequest, res) => {
    const { dayOfWeek, startHour, durationHours, subjectId, subjectCode, subjectName, slotType, room, faculty } =
      req.body ?? {};
    const validDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const start = Number(startHour);
    const dur = Number(durationHours);

    if (!validDays.includes(dayOfWeek) || !Number.isInteger(start) || start < 8 || start > 17) {
      res.status(400).json({ error: 'Select a valid day (Mon–Sat) and start time (08:00–17:00).' });
      return;
    }
    if (!Number.isInteger(dur) || dur < 1 || dur > 3 || start + dur > 18) {
      res.status(400).json({ error: 'Duration must be 1–3 hours and finish by 18:00.' });
      return;
    }
    if (!subjectCode || !subjectName || !['Theory', 'Lab'].includes(slotType)) {
      res.status(400).json({ error: 'Subject and class type (Theory or Lab) are required.' });
      return;
    }

    // Check overlapping slots for this user
    const existing = getUserTimetableSlots(req.user!.id).filter((s) => s.dayOfWeek === dayOfWeek);
    const conflict = existing.find(
      (s) => start < s.startHour + s.durationHours && start + dur > s.startHour
    );
    if (conflict) {
      res.status(409).json({
        error: `Time conflict with ${conflict.subjectCode} (${conflict.startHour}:00–${conflict.startHour + conflict.durationHours}:00) on ${dayOfWeek}.`,
      });
      return;
    }

    const db = getDb();
    const id = `tt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    db.prepare(`
      INSERT INTO timetable_slots (
        id, user_id, day_of_week, start_hour, duration_hours,
        subject_id, subject_code, subject_name, slot_type, room, faculty, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      req.user!.id,
      dayOfWeek,
      start,
      dur,
      String(subjectId || 'custom'),
      String(subjectCode).trim().toUpperCase(),
      String(subjectName).trim(),
      slotType,
      String(room || '').trim(),
      String(faculty || '').trim(),
      new Date().toISOString()
    );

    res.status(201).json({ timetableSlots: getUserTimetableSlots(req.user!.id) });
  });

  app.delete('/api/timetable/slots/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    db.prepare('DELETE FROM timetable_slots WHERE id = ? AND user_id = ?').run(
      String(req.params.id),
      req.user!.id
    );
    res.json({ timetableSlots: getUserTimetableSlots(req.user!.id) });
  });

  /* ========================================
     PEER REQUESTS, LAB VIVA, EVENTS, OPPS, NOTIFS, TAXONOMY
     ======================================== */

  app.post('/api/requests', requireAuth, (req: AuthenticatedRequest, res) => {
    const { subjectId, categoryId, title, details } = req.body ?? {};
    if (!title?.trim() || !details?.trim()) {
      res.status(400).json({ error: 'Title and details are required.' });
      return;
    }
    const shared = readSharedCampusData();
    shared.requests = [
      {
        id: `req-${Date.now().toString(36)}`,
        collegeId: req.user!.collegeId,
        subjectId: String(subjectId),
        categoryId: String(categoryId),
        title: String(title).trim(),
        details: String(details).trim(),
        requestedById: req.user!.id,
        requestedByName: req.user!.name,
        createdAt: new Date().toISOString(),
        status: 'open',
      },
      ...shared.requests,
    ];
    writeSharedCampusData(shared);
    res.status(201).json({ ok: true });
  });

  app.post('/api/requests/:id/close', requireAuth, (req: AuthenticatedRequest, res) => {
    const shared = readSharedCampusData();
    const target = shared.requests.find((r) => r.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Request not found.' });
      return;
    }
    const isMod = ['moderator', 'college_admin', 'platform_admin'].includes(req.user!.role);
    if (target.requestedById !== req.user!.id && !isMod) {
      res.status(403).json({ error: 'Only the requester or a moderator can close this request.' });
      return;
    }
    shared.requests = shared.requests.map((r) =>
      r.id === target.id ? { ...r, status: 'closed' } : r
    );
    writeSharedCampusData(shared);
    res.json({ ok: true });
  });

  app.post(
    '/api/requests/:id/fulfill',
    requireRoles(['moderator', 'college_admin', 'platform_admin']),
    (req: AuthenticatedRequest, res) => {
      const resourceId = String(req.body?.resourceId || '');
      const shared = readSharedCampusData();
      shared.requests = shared.requests.map((r) =>
        r.id === req.params.id
          ? { ...r, status: 'fulfilled', fulfilledResourceId: resourceId }
          : r
      );
      writeSharedCampusData(shared);
      res.json({ ok: true });
    }
  );

  app.post('/api/viva', requireAuth, (req: AuthenticatedRequest, res) => {
    const { subjectId, labTitle, question, answer } = req.body ?? {};
    if (!labTitle?.trim() || !question?.trim() || !answer?.trim()) {
      res.status(400).json({ error: 'Lab title, question, and answer are required.' });
      return;
    }
    const isMod = ['moderator', 'college_admin', 'platform_admin'].includes(req.user!.role);
    const shared = readSharedCampusData();
    shared.labVivaItems = [
      {
        id: `viva-${Date.now().toString(36)}`,
        collegeId: req.user!.collegeId,
        subjectId: String(subjectId),
        labTitle: String(labTitle).trim(),
        question: String(question).trim(),
        answer: String(answer).trim(),
        provenance: isMod ? 'verified_academic' : 'ai_suggestion',
        addedByName: req.user!.name,
        verifiedAt: isMod ? new Date().toISOString().slice(0, 10) : undefined,
      },
      ...shared.labVivaItems,
    ];
    writeSharedCampusData(shared);
    res.status(201).json({ ok: true });
  });

  app.post(
    '/api/viva/:id/verify',
    requireRoles(['moderator', 'college_admin', 'platform_admin']),
    (req: AuthenticatedRequest, res) => {
      const shared = readSharedCampusData();
      shared.labVivaItems = shared.labVivaItems.map((v) =>
        v.id === req.params.id
          ? { ...v, provenance: 'verified_academic', verifiedAt: new Date().toISOString().slice(0, 10) }
          : v
      );
      writeSharedCampusData(shared);
      res.json({ ok: true });
    }
  );

  app.post(
    '/api/events',
    requireRoles(['trusted_contributor', 'moderator', 'college_admin', 'platform_admin']),
    (req: AuthenticatedRequest, res) => {
      const p = req.body ?? {};
      if (!p.title?.trim() || !p.venue?.trim() || !p.description?.trim()) {
        res.status(400).json({ error: 'Title, venue, and description are required.' });
        return;
      }
      const shared = readSharedCampusData();
      const id = `evt-${Date.now().toString(36)}`;
      const newEvent: CampusEvent = {
        id,
        collegeId: req.user!.collegeId,
        title: String(p.title).trim(),
        organizer: String(p.organizer || 'NHCE Student Club').trim(),
        category: p.category || 'Workshop',
        venue: String(p.venue).trim(),
        startsAt: String(p.startsAt),
        endsAt: String(p.endsAt),
        registrationDeadline: String(p.registrationDeadline),
        capacity: Math.max(5, Number(p.capacity) || 50),
        registeredCount: 0,
        status: 'approved',
        description: String(p.description).trim(),
        requiresAttendanceForCertificate: true,
        qrSecretSalt: `nhce-${id}-${Math.random().toString(36).slice(2, 10)}`,
      };
      shared.events = [newEvent, ...shared.events];
      writeSharedCampusData(shared);
      res.status(201).json({ event: newEvent });
    }
  );

  app.post('/api/events/:id/register', requireAuth, (req: AuthenticatedRequest, res) => {
    const eventId = String(req.params.id);
    const shared = readSharedCampusData();
    const target = shared.events.find((e) => e.id === eventId);
    if (!target) {
      res.status(404).json({ error: 'Event not found.' });
      return;
    }

    const result = attemptEventRegistration(
      target,
      shared.registrations,
      { id: req.user!.id, name: req.user!.name, usn: req.user!.usn },
      new Date().toISOString()
    );
    if (!result.ok || !result.updatedEvent || !result.newRegistration) {
      res.status(400).json({ error: result.error || 'Could not register.' });
      return;
    }

    shared.events = shared.events.map((e) => (e.id === eventId ? result.updatedEvent! : e));
    shared.registrations = [result.newRegistration, ...shared.registrations];
    shared.notifications = appendNotification(
      shared.notifications,
      req.user!.id,
      `Registered — ${target.title}`,
      `Seat confirmed for ${target.venue}. Open Campus Events to view your zero-PII QR Attendance Pass.`,
      'event'
    );
    writeSharedCampusData(shared);
    res.json({ ok: true, registration: result.newRegistration });
  });

  app.post('/api/events/:id/cancel', requireAuth, (req: AuthenticatedRequest, res) => {
    const eventId = String(req.params.id);
    const registrationId = String(req.body?.registrationId || '');
    const shared = readSharedCampusData();
    const ev = shared.events.find((e) => e.id === eventId);
    const reg = shared.registrations.find(
      (r) => r.id === registrationId && r.userId === req.user!.id
    );
    if (!ev || !reg) {
      res.status(404).json({ error: 'Active registration not found.' });
      return;
    }
    const { updatedEvent, updatedRegistration } = cancelEventRegistration(ev, reg);
    shared.events = shared.events.map((e) => (e.id === eventId ? updatedEvent : e));
    shared.registrations = shared.registrations.map((r) =>
      r.id === registrationId ? updatedRegistration : r
    );
    shared.notifications = appendNotification(
      shared.notifications,
      req.user!.id,
      `Registration Cancelled — ${ev.title}`,
      'Your seat has been released back to the event capacity pool.',
      'event'
    );
    writeSharedCampusData(shared);
    res.json({ ok: true });
  });

  app.get('/api/events/:id/qr-pass', requireAuth, async (req: AuthenticatedRequest, res) => {
    const eventId = String(req.params.id);
    const shared = readSharedCampusData();
    const ev = shared.events.find((e) => e.id === eventId);
    const reg = shared.registrations.find(
      (r) => r.eventId === eventId && r.userId === req.user!.id && r.status === 'registered'
    );
    if (!ev || !reg) {
      res.status(404).json({ error: 'No active registration found for this event.' });
      return;
    }
    const { generateQrAttendanceToken } = await import('./src/lib/campusLogic');
    const issuedUnix = Math.floor(new Date(reg.registeredAt).getTime() / 1000);
    const token = generateQrAttendanceToken(reg.id, issuedUnix, ev.qrSecretSalt);
    res.json({ token, registrationId: reg.id });
  });

  app.post(
    '/api/events/:id/checkin',
    requireRoles(['trusted_contributor', 'moderator', 'college_admin', 'platform_admin']),
    async (req: AuthenticatedRequest, res) => {
      const eventId = String(req.params.id);
      const token = String(req.body?.token || '');
      const shared = readSharedCampusData();
      const ev = shared.events.find((e) => e.id === eventId);
      if (!ev) {
        res.status(404).json({ error: 'Event not found.' });
        return;
      }

      const { verifyQrAttendanceToken } = await import('./src/lib/campusLogic');
      const verified = verifyQrAttendanceToken(token, ev.qrSecretSalt);
      if (!verified.valid || !verified.registrationId) {
        res.status(400).json({ error: verified.reason || 'Invalid QR pass.' });
        return;
      }

      const reg = shared.registrations.find(
        (r) => r.id === verified.registrationId && r.eventId === eventId && r.status === 'registered'
      );
      if (!reg) {
        res.status(404).json({ error: 'No active registration matches this QR pass.' });
        return;
      }

      const now = new Date().toISOString();
      const certCode = reg.certificateCode ?? generateCertificateCode(ev.id, reg.id);
      shared.registrations = shared.registrations.map((r) =>
        r.id === reg.id
          ? {
              ...r,
              checkedInAt: r.checkedInAt ?? now,
              certificateCode: certCode,
              certificateIssuedAt: r.certificateIssuedAt ?? now,
            }
          : r
      );
      shared.notifications = appendNotification(
        shared.notifications,
        reg.userId,
        `Certificate Issued — ${ev.title}`,
        `Attendance verified. Your verifiable certificate code is ${certCode}.`,
        'certificate'
      );
      writeSharedCampusData(shared);
      res.json({ ok: true, registrationId: reg.id, certificateCode: certCode });
    }
  );

  app.post('/api/opportunities', requireAuth, (req: AuthenticatedRequest, res) => {
    const p = req.body ?? {};
    if (!p.title?.trim() || !p.organization?.trim() || !p.applyUrl?.trim()) {
      res.status(400).json({ error: 'Title, organization, and apply URL are required.' });
      return;
    }
    if (!/^https?:\/\//i.test(String(p.applyUrl))) {
      res.status(400).json({ error: 'Application URL must use http:// or https://.' });
      return;
    }
    const shared = readSharedCampusData();
    shared.opportunities = [
      {
        id: `opp-${Date.now().toString(36)}`,
        collegeId: req.user!.collegeId,
        title: String(p.title).trim(),
        organization: String(p.organization).trim(),
        category: p.category || 'Internship',
        deadline: String(p.deadline || '2026-12-30'),
        location: String(p.location || 'Bengaluru'),
        stipendOrAward: String(p.stipendOrAward || 'See official notice'),
        applyUrl: String(p.applyUrl).trim(),
        description: String(p.description || '').trim(),
        status: 'approved',
        postedByName: req.user!.name,
      },
      ...shared.opportunities,
    ];
    writeSharedCampusData(shared);
    res.status(201).json({ ok: true });
  });

  app.post('/api/opportunities/:id/bookmark', requireAuth, (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id);
    const shared = readSharedCampusData();
    const exists = shared.bookmarkedOpportunityIds.includes(id);
    shared.bookmarkedOpportunityIds = exists
      ? shared.bookmarkedOpportunityIds.filter((x) => x !== id)
      : [id, ...shared.bookmarkedOpportunityIds];
    writeSharedCampusData(shared);
    res.json({ ok: true });
  });

  app.post('/api/notifications/:id/read', requireAuth, (req: AuthenticatedRequest, res) => {
    const shared = readSharedCampusData();
    shared.notifications = shared.notifications.map((n) =>
      n.id === req.params.id && n.userId === req.user!.id ? { ...n, read: true } : n
    );
    writeSharedCampusData(shared);
    res.json({ ok: true });
  });

  app.post('/api/notifications/read-all', requireAuth, (req: AuthenticatedRequest, res) => {
    const shared = readSharedCampusData();
    shared.notifications = shared.notifications.map((n) =>
      n.userId === req.user!.id ? { ...n, read: true } : n
    );
    writeSharedCampusData(shared);
    res.json({ ok: true });
  });

  app.post(
    '/api/taxonomy/subjects',
    requireRoles(['college_admin', 'platform_admin']),
    (req: AuthenticatedRequest, res) => {
      const p = req.body ?? {};
      if (!p.code?.trim() || !p.name?.trim()) {
        res.status(400).json({ error: 'Subject code and name are required.' });
        return;
      }
      const shared = readSharedCampusData();
      shared.subjects.push({
        id: `sub-${String(p.code).toLowerCase().replace(/[^a-z0-9]/g, '')}-${Date.now().toString(36).slice(-3)}`,
        collegeId: req.user!.collegeId,
        academicYearId: String(p.academicYearId || 'yr-2'),
        branchId: String(p.branchId || 'br-cse'),
        schemeId: String(p.schemeId || 'sch-2022'),
        semesterId: String(p.semesterId || 'sem-3'),
        code: String(p.code).trim().toUpperCase(),
        name: String(p.name).trim(),
        credits: Math.max(1, Math.min(6, Number(p.credits) || 4)),
        active: true,
      });
      writeSharedCampusData(shared);
      res.status(201).json({ ok: true });
    }
  );

  app.patch(
    '/api/taxonomy/subjects/:id/toggle',
    requireRoles(['college_admin', 'platform_admin']),
    (req: AuthenticatedRequest, res) => {
      const shared = readSharedCampusData();
      shared.subjects = shared.subjects.map((s) =>
        s.id === req.params.id ? { ...s, active: !s.active } : s
      );
      writeSharedCampusData(shared);
      res.json({ ok: true });
    }
  );

  return app;
}

async function startServer() {
  const app = createCampusApp();

  // Trigger initial live NHCE Google Drive sync in background if never synced yet
  if (!getLatestDriveSyncReport()) {
    runLiveNhceDriveSync('Initial NHCE Drive Bootstrap')
      .then((report) => {
        console.log(
          `[Campus Companion] Live NHCE Google Drive sync complete: ${report.importedCount} imported, ${report.skippedCount} skipped, ${report.errorCount} errors.`
        );
      })
      .catch((err) => {
        console.error('[Campus Companion] Initial Drive sync error:', err);
      });
  }

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Campus Companion] Server listening on http://0.0.0.0:${PORT}`);
  });
}

// Only start HTTP listener when executed directly (not when imported by unit tests)
const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename);
if (isDirectRun) {
  startServer();
}
