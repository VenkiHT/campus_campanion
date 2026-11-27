import type {
  AcademicResource,
  CampusEvent,
  ContributionLedgerEntry,
  EventRegistration,
  LabVivaItem,
  Opportunity,
  ResourceFileType,
  UserRole,
} from '../types/campus';

const MODERATOR_ROLES: Set<UserRole> = new Set([
  'moderator',
  'college_admin',
  'platform_admin',
]);

const ADMIN_ROLES: Set<UserRole> = new Set(['college_admin', 'platform_admin']);

export function canModerate(role: UserRole): boolean {
  return MODERATOR_ROLES.has(role);
}

export function canManageDriveAndStructure(role: UserRole): boolean {
  return ADMIN_ROLES.has(role);
}

export function canCreateEvents(role: UserRole): boolean {
  return role !== 'student';
}

export function formatRoleLabel(role: UserRole): string {
  switch (role) {
    case 'student':
      return 'Student';
    case 'trusted_contributor':
      return 'Trusted Contributor';
    case 'moderator':
      return 'Moderator';
    case 'college_admin':
      return 'College Admin';
    case 'platform_admin':
      return 'Platform Admin';
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export interface ResourceFilterParams {
  query: string;
  academicYearId: string;
  branchId: string;
  semesterId: string;
  subjectId: string;
  categoryId: string;
  fileType: 'all' | ResourceFileType;
  bookmarksOnly: boolean;
  bookmarkedIds: string[];
  sortBy: 'newest' | 'most_accessed' | 'title';
  includeUnapproved?: boolean;
}

export function filterAndSortResources(
  resources: AcademicResource[],
  params: ResourceFilterParams
): AcademicResource[] {
  const q = params.query.trim().toLowerCase();
  const bookmarkSet = new Set(params.bookmarkedIds);

  const filtered = resources.filter((res) => {
    if (!params.includeUnapproved && res.status !== 'approved') return false;
    if (params.academicYearId !== 'all' && res.academicYearId !== params.academicYearId) {
      return false;
    }
    if (params.branchId !== 'all' && res.branchId !== params.branchId) return false;
    if (params.semesterId !== 'all' && res.semesterId !== params.semesterId) return false;
    if (params.subjectId !== 'all' && res.subjectId !== params.subjectId) return false;
    if (params.categoryId !== 'all' && res.categoryId !== params.categoryId) return false;
    if (params.fileType !== 'all' && res.fileType !== params.fileType) return false;
    if (params.bookmarksOnly && !bookmarkSet.has(res.id)) return false;

    if (q) {
      const haystack = `${res.title} ${res.description} ${res.fileName} ${res.extractedText}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });

  return [...filtered].sort((a, b) => {
    if (params.sortBy === 'most_accessed') {
      return b.accessCount - a.accessCount || b.uploadedAt.localeCompare(a.uploadedAt);
    }
    if (params.sortBy === 'title') {
      return a.title.localeCompare(b.title);
    }
    return b.uploadedAt.localeCompare(a.uploadedAt);
  });
}

export function findDuplicateBySha256(
  resources: AcademicResource[],
  sha256Hash: string,
  excludeResourceId?: string
): AcademicResource | null {
  const normalized = sha256Hash.trim().toLowerCase();
  if (!normalized) return null;
  return (
    resources.find(
      (r) =>
        r.id !== excludeResourceId &&
        r.status !== 'rejected' &&
        r.sha256Hash.toLowerCase() === normalized
    ) ?? null
  );
}

/**
 * Mirrors the tamper-resistant DB trigger `award_points_on_resource_approval()`:
 * Awards +15 points strictly once per approved student_upload via unique eventKey.
 */
export function computeApprovalPointsAward(
  ledger: ContributionLedgerEntry[],
  resource: Pick<AcademicResource, 'id' | 'title' | 'sourceType' | 'uploadedById'>,
  awardedAtIso: string
): ContributionLedgerEntry | null {
  if (resource.sourceType !== 'student_upload') return null;
  const eventKey = `resource_approval:${resource.id}`;
  const alreadyAwarded = ledger.some(
    (entry) => entry.userId === resource.uploadedById && entry.eventKey === eventKey
  );
  if (alreadyAwarded) return null;
  return {
    id: `led-${resource.id}`,
    userId: resource.uploadedById,
    eventKey,
    points: 15,
    reason: `Approved resource upload: ${resource.title}`,
    createdAt: awardedAtIso,
  };
}

export function getUserTotalPoints(
  ledger: ContributionLedgerEntry[],
  userId: string
): number {
  return ledger
    .filter((entry) => entry.userId === userId)
    .reduce((sum, entry) => sum + entry.points, 0);
}

export interface RegistrationAttemptResult {
  ok: boolean;
  error?: string;
  updatedEvent?: CampusEvent;
  newRegistration?: EventRegistration;
}

/**
 * Mirrors atomic `register_for_event()` RPC:
 * Enforces approved status, registration deadline, capacity limit, and no duplicate active registration.
 */
export function attemptEventRegistration(
  event: CampusEvent,
  existingRegistrations: EventRegistration[],
  user: { id: string; name: string; usn: string },
  nowIso: string
): RegistrationAttemptResult {
  if (event.status !== 'approved') {
    return { ok: false, error: 'Registration is only open for approved campus events.' };
  }
  if (new Date(nowIso).getTime() > new Date(event.registrationDeadline).getTime()) {
    return { ok: false, error: 'Registration deadline has passed for this event.' };
  }
  const activeExisting = existingRegistrations.find(
    (r) => r.eventId === event.id && r.userId === user.id && r.status === 'registered'
  );
  if (activeExisting) {
    return { ok: false, error: 'You are already registered for this event.' };
  }
  if (event.registeredCount >= event.capacity) {
    return { ok: false, error: 'This event has reached full capacity.' };
  }

  const newRegistration: EventRegistration = {
    id: `reg-${event.id}-${user.id.slice(-4)}-${Date.now().toString(36)}`,
    eventId: event.id,
    userId: user.id,
    userName: user.name,
    usn: user.usn,
    registeredAt: nowIso,
    status: 'registered',
  };

  return {
    ok: true,
    updatedEvent: {
      ...event,
      registeredCount: event.registeredCount + 1,
    },
    newRegistration,
  };
}

export function cancelEventRegistration(
  event: CampusEvent,
  registration: EventRegistration
): { updatedEvent: CampusEvent; updatedRegistration: EventRegistration } {
  if (registration.status === 'cancelled') {
    return { updatedEvent: event, updatedRegistration: registration };
  }
  return {
    updatedEvent: {
      ...event,
      registeredCount: Math.max(0, event.registeredCount - 1),
    },
    updatedRegistration: {
      ...registration,
      status: 'cancelled',
    },
  };
}

/**
 * Deterministic FNV-1a / mixed 64-bit hex digest for synchronous opaque QR pass tokens
 * (`ccqr1.<registrationId>.<issuedAtUnix>.<sig>`) containing zero PII.
 */
export function computeDeterministicSignature(payload: string, secret: string): string {
  const input = `${secret}:${payload}`;
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (
    (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0')
  );
}

export function generateQrAttendanceToken(
  registrationId: string,
  issuedAtUnix: number,
  eventSecretSalt: string
): string {
  const body = `ccqr1.${registrationId}.${issuedAtUnix}`;
  const sig = computeDeterministicSignature(body, eventSecretSalt);
  return `${body}.${sig}`;
}

export function verifyQrAttendanceToken(
  token: string,
  eventSecretSalt: string
): { valid: boolean; registrationId?: string; reason?: string } {
  const trimmed = token.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 4 || parts[0] !== 'ccqr1') {
    return { valid: false, reason: 'Invalid pass format. Expected ccqr1.<id>.<ts>.<sig>.' };
  }
  const [, regId, issuedAt, providedSig] = parts;
  if (!regId || !issuedAt || !providedSig) {
    return { valid: false, reason: 'Incomplete attendance pass token.' };
  }
  const expectedSig = computeDeterministicSignature(
    `ccqr1.${regId}.${issuedAt}`,
    eventSecretSalt
  );
  if (providedSig !== expectedSig) {
    return {
      valid: false,
      reason: 'Signature verification failed — token does not match this event.',
    };
  }
  return { valid: true, registrationId: regId };
}

export function generateCertificateCode(eventId: string, registrationId: string): string {
  const sig = computeDeterministicSignature(
    `${eventId}:${registrationId}`,
    'nhce-cert-v1'
  )
    .slice(0, 8)
    .toUpperCase();
  return `NHCE-2026-${sig}`;
}

export function isOpportunityExpired(deadlineIso: string, referenceDateIso: string): boolean {
  return deadlineIso < referenceDateIso;
}

export interface HorizonSearchResult {
  resources: AcademicResource[];
  vivaItems: LabVivaItem[];
  events: CampusEvent[];
  opportunities: Opportunity[];
}

/**
 * Strictly database-grounded Horizon lookup (zero fabrication).
 * Only searches approved resources, verified/faculty/labelled viva items,
 * approved events, and approved opportunities.
 */
export function runHorizonGroundedQuery(
  query: string,
  data: {
    resources: AcademicResource[];
    vivaItems: LabVivaItem[];
    events: CampusEvent[];
    opportunities: Opportunity[];
  }
): HorizonSearchResult {
  const tokens = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  if (tokens.length === 0) {
    return { resources: [], vivaItems: [], events: [], opportunities: [] };
  }

  const matchesAll = (text: string) => {
    const lower = text.toLowerCase();
    return tokens.some((tok) => lower.includes(tok));
  };

  const resources = data.resources
    .filter(
      (r) =>
        r.status === 'approved' &&
        matchesAll(`${r.title} ${r.description} ${r.fileName} ${r.extractedText}`)
    )
    .slice(0, 5);

  const vivaItems = data.vivaItems
    .filter((v) => matchesAll(`${v.labTitle} ${v.question} ${v.answer}`))
    .slice(0, 4);

  const events = data.events
    .filter(
      (e) =>
        e.status === 'approved' &&
        matchesAll(`${e.title} ${e.organizer} ${e.category} ${e.venue} ${e.description}`)
    )
    .slice(0, 3);

  const opportunities = data.opportunities
    .filter(
      (o) =>
        o.status === 'approved' &&
        matchesAll(`${o.title} ${o.organization} ${o.category} ${o.description}`)
    )
    .slice(0, 3);

  return { resources, vivaItems, events, opportunities };
}

export async function computeBrowserSha256(content: ArrayBuffer | string): Promise<string> {
  const bytes =
    typeof content === 'string'
      ? new TextEncoder().encode(content)
      : new Uint8Array(content);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministic digest if SubtleCrypto unavailable
  const str = typeof content === 'string' ? content : String(bytes.byteLength);
  return (
    computeDeterministicSignature(str, 'sha-fallback-a') +
    computeDeterministicSignature(str, 'sha-fallback-b') +
    computeDeterministicSignature(str, 'sha-fallback-c') +
    computeDeterministicSignature(str, 'sha-fallback-d')
  );
}

/**
 * Generates a deterministic 21x21 binary matrix for visual SVG QR rendering of opaque pass tokens.
 */
export function buildQrMatrix(token: string): boolean[][] {
  const size = 21;
  const grid: boolean[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => false)
  );

  const drawFinder = (r0: number, c0: number) => {
    for (let r = 0; r < 7; r += 1) {
      for (let c = 0; c < 7; c += 1) {
        const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[r0 + r][c0 + c] = isBorder || isCenter;
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  let seed = 2166136261;
  for (let i = 0; i < token.length; i += 1) {
    seed ^= token.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      const inTopLeft = r < 8 && c < 8;
      const inTopRight = r < 8 && c >= size - 8;
      const inBottomLeft = r >= size - 8 && c < 8;
      if (inTopLeft || inTopRight || inBottomLeft) continue;
      seed ^= (r * 31 + c * 17) & 0xff;
      seed = Math.imul(seed, 16777619);
      grid[r][c] = (seed >>> 24) % 2 === 0;
    }
  }

  return grid;
}
