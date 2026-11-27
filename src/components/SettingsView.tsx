import React, { useEffect, useRef, useState } from 'react';
import { Camera, Eye, KeyRound, Lock, Shield, Sliders, Trash2, User, Users } from 'lucide-react';
import type { CampusState, UserProfile, UserRole } from '../types/campus';
import {
  canCreateEvents,
  canManageDriveAndStructure,
  canModerate,
  formatRoleLabel,
} from '../lib/campusLogic';
import { campusApi, ApiError } from '../lib/apiClient';
import { hasCustomAvatar, UserAvatar } from './UserAvatar';

const AVATAR_MAX_BYTES = 2 * 1024 * 1024; // 2 MiB
const ACCEPTED_AVATAR_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

interface SettingsViewProps {
  state: CampusState;
  bootstrapAdminAvailable: boolean;
  passcodeConfigured: boolean;
  devUiPreviewRole: UserRole | null;
  onSetDevUiPreviewRole: (role: UserRole | null) => void;
  onUpdateProfile: (patch: Partial<Omit<UserProfile, 'role' | 'collegeId'>>) => Promise<void>;
  onUploadAvatar: (dataUrl: string) => Promise<void>;
  onRemoveAvatar: () => Promise<void>;
  onBootstrapAdmin: (passcode?: string) => Promise<void>;
}

const ASSIGNABLE_ROLES: UserRole[] = [
  'student',
  'trusted_contributor',
  'moderator',
  'college_admin',
  'platform_admin',
];

