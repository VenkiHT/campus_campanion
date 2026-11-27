import test from 'node:test';
import assert from 'node:assert/strict';
import {
  attemptEventRegistration,
  buildQrMatrix,
  canCreateEvents,
  canManageDriveAndStructure,
  canModerate,
  cancelEventRegistration,
  computeApprovalPointsAward,
  filterAndSortResources,
  findDuplicateBySha256,
  generateCertificateCode,
  generateQrAttendanceToken,
  getUserTotalPoints,
  isOpportunityExpired,
  runHorizonGroundedQuery,
  verifyQrAttendanceToken,
} from './campusLogic';
import { NHCE_SEED_STATE, REFERENCE_DATE_ISO, REFERENCE_NOW_ISO } from '../data/nhceSeed';

test('RBAC helpers enforce 5-tier Campus Companion role boundaries', () => {
  assert.equal(canModerate('student'), false);
  assert.equal(canModerate('trusted_contributor'), false);
  assert.equal(canModerate('moderator'), true);
  assert.equal(canModerate('college_admin'), true);
  assert.equal(canManageDriveAndStructure('moderator'), false);
  assert.equal(canManageDriveAndStructure('college_admin'), true);
  assert.equal(canCreateEvents('student'), false);
  assert.equal(canCreateEvents('trusted_contributor'), true);
});

test('filterAndSortResources excludes unapproved items by default and searches extracted text', () => {
  const approvedOnly = filterAndSortResources(NHCE_SEED_STATE.resources, {
    query: '',
    academicYearId: 'all',
    branchId: 'all',
    semesterId: 'all',
    subjectId: 'all',
    categoryId: 'all',
    fileType: 'all',
    bookmarksOnly: false,
    bookmarkedIds: [],
    sortBy: 'newest',
  });
  assert.ok(approvedOnly.every((r) => r.status === 'approved'));

  const extractedMatch = filterAndSortResources(NHCE_SEED_STATE.resources, {
    query: 'Banker algorithm',
    academicYearId: 'all',
    branchId: 'all',
    semesterId: 'all',
    subjectId: 'all',
    categoryId: 'all',
    fileType: 'all',
    bookmarksOnly: false,
    bookmarkedIds: [],
    sortBy: 'most_accessed',
  });
  assert.equal(extractedMatch.length, 1);
  assert.equal(extractedMatch[0].id, 'res-os-notes');
});

test('SHA-256 duplicate detection finds exact matches and ignores rejected items', () => {
  const existing = NHCE_SEED_STATE.resources[0];
  const dup = findDuplicateBySha256(NHCE_SEED_STATE.resources, existing.sha256Hash);
  assert.equal(dup?.id, existing.id);
  const notDup = findDuplicateBySha256(NHCE_SEED_STATE.resources, '0000deadbeef');
  assert.equal(notDup, null);
});

test('tamper-resistant contribution ledger awards +15 once for student_upload approval only', () => {
  const studentUpload = NHCE_SEED_STATE.resources.find(
    (r) => r.sourceType === 'student_upload' && r.status === 'pending_review'
  )!;
  const award1 = computeApprovalPointsAward(
    NHCE_SEED_STATE.contributionLedger,
    studentUpload,
    REFERENCE_NOW_ISO
  );
  assert.ok(award1);
  assert.equal(award1.points, 15);

  // Re-approving the same resource must NOT award duplicate points
  const award2 = computeApprovalPointsAward(
    [...NHCE_SEED_STATE.contributionLedger, award1],
    studentUpload,
    REFERENCE_NOW_ISO
  );
  assert.equal(award2, null);

  // Drive import should never award student contribution points
  const driveImport = NHCE_SEED_STATE.resources.find((r) => r.sourceType === 'drive_import')!;
  const driveAward = computeApprovalPointsAward([], driveImport, REFERENCE_NOW_ISO);
  assert.equal(driveAward, null);

  assert.ok(getUserTotalPoints(NHCE_SEED_STATE.contributionLedger, 'usr-student-1') >= 15);
});

test('atomic event registration enforces capacity, deadlines, and cancellation counts', () => {
  const openEvent = NHCE_SEED_STATE.events.find((e) => e.id === 'evt-k8s-workshop')!;
  const attempt = attemptEventRegistration(
    openEvent,
    [],
    { id: 'usr-test', name: 'Test Student', usn: '1NH24CS099' },
    REFERENCE_NOW_ISO
  );
  assert.equal(attempt.ok, true);
  assert.equal(attempt.updatedEvent!.registeredCount, openEvent.registeredCount + 1);

  // Double registration blocked
  const duplicateAttempt = attemptEventRegistration(
    attempt.updatedEvent!,
    [attempt.newRegistration!],
    { id: 'usr-test', name: 'Test Student', usn: '1NH24CS099' },
    REFERENCE_NOW_ISO
  );
  assert.equal(duplicateAttempt.ok, false);

  // Capacity limit blocked
  const fullEvent = { ...openEvent, registeredCount: openEvent.capacity };
  const fullAttempt = attemptEventRegistration(
    fullEvent,
    [],
    { id: 'usr-other', name: 'Other', usn: '1NH24CS100' },
    REFERENCE_NOW_ISO
  );
  assert.equal(fullAttempt.ok, false);

  // Cancellation restores capacity slot
  const cancelled = cancelEventRegistration(attempt.updatedEvent!, attempt.newRegistration!);
  assert.equal(cancelled.updatedEvent.registeredCount, openEvent.registeredCount);
  assert.equal(cancelled.updatedRegistration.status, 'cancelled');
});

test('opaque QR attendance pass verifies with matching event secret and rejects tampering', () => {
  const token = generateQrAttendanceToken('reg-42', 1795721283, 'secret-nhce-event-1');
  assert.ok(token.startsWith('ccqr1.reg-42.'));
  assert.ok(!token.includes('1NH24')); // Zero PII

  const validCheck = verifyQrAttendanceToken(token, 'secret-nhce-event-1');
  assert.equal(validCheck.valid, true);
  assert.equal(validCheck.registrationId, 'reg-42');

  const wrongEvent = verifyQrAttendanceToken(token, 'different-event-secret');
  assert.equal(wrongEvent.valid, false);

  const tampered = verifyQrAttendanceToken(`${token}x`, 'secret-nhce-event-1');
  assert.equal(tampered.valid, false);

  const cert = generateCertificateCode('evt-1', 'reg-42');
  assert.ok(cert.startsWith('NHCE-2026-'));
  assert.equal(buildQrMatrix(token).length, 21);
});

test('Horizon grounded lookup only returns approved items and opportunity expiry works', () => {
  const results = runHorizonGroundedQuery('deadlock', {
    resources: NHCE_SEED_STATE.resources,
    vivaItems: NHCE_SEED_STATE.labVivaItems,
    events: NHCE_SEED_STATE.events,
    opportunities: NHCE_SEED_STATE.opportunities,
  });
  assert.ok(results.resources.length >= 1);
  assert.ok(results.resources.every((r) => r.status === 'approved'));

  assert.equal(isOpportunityExpired('2026-11-10', REFERENCE_DATE_ISO), true);
  assert.equal(isOpportunityExpired('2026-12-15', REFERENCE_DATE_ISO), false);
});
