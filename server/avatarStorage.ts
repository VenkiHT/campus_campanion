import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const AVATAR_MAX_BYTES = 2 * 1024 * 1024; // 2 MiB
export const ALLOWED_AVATAR_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type AllowedAvatarMimeType = (typeof ALLOWED_AVATAR_MIME_TYPES)[number];

const AVATAR_DIR = path.resolve(process.cwd(), 'data', 'avatars');
const SAFE_AVATAR_FILENAME_RE = /^avatar-[a-zA-Z0-9_-]{3,80}\.(jpg|png|webp)$/;

export interface ValidatedAvatarPayload {
  ok: true;
  buffer: Buffer;
  mimeType: AllowedAvatarMimeType;
  extension: 'jpg' | 'png' | 'webp';
  sizeBytes: number;
}

export interface InvalidAvatarPayload {
  ok: false;
  error: string;
}

export type AvatarValidationResult = ValidatedAvatarPayload | InvalidAvatarPayload;

/**
 * Inspects leading magic bytes to verify genuine JPEG, PNG, or WebP image payloads.
 */
export function detectImageFormatFromBytes(
  buffer: Buffer
): { mimeType: AllowedAvatarMimeType; extension: 'jpg' | 'png' | 'webp' } | null {
  if (buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mimeType: 'image/jpeg', extension: 'jpg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mimeType: 'image/png', extension: 'png' };
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mimeType: 'image/webp', extension: 'webp' };
  }

  return null;
}

/**
 * Validates a client-submitted data URL (data:image/...;base64,...) for format,
 * decoded byte length (<= 2 MiB), and genuine binary magic bytes.
 */
export function validateAndDecodeAvatarDataUrl(dataUrl: unknown): AvatarValidationResult {
  if (typeof dataUrl !== 'string' || !dataUrl.trim()) {
    return { ok: false, error: 'Please select a valid image file (JPG, PNG, or WebP).' };
  }

  const trimmed = dataUrl.trim();
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i.exec(trimmed);
  if (!match) {
    return {
      ok: false,
      error: 'Unsupported image format. Only JPG, JPEG, PNG, and WebP images are allowed.',
    };
  }

  const declaredMime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const base64Body = match[2].replace(/\s+/g, '');

  // Pre-check approximate decoded size before allocating large buffers
  const estimatedBytes = Math.floor((base64Body.length * 3) / 4);
  if (estimatedBytes > AVATAR_MAX_BYTES + 1024) {
    return {
      ok: false,
      error: 'Profile photo exceeds the 2 MB maximum file size limit.',
    };
  }

  const buffer = Buffer.from(base64Body, 'base64');
  if (buffer.length === 0) {
    return { ok: false, error: 'Uploaded image file is empty.' };
  }
  if (buffer.length > AVATAR_MAX_BYTES) {
    return {
      ok: false,
      error: 'Profile photo exceeds the 2 MB maximum file size limit.',
    };
  }

  const detected = detectImageFormatFromBytes(buffer);
  if (!detected) {
    return {
      ok: false,
      error: 'File content is not a valid JPG, PNG, or WebP image.',
    };
  }

  if (detected.mimeType !== declaredMime) {
    return {
      ok: false,
      error: 'Image file content does not match the declared file type.',
    };
  }

  return {
    ok: true,
    buffer,
    mimeType: detected.mimeType,
    extension: detected.extension,
    sizeBytes: buffer.length,
  };
}

export function getAvatarStorageDir(): string {
  fs.mkdirSync(AVATAR_DIR, { recursive: true });
  return AVATAR_DIR;
}

export function resolveSafeAvatarFilePath(fileName: string): {
  ok: true;
  filePath: string;
  mimeType: AllowedAvatarMimeType;
} | {
  ok: false;
} {
  if (!SAFE_AVATAR_FILENAME_RE.test(fileName)) {
    return { ok: false };
  }
  const dir = getAvatarStorageDir();
  const resolved = path.resolve(dir, fileName);
  if (!resolved.startsWith(dir + path.sep)) {
    return { ok: false };
  }
  const ext = path.extname(fileName).toLowerCase();
  const mimeType: AllowedAvatarMimeType =
    ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  return { ok: true, filePath: resolved, mimeType };
}

export function extractManagedAvatarFileName(avatarUrl: string | null | undefined): string | null {
  if (!avatarUrl || !avatarUrl.startsWith('/api/avatars/')) return null;
  const candidate = avatarUrl.slice('/api/avatars/'.length).split('?')[0];
  return SAFE_AVATAR_FILENAME_RE.test(candidate) ? candidate : null;
}

export function saveUserAvatarFile(
  userId: string,
  payload: ValidatedAvatarPayload
): { fileName: string; avatarUrl: string } {
  const dir = getAvatarStorageDir();
  const safeUserFragment = userId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'user';
  const nonce = crypto.randomBytes(8).toString('hex');
  const fileName = `avatar-${safeUserFragment}-${nonce}.${payload.extension}`;
  const targetPath = path.resolve(dir, fileName);
  if (!targetPath.startsWith(dir + path.sep)) {
    throw new Error('Invalid avatar storage path.');
  }
  fs.writeFileSync(targetPath, payload.buffer);
  return {
    fileName,
    avatarUrl: `/api/avatars/${fileName}`,
  };
}

export function deleteManagedAvatarFile(avatarUrl: string | null | undefined): void {
  const fileName = extractManagedAvatarFileName(avatarUrl);
  if (!fileName) return;
  const resolved = resolveSafeAvatarFilePath(fileName);
  if (!resolved.ok) return;
  try {
    if (fs.existsSync(resolved.filePath)) {
      fs.unlinkSync(resolved.filePath);
    }
  } catch {
    // Best-effort cleanup of replaced avatar file
  }
}