export function SettingsView({
  state,
  bootstrapAdminAvailable,
  passcodeConfigured,
  devUiPreviewRole,
  onSetDevUiPreviewRole,
  onUpdateProfile,
  onUploadAvatar,
  onRemoveAvatar,
  onBootstrapAdmin,
}: SettingsViewProps) {
  const { profile } = state;
  const [name, setName] = useState(profile.name);
  const [usn, setUsn] = useState(profile.usn);
  const [branchId, setBranchId] = useState(profile.branchId);
  const [semesterId, setSemesterId] = useState(profile.semesterId);
  const [schemeId, setSchemeId] = useState(profile.schemeId);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  // Profile photo upload state
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [avatarNotice, setAvatarNotice] = useState<string | null>(null);
  const hasPhoto = hasCustomAvatar(profile.avatarUrl);

  // Admin bootstrap state
  const [adminPasscode, setAdminPasscode] = useState('');
  const [bootstrapLoading, setBootstrapLoading] = useState(false);
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);
  const [bootstrapSuccess, setBootstrapSuccess] = useState<string | null>(null);

  // Real Admin User Role Management state
  const isAdmin = canManageDriveAndStructure(profile.role);
  const [collegeUsers, setCollegeUsers] = useState<UserProfile[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [roleUpdateNotice, setRoleUpdateNotice] = useState<string | null>(null);
  const [roleUpdateError, setRoleUpdateError] = useState<string | null>(null);

  useEffect(() => {
    setName(profile.name);
    setUsn(profile.usn);
    setBranchId(profile.branchId);
    setSemesterId(profile.semesterId);
    setSchemeId(profile.schemeId);
  }, [profile]);

  useEffect(() => {
    if (!isAdmin) return;
    setUsersLoading(true);
    campusApi
      .listCollegeUsers()
      .then((res) => setCollegeUsers(res.users))
      .catch(() => setCollegeUsers([]))
      .finally(() => setUsersLoading(false));
  }, [isAdmin, profile.role]);

  const handleAvatarFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setAvatarError(null);
    setAvatarNotice(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    const validExt =
      lowerName.endsWith('.jpg') ||
      lowerName.endsWith('.jpeg') ||
      lowerName.endsWith('.png') ||
      lowerName.endsWith('.webp');
    if (!ACCEPTED_AVATAR_TYPES.has(file.type.toLowerCase()) || !validExt) {
      setAvatarError('Unsupported file type. Please choose a JPG, JPEG, PNG, or WebP image.');
      e.target.value = '';
      return;
    }
    if (file.size > AVATAR_MAX_BYTES) {
      setAvatarError('Image is too large. Maximum allowed profile photo size is 2 MB.');
      e.target.value = '';
      return;
    }

    setAvatarBusy(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            resolve(reader.result);
          } else {
            reject(new Error('Could not read the selected image file.'));
          }
        };
        reader.onerror = () => reject(new Error('Could not read the selected image file.'));
        reader.readAsDataURL(file);
      });

      await onUploadAvatar(dataUrl);
      setAvatarNotice(hasPhoto ? 'Profile photo replaced.' : 'Profile photo uploaded.');
    } catch (err) {
      setAvatarError(
        err instanceof Error ? err.message : 'Unable to upload profile photo.'
      );
    } finally {
      setAvatarBusy(false);
      e.target.value = '';
    }
  };

  const handleRemoveAvatar = async () => {
    setAvatarError(null);
    setAvatarNotice(null);
    setAvatarBusy(true);
    try {
      await onRemoveAvatar();
      setAvatarNotice('Profile photo removed. Reverted to default avatar.');
    } catch (err) {
      setAvatarError(
        err instanceof Error ? err.message : 'Unable to remove profile photo.'
      );
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedNotice(null);
    if (!name.trim() || !usn.trim()) {
      setValidationError('Full name and NHCE USN are required.');
      return;
    }
    try {
      await onUpdateProfile({
        name: name.trim(),
        usn: usn.trim().toUpperCase(),
        branchId,
        semesterId,
        schemeId,
      });
      setValidationError(null);
      setSavedNotice('Academic profile updated on server.');
    } catch (err) {
      setValidationError(err instanceof Error ? err.message : 'Unable to save profile.');
    }
  };

  const handleClaimAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBootstrapError(null);
    setBootstrapSuccess(null);
    setBootstrapLoading(true);
    try {
      await onBootstrapAdmin(adminPasscode);
      setBootstrapSuccess('Initial College Admin role verified and granted on server.');
      setAdminPasscode('');
    } catch (err) {
      setBootstrapError(
        err instanceof ApiError ? err.message : 'Unable to claim initial College Admin role.'
      );
    } finally {
      setBootstrapLoading(false);
    }
  };

  const handleAssignRole = async (targetUserId: string, nextRole: UserRole) => {
    setRoleUpdateError(null);
    setRoleUpdateNotice(null);
    try {
      const res = await campusApi.assignUserRole(targetUserId, nextRole);
      setCollegeUsers((prev) =>
        prev.map((u) => (u.id === targetUserId ? res.user : u))
      );
      setRoleUpdateNotice(
        `Updated ${res.user.name} (${res.user.usn}) to ${formatRoleLabel(res.user.role)}.`
      );
    } catch (err) {
      setRoleUpdateError(err instanceof ApiError ? err.message : 'Unable to update role.');
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          Profile, Density &amp; Access Security
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Manage your NHCE student profile, layout density, and review your server-enforced RBAC permissions.
        </p>
      </div>

      {/* Server-Enforced Account Role & Permissions */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-blue-700" />
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Server-Enforced Role &amp; Permission Scope
            </h2>
          </div>
          <span className="font-mono text-xs font-semibold text-blue-700">
            Authenticated Role: {formatRoleLabel(profile.role)}
          </span>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700 flex items-start gap-2.5">
            <Lock className="h-4 w-4 text-slate-500 shrink-0 mt-0.5" />
            <span>
              Self-service role elevation is disabled. Every API mutation and restricted workflow
              verifies your role directly against the server database. Elevated roles (Trusted
              Contributor, Moderator, College Admin, Platform Admin) can only be assigned by an
              authorized administrator.
            </span>
          </div>

          <div className="flex flex-wrap gap-x-6 gap-y-1.5 text-xs text-slate-600">
            <span>
              Moderate Uploads &amp; Exam Bank:{' '}
              <strong className={canModerate(profile.role) ? 'text-emerald-700' : 'text-slate-500'}>
                {canModerate(profile.role) ? 'Authorized' : 'Student Read-Only'}
              </strong>
            </span>
            <span>
              Create Events / QR Check-In:{' '}
              <strong
                className={canCreateEvents(profile.role) ? 'text-emerald-700' : 'text-slate-500'}
              >
                {canCreateEvents(profile.role) ? 'Authorized' : 'Restricted'}
              </strong>
            </span>
            <span>
              Drive Sync, Users &amp; Taxonomy Admin:{' '}
              <strong
                className={
                  canManageDriveAndStructure(profile.role) ? 'text-emerald-700' : 'text-slate-500'
                }
              >
                {canManageDriveAndStructure(profile.role) ? 'Authorized' : 'Restricted'}
              </strong>
            </span>
          </div>

          {/* Secure One-Time Initial College Admin Setup (Only shown when available or env passcode configured) */}
          {!isAdmin && (bootstrapAdminAvailable || passcodeConfigured) && (
            <form
              onSubmit={handleClaimAdmin}
              className="mt-3 rounded-md border border-blue-200 bg-blue-50/50 p-4 space-y-3"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-blue-900">
                <KeyRound className="h-4 w-4 text-blue-700" />
                {passcodeConfigured
                  ? 'Administrator Passcode Verification'
                  : 'First-Run Initial College Admin Setup'}
              </div>
              <p className="text-xs text-slate-700">
                {passcodeConfigured
                  ? 'Enter the server-configured CAMPUS_ADMIN_PASSCODE to promote this account to College Admin.'
                  : 'No College Admin exists yet for NHCE. You may claim the initial College Admin account once; this setup route automatically locks afterward.'}
              </p>
              {bootstrapError && (
                <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                  {bootstrapError}
                </div>
              )}
              {bootstrapSuccess && (
                <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                  {bootstrapSuccess}
                </div>
              )}
              <div className="flex flex-col sm:flex-row gap-2">
                {passcodeConfigured && (
                  <input
                    type="password"
                    value={adminPasscode}
                    onChange={(e) => setAdminPasscode(e.target.value)}
                    placeholder="Enter server admin passcode"
                    aria-label="Administrator setup passcode"
                    className="flex-1 h-9 rounded-md border border-slate-300 bg-white px-3 text-xs"
                  />
                )}
                <button
                  type="submit"
                  disabled={bootstrapLoading}
                  aria-label="Claim initial College Admin account"
                  className="inline-flex items-center justify-center rounded-md bg-blue-700 hover:bg-blue-800 disabled:opacity-50 px-4 h-9 text-xs font-medium text-white whitespace-nowrap shrink-0"
                >
                  {bootstrapLoading ? 'Verifying…' : 'Claim Initial College Admin'}
                </button>
              </div>
            </form>
          )}
        </div>
      </section>

      {/* Real Server-Backed Role Administration (Admins Only) */}
      {isAdmin && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-blue-700" />
              <h2 className="font-display text-sm font-semibold text-slate-900">
                College Role Administration ({collegeUsers.length} accounts)
              </h2>
            </div>
            <span className="text-xs text-slate-500">Scoped to {state.college.code}</span>
          </div>

          <div className="p-5 space-y-3">
            {roleUpdateError && (
              <div className="rounded-md border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-800">
                {roleUpdateError}
              </div>
            )}
            {roleUpdateNotice && (
              <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-800">
                {roleUpdateNotice}
              </div>
            )}

            {usersLoading ? (
              <div className="text-xs text-slate-500">Loading registered campus accounts…</div>
            ) : (
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-md">
                {collegeUsers.map((u) => {
                  const isSelf = u.id === profile.id;
                  const canGrantPlatformAdmin = profile.role === 'platform_admin';
                  return (
                    <div
                      key={u.id}
                      className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <UserAvatar src={u.avatarUrl} name={u.name} size="sm" />
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">
                            {u.name}{' '}
                            {isSelf && <span className="text-slate-400 font-normal">(You)</span>}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500 truncate">
                            {u.usn} · {u.email}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <select
                          aria-label={`Assign role for ${u.email}`}
                          disabled={isSelf || (u.role === 'platform_admin' && !canGrantPlatformAdmin)}
                          value={u.role}
                          onChange={(e) => handleAssignRole(u.id, e.target.value as UserRole)}
                          className="h-9 rounded-md border border-slate-300 bg-white disabled:bg-slate-100 px-2.5 text-xs font-medium text-slate-800"
                        >
                          {ASSIGNABLE_ROLES.map((r) => (
                            <option
                              key={r}
                              value={r}
                              disabled={r === 'platform_admin' && !canGrantPlatformAdmin}
                            >
                              {formatRoleLabel(r)}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Development-Only Visual UI Layout Preview (Zero Real Permissions) */}
      {import.meta.env.DEV && (
        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Eye className="h-4 w-4 text-amber-700" />
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Development-Only UI Layout Preview
              </h2>
            </div>
            <span className="font-mono text-[11px] text-amber-700 font-semibold">
              DEV MODE ONLY · NO REAL PERMISSIONS
            </span>
          </div>
          <p className="text-xs text-slate-600">
            Inspect how navigation and restricted banners render for another role without changing
            your actual account privileges. All API endpoints remain locked to your server role (
            <strong>{formatRoleLabel(profile.role)}</strong>).
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select development UI preview role"
              value={devUiPreviewRole ?? ''}
              onChange={(e) =>
                onSetDevUiPreviewRole(
                  e.target.value ? (e.target.value as UserRole) : null
                )
              }
              className="h-9 rounded-md border border-slate-300 bg-white px-3 text-xs text-slate-800"
            >
              <option value="">Off — Use Actual Role ({formatRoleLabel(profile.role)})</option>
              {ASSIGNABLE_ROLES.map((r) => (
                <option key={r} value={r}>
                  Preview UI as {formatRoleLabel(r)}
                </option>
              ))}
            </select>
            {devUiPreviewRole && (
              <button
                type="button"
                onClick={() => onSetDevUiPreviewRole(null)}
                className="text-xs font-medium text-blue-700 hover:underline"
              >
                Clear Preview
              </button>
            )}
          </div>
        </section>
      )}

      {/* Workspace Density Toggle */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Sliders className="h-5 w-5 text-slate-500 mt-0.5 shrink-0" />
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Compact Workspace Density
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Tightens card padding and table row heights for high-density academic browsing.
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={profile.compactDensity}
          aria-label="Toggle compact workspace density"
          onClick={() => onUpdateProfile({ compactDensity: !profile.compactDensity })}
          className={`inline-flex items-center justify-center rounded-md px-4 h-10 text-sm font-medium border transition-colors whitespace-nowrap shrink-0 ${
            profile.compactDensity
              ? 'bg-blue-700 text-white border-blue-700'
              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
          }`}
        >
          {profile.compactDensity ? 'Compact: On' : 'Compact: Off'}
        </button>
      </section>

      {/* Academic Profile Form */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
          <User className="h-4 w-4 text-slate-500" />
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Student Academic Identity
          </h2>
        </div>

        <form onSubmit={handleSaveProfile} className="p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-200">
            <div className="flex items-center gap-4 min-w-0">
              <UserAvatar src={profile.avatarUrl} name={profile.name} size="lg" />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900 truncate">{profile.email}</div>
                <div className="text-xs text-slate-500">
                  College scope locked to {state.college.name} ({state.college.code})
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  JPG, JPEG, PNG, or WebP · Max 2 MB
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <input
                ref={avatarInputRef}
                id="profile-avatar-upload"
                type="file"
                accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                onChange={handleAvatarFileSelected}
                aria-label="Choose profile photo file"
                className="sr-only"
              />
              <button
                type="button"
                disabled={avatarBusy}
                onClick={() => avatarInputRef.current?.click()}
                aria-label={hasPhoto ? 'Replace profile photo' : 'Upload profile photo'}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 px-3 h-9 text-xs font-medium text-slate-800 whitespace-nowrap shrink-0"
              >
                <Camera className="h-3.5 w-3.5 text-slate-500" />
                {avatarBusy
                  ? 'Updating…'
                  : hasPhoto
                  ? 'Replace Photo'
                  : 'Upload Photo'}
              </button>

              {hasPhoto && (
                <button
                  type="button"
                  disabled={avatarBusy}
                  onClick={handleRemoveAvatar}
                  aria-label="Remove profile photo"
                  className="inline-flex items-center gap-1.5 rounded-md border border-rose-200 bg-white hover:bg-rose-50 disabled:opacity-50 px-3 h-9 text-xs font-medium text-rose-700 whitespace-nowrap shrink-0"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove Photo
                </button>
              )}
            </div>
          </div>

          {avatarError && (
            <div
              role="alert"
              className="rounded-md border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
            >
              {avatarError}
            </div>
          )}
          {avatarNotice && (
            <div
              role="status"
              className="rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800"
            >
              {avatarNotice}
            </div>
          )}

          {validationError && (
            <div className="rounded-md border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
              {validationError}
            </div>
          )}
          {savedNotice && (
            <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
              {savedNotice}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prof-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Full Name
              </label>
              <input
                id="prof-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900"
              />
            </div>

            <div>
              <label htmlFor="prof-usn" className="block text-xs font-semibold text-slate-700 mb-1.5">
                NHCE USN
              </label>
              <input
                id="prof-usn"
                type="text"
                value={usn}
                onChange={(e) => setUsn(e.target.value)}
                className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-sm font-mono text-slate-900"
              />
            </div>

            <div>
              <label htmlFor="prof-branch" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Branch
              </label>
              <select
                id="prof-branch"
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900"
              >
                {state.branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="prof-sem" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Current Semester
              </label>
              <select
                id="prof-sem"
                value={semesterId}
                onChange={(e) => setSemesterId(e.target.value)}
                className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900"
              >
                {state.semesters.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="prof-scheme" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Curriculum Scheme
              </label>
              <select
                id="prof-scheme"
                value={schemeId}
                onChange={(e) => setSchemeId(e.target.value)}
                className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900"
              >
                {state.schemes.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              aria-label="Save academic profile"
              className="inline-flex items-center justify-center rounded-md bg-blue-700 hover:bg-blue-800 px-4 h-10 text-sm font-medium text-white whitespace-nowrap shrink-0"
            >
              Save Profile Changes
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
