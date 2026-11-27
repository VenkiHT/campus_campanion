import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { getDb, appendSecurityAudit, DEFAULT_CURRENT_GPA_COURSES, DEFAULT_PROJECTED_GPA_COURSES, DEFAULT_TIMETABLE_TEMPLATE } from './db';
import type { UserProfile, UserRole } from '../src/types/campus';

const SESSION_COOKIE_NAME = 'cc_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const RESET_TOKEN_TTL_MS = 1000 * 60 * 15; // 15 minutes

export interface AuthenticatedRequest extends Request {
  user?: UserProfile;
  sessionTokenHash?: string;
}

export function hashPassword(plainPassword: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plainPassword, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(plainPassword: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  const derived = crypto.scryptSync(plainPassword, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function hashOpaqueToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function generateOpaqueToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

interface DbUserRow {
  id: string;
  email: string;
  password_hash: string;
  name: string;
  usn: string;
  college_id: string;
  academic_year_id: string;
  branch_id: string;
  scheme_id: string;
  semester_id: string;
  role: UserRole;
  compact_density: number;
  avatar_url: string;
  created_at: string;
  updated_at: string;
}

export function mapDbUserToProfile(row: DbUserRow): UserProfile {
  return {
    id: row.id,
    name: row.name,
    usn: row.usn,
    email: row.email,
    collegeId: row.college_id,
    academicYearId: row.academic_year_id,
    branchId: row.branch_id,
    schemeId: row.scheme_id,
    semesterId: row.semester_id,
    role: row.role,
    compactDensity: Boolean(row.compact_density),
    avatarUrl: row.avatar_url,
  };
}

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = decodeURIComponent(part.slice(idx + 1).trim());
    result[k] = v;
  }
  return result;
}

function isHttpsRequest(req: Request): boolean {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  const origin = String(req.headers.origin || '').toLowerCase();
  const referer = String(req.headers.referer || '').toLowerCase();
  return (
    req.secure ||
    forwardedProto.includes('https') ||
    origin.startsWith('https://') ||
    referer.startsWith('https://') ||
    process.env.NODE_ENV === 'production'
  );
}

export function setSessionCookie(req: Request, res: Response, rawToken: string): void {
  const isHttps = isHttpsRequest(req);

  const cookieParts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ];

  if (isHttps) {
    cookieParts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    cookieParts.push('SameSite=Lax');
  }

  res.setHeader('Set-Cookie', cookieParts.join('; '));
}

export function clearSessionCookie(req: Request, res: Response): void {
  const isHttps = isHttpsRequest(req);

  const cookieParts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (isHttps) {
    cookieParts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    cookieParts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', cookieParts.join('; '));
}

export function createSessionForUser(userId: string): string {
  const db = getDb();
  const rawToken = generateOpaqueToken();
  const tokenHash = hashOpaqueToken(rawToken);
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_TTL_MS);

  db.prepare(
    'INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)'
  ).run(tokenHash, userId, expires.toISOString(), now.toISOString());

  return rawToken;
}

export function revokeSessionByHash(tokenHash: string): void {
  const db = getDb();
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
}

export function revokeAllUserSessions(userId: string): void {
  const db = getDb();
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
}

