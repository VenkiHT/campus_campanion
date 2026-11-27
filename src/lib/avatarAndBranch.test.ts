import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AVATAR_MAX_BYTES,
  detectImageFormatFromBytes,
  extractManagedAvatarFileName,
  resolveSafeAvatarFilePath,
  validateAndDecodeAvatarDataUrl,
} from '../../server/avatarStorage';
import {
  CSE_DATA_SCIENCE_BRANCH,
  mergeCseDataScienceTaxonomy,
} from '../../server/db';
import { NHCE_SEED_STATE } from '../data/nhceSeed';

// Valid 1x1 PNG bytes
const VALID_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2dIAAAAASUVORK5CYII=';

// Minimal valid JPEG header bytes (>= 12 bytes)
const VALID_JPEG_BASE64 = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9,
]).toString('base64');

// Minimal valid WebP header bytes (RIFF....WEBP)
const VALID_WEBP_BASE64 = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x1a, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
]).toString('base64');

test('validateAndDecodeAvatarDataUrl accepts genuine PNG, JPEG, and WebP images', () => {
  const pngRes = validateAndDecodeAvatarDataUrl(`data:image/png;base64,${VALID_PNG_BASE64}`);
  assert.equal(pngRes.ok, true);
  if (pngRes.ok) {
    assert.equal(pngRes.mimeType, 'image/png');
    assert.equal(pngRes.extension, 'png');
  }

  const jpgRes = validateAndDecodeAvatarDataUrl(`data:image/jpeg;base64,${VALID_JPEG_BASE64}`);
  assert.equal(jpgRes.ok, true);
  if (jpgRes.ok) {
    assert.equal(jpgRes.mimeType, 'image/jpeg');
    assert.equal(jpgRes.extension, 'jpg');
  }

  const webpRes = validateAndDecodeAvatarDataUrl(`data:image/webp;base64,${VALID_WEBP_BASE64}`);
  assert.equal(webpRes.ok, true);
  if (webpRes.ok) {
    assert.equal(webpRes.mimeType, 'image/webp');
    assert.equal(webpRes.extension, 'webp');
  }
});

test('validateAndDecodeAvatarDataUrl rejects SVG, spoofed MIME types, and oversized payloads', () => {
  const svgRes = validateAndDecodeAvatarDataUrl(
    `data:image/svg+xml;base64,${Buffer.from('<svg></svg>').toString('base64')}`
  );
  assert.equal(svgRes.ok, false);

  // Plain text spoofed as PNG
  const spoofedRes = validateAndDecodeAvatarDataUrl(
    `data:image/png;base64,${Buffer.from('not really a png image at all').toString('base64')}`
  );
  assert.equal(spoofedRes.ok, false);

  // PNG bytes declared as JPEG
  const mismatchRes = validateAndDecodeAvatarDataUrl(`data:image/jpeg;base64,${VALID_PNG_BASE64}`);
  assert.equal(mismatchRes.ok, false);

  // Oversized buffer > 2 MiB
  const oversized = Buffer.alloc(AVATAR_MAX_BYTES + 1024, 0x00);
  oversized[0] = 0x89;
  oversized[1] = 0x50;
  oversized[2] = 0x4e;
  oversized[3] = 0x47;
  oversized[4] = 0x0d;
  oversized[5] = 0x0a;
  oversized[6] = 0x1a;
  oversized[7] = 0x0a;
  const tooBigRes = validateAndDecodeAvatarDataUrl(
    `data:image/png;base64,${oversized.toString('base64')}`
  );
  assert.equal(tooBigRes.ok, false);
});

test('resolveSafeAvatarFilePath blocks path traversal and non-avatar filenames', () => {
  assert.equal(resolveSafeAvatarFilePath('../campus_companion.db').ok, false);
  assert.equal(resolveSafeAvatarFilePath('avatar-user1.svg').ok, false);
  assert.equal(resolveSafeAvatarFilePath('avatar-usr123-abcdef12.png').ok, true);
  assert.equal(
    extractManagedAvatarFileName('/api/avatars/avatar-usr123-abcdef12.webp'),
    'avatar-usr123-abcdef12.webp'
  );
  assert.equal(extractManagedAvatarFileName('/api/avatars/../../etc/passwd'), null);
  assert.equal(detectImageFormatFromBytes(Buffer.from('short')), null);
});

test('mergeCseDataScienceTaxonomy adds CSE - Data Science non-destructively and is idempotent', () => {
  const { profile: _omit, ...seedShared } = structuredClone(NHCE_SEED_STATE);
  // Simulate pre-migration DB state without br-cse-ds or CSE-DS subjects
  const legacyState = {
    ...seedShared,
    branches: seedShared.branches.filter((b) => b.id !== 'br-cse-ds'),
    subjects: seedShared.subjects.filter((s) => s.branchId !== 'br-cse-ds'),
  };

  assert.equal(legacyState.branches.length, 4);

  const firstRun = mergeCseDataScienceTaxonomy(legacyState);
  assert.equal(firstRun.changed, true);
  assert.equal(firstRun.updated.branches.length, 5);
  assert.ok(
    firstRun.updated.branches.some(
      (b) => b.id === CSE_DATA_SCIENCE_BRANCH.id && b.name === 'CSE – Data Science'
    )
  );
  // Existing 4 branches preserved
  for (const code of ['CSE', 'ISE', 'AIML', 'ECE']) {
    assert.ok(firstRun.updated.branches.some((b) => b.code === code));
  }
  // CSE-DS starter subjects added
  assert.ok(firstRun.updated.subjects.some((s) => s.branchId === 'br-cse-ds'));

  // Re-running migration produces no duplicates and changed = false
  const secondRun = mergeCseDataScienceTaxonomy(firstRun.updated);
  assert.equal(secondRun.changed, false);
  assert.equal(secondRun.updated.branches.length, 5);
  assert.equal(secondRun.updated.subjects.length, firstRun.updated.subjects.length);
});
