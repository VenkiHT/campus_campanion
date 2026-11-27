import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateSgpa,
  calculateCumulativeCgpa,
  calculateProjectedGpa,
  requiredSgpaForTargetCgpa,
  hasTimetableConflict,
} from './academicCalc';
import { hashPassword, verifyPassword } from '../../server/auth';
import { mapDrivePathToTaxonomy } from '../../server/driveSync';

test('calculateSgpa computes credit-weighted 10-point NHCE SGPA accurately', () => {
  const res = calculateSgpa([
    { id: 'c1', subjectCode: '24MAC31', subjectName: 'Maths III', credits: 4, grade: 'O' }, // 40
    { id: 'c2', subjectCode: '24CSK33', subjectName: 'ADS', credits: 4, grade: 'A+' }, // 36
    { id: 'c3', subjectCode: '22CSE35', subjectName: 'SE', credits: 3, grade: 'A' }, // 24
  ]);
  assert.equal(res.totalCredits, 11);
  assert.equal(res.earnedPoints, 100);
  assert.equal(res.sgpa, 9.09);
});

test('calculateCumulativeCgpa and calculateProjectedGpa combine prior, current, and future terms', () => {
  const currentCum = calculateCumulativeCgpa(40, 8.5, [
    { id: 'c1', subjectCode: '24MAC31', subjectName: 'Maths III', credits: 4, grade: 'O' },
    { id: 'c2', subjectCode: '24CSK33', subjectName: 'ADS', credits: 4, grade: 'O' },
  ]);
  // (40*8.5 + 80) / 48 = 420 / 48 = 8.75
  assert.equal(currentCum.cgpa, 8.75);
  assert.equal(currentCum.cumulativeCredits, 48);

  const proj = calculateProjectedGpa(
    40,
    8.5,
    [
      { id: 'c1', subjectCode: '24MAC31', subjectName: 'Maths III', credits: 4, grade: 'O' },
      { id: 'c2', subjectCode: '24CSK33', subjectName: 'ADS', credits: 4, grade: 'O' },
    ],
    [{ id: 'p1', subjectCode: '24CSK41', subjectName: 'OS', credits: 12, grade: 'A+' }]
  );
  // (420 + 108) / 60 = 528 / 60 = 8.8
  assert.equal(proj.currentSgpa, 10);
  assert.equal(proj.currentCgpa, 8.75);
  assert.equal(proj.projectedSgpa, 9);
  assert.equal(proj.projectedCgpa, 8.8);
});

test('requiredSgpaForTargetCgpa flags achievable vs mathematically unreachable targets', () => {
  const reachable = requiredSgpaForTargetCgpa(48, 8.75, 16, 9.0);
  // (9.0*64 - 8.75*48)/16 = (576 - 420)/16 = 9.75
  assert.equal(reachable.requiredSgpa, 9.75);
  assert.equal(reachable.achievable, true);

  const impossible = requiredSgpaForTargetCgpa(80, 7.5, 10, 9.5);
  assert.equal(impossible.achievable, false);
});

test('hasTimetableConflict detects overlapping slots on the same day and ignores adjacent slots', () => {
  const existing = [
    {
      id: 't1',
      userId: 'u1',
      dayOfWeek: 'Mon' as const,
      startHour: 9,
      durationHours: 2,
      subjectId: 'sub-ads',
      subjectCode: '24CSK33',
      subjectName: 'ADS Lab',
      slotType: 'Lab' as const,
      room: 'Lab-2',
      faculty: 'Dr. R',
    },
  ];
  assert.equal(hasTimetableConflict(existing, 'Mon', 10, 1)?.id, 't1');
  assert.equal(hasTimetableConflict(existing, 'Mon', 11, 1), null);
  assert.equal(hasTimetableConflict(existing, 'Tue', 9, 2), null);
});

test('scrypt password hashing verifies matching password and rejects wrong password', () => {
  const hashed = hashPassword('NHCE_Student#2026');
  assert.ok(hashed.startsWith('scrypt$'));
  assert.equal(verifyPassword('NHCE_Student#2026', hashed), true);
  assert.equal(verifyPassword('WrongPassword123', hashed), false);
});

test('mapDrivePathToTaxonomy classifies 1st Year PYQs and 2nd Year subject folders cleanly', () => {
  const pyqMap = mapDrivePathToTaxonomy(
    '/1st Year',
    '1st ODD Semester Question Papers 2022-23 (1).pdf'
  );
  assert.equal(pyqMap.academicYearId, 'yr-1');
  assert.equal(pyqMap.categoryId, 'cat-pyq');
  assert.equal(pyqMap.isExamRelevant, true);

  const dldMap = mapDrivePathToTaxonomy('/2nd Year/DIGITAL LOGIC', '22CSK33_M2.pptx');
  assert.equal(dldMap.academicYearId, 'yr-2');
  assert.equal(dldMap.subjectId, 'sub-24csk33');
  assert.equal(dldMap.moduleNumber, 2);
});