export function initializeUserPersonalData(userId: string): void {
  const db = getDb();
  const now = new Date().toISOString();

  db.prepare(
    `INSERT OR IGNORE INTO gpa_plans (user_id, prior_credits, prior_cgpa, current_courses_json, projected_courses_json, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    userId,
    40,
    8.45,
    JSON.stringify(DEFAULT_CURRENT_GPA_COURSES),
    JSON.stringify(DEFAULT_PROJECTED_GPA_COURSES),
    now
  );

  const existingSlots = db
    .prepare('SELECT COUNT(*) as c FROM timetable_slots WHERE user_id = ?')
    .get(userId) as { c: number };

  if (existingSlots.c === 0) {
    const stmt = db.prepare(`
      INSERT INTO timetable_slots (
        id, user_id, day_of_week, start_hour, duration_hours,
        subject_id, subject_code, subject_name, slot_type, room, faculty, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (let i = 0; i < DEFAULT_TIMETABLE_TEMPLATE.length; i += 1) {
      const s = DEFAULT_TIMETABLE_TEMPLATE[i];
      stmt.run(
        `tt-${userId.slice(-6)}-${i + 1}`,
        userId,
        s.dayOfWeek,
        s.startHour,
        s.durationHours,
        s.subjectId,
        s.subjectCode,
        s.subjectName,
        s.slotType,
        s.room,
        s.faculty,
        now
      );
    }
  }
}

export function hasAnyAdminAccount(): boolean {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT COUNT(*) as c FROM users WHERE role IN ('college_admin', 'platform_admin')`
    )
    .get() as { c: number };
  return row.c > 0;
}

export function extractAuthToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  const cookies = parseCookieHeader(req.headers.cookie);
  return cookies[SESSION_COOKIE_NAME] || null;
}

export function attachSessionUser(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): void {
  const rawToken = extractAuthToken(req);
  if (!rawToken) {
    next();
    return;
  }

  const tokenHash = hashOpaqueToken(rawToken);
  const db = getDb();
  const row = db
    .prepare(
      `SELECT u.* FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?`
    )
    .get(tokenHash, new Date().toISOString()) as DbUserRow | undefined;

  if (row) {
    req.user = mapDbUserToProfile(row);
    req.sessionTokenHash = tokenHash;
  }
  next();
}

/**
 * CSRF protection for cookie-authenticated state-changing requests.
 */
export function verifyCsrfProtection(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    next();
    return;
  }

  // Bearer-authenticated API requests are immune to ambient cookie CSRF
  if (req.headers.authorization?.startsWith('Bearer ')) {
    next();
    return;
  }

  const customHeader = req.headers['x-requested-with'];
  if (customHeader === 'CampusCompanion') {
    next();
    return;
  }

  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) {
        next();
        return;
      }
    } catch {
      // Invalid origin
    }
  }

  res.status(403).json({ error: 'Cross-site request validation failed.' });
}

export function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  next();
}

export function requireRoles(allowedRoles: UserRole[]) {
  const allowedSet = new Set<UserRole>(allowedRoles);
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required. Please sign in.' });
      return;
    }
    if (!allowedSet.has(req.user.role)) {
      appendSecurityAudit({
        actorUserId: req.user.id,
        action: `${req.method} ${req.path}`,
        outcome: 'denied',
        detail: `Role ${req.user.role} attempted restricted operation requiring ${allowedRoles.join('/')}`,
      });
      res.status(403).json({
        error: `Insufficient permissions. Required role: ${allowedRoles.join(' or ')}.`,
      });
      return;
    }
    next();
  };
}

export function createPasswordResetToken(userId: string): string {
  const db = getDb();
  const rawToken = crypto.randomBytes(18).toString('hex');
  const tokenHash = hashOpaqueToken(rawToken);
  const now = new Date();
  const expires = new Date(now.getTime() + RESET_TOKEN_TTL_MS);

  db.prepare(
    'INSERT INTO password_reset_tokens (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)'
  ).run(tokenHash, userId, expires.toISOString(), now.toISOString());

  return rawToken;
}

export function consumePasswordResetToken(
  rawToken: string,
  newPassword: string
): { ok: boolean; error?: string } {
  const db = getDb();
  const tokenHash = hashOpaqueToken(rawToken.trim());
  const row = db
    .prepare(
      `SELECT token_hash, user_id, expires_at, used_at
       FROM password_reset_tokens
       WHERE token_hash = ?`
    )
    .get(tokenHash) as
    | { token_hash: string; user_id: string; expires_at: string; used_at: string | null }
    | undefined;

  if (!row) {
    return { ok: false, error: 'Invalid password reset token.' };
  }
  if (row.used_at) {
    return { ok: false, error: 'This password reset token has already been used.' };
  }
  if (new Date(row.expires_at).getTime() < Date.now()) {
    return { ok: false, error: 'This password reset token has expired.' };
  }

  const newHash = hashPassword(newPassword);
  const now = new Date().toISOString();

  db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(
    newHash,
    now,
    row.user_id
  );
  db.prepare('UPDATE password_reset_tokens SET used_at = ? WHERE token_hash = ?').run(
    now,
    tokenHash
  );
  revokeAllUserSessions(row.user_id);

  appendSecurityAudit({
    actorUserId: row.user_id,
    action: 'password_reset_confirm',
    outcome: 'allowed',
  });

  return { ok: true };
}
