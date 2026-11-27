import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  BarChart3,
  CheckCircle2,
  HardDrive,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { AcademicResource, CampusState, ResourceStatus } from '../types/campus';
import {
  canManageDriveAndStructure,
  canModerate,
  findDuplicateBySha256,
  formatBytes,
  formatRoleLabel,
} from '../lib/campusLogic';
import { UserAvatar } from './UserAvatar';

function RoleGateNotice({
  requiredRole,
  currentRole,
  onOpenSettings,
}: {
  requiredRole: string;
  currentRole: string;
  onOpenSettings: () => void;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-lg p-6 max-w-2xl space-y-3">
      <div className="flex items-center gap-2 text-amber-700 font-semibold text-sm">
        <Lock className="h-4 w-4" />
        Role Restricted Governance Area
      </div>
      <p className="text-sm text-slate-700">
        Your current active role is <strong>{currentRole}</strong>. Accessing this workspace
        requires <strong>{requiredRole}</strong> privileges per the 5-tier RBAC matrix.
      </p>
      <button
        type="button"
        onClick={onOpenSettings}
        aria-label="Open settings to switch RBAC role"
        className="inline-flex items-center rounded-md bg-blue-700 hover:bg-blue-800 px-4 h-10 text-sm font-medium text-white whitespace-nowrap shrink-0"
      >
        Switch Role in Settings
      </button>
    </div>
  );
}

/* ===========================
   1. MODERATION QUEUE VIEW
   =========================== */

interface AdminModerationViewProps {
  state: CampusState;
  userAvatars?: Record<string, string>;
  onModerateResource: (
    resourceId: string,
    newStatus: ResourceStatus,
    note?: string
  ) => void;
  onOpenSettings: () => void;
}

export function AdminModerationView({
  state,
  userAvatars = {},
  onModerateResource,
  onOpenSettings,
}: AdminModerationViewProps) {
  const [filter, setFilter] = useState<'queue' | 'approved' | 'rejected'>('queue');
  const [notesById, setNotesById] = useState<Record<string, string>>({});

  if (!canModerate(state.profile.role)) {
    return (
      <RoleGateNotice
        requiredRole="Moderator, College Admin, or Platform Admin"
        currentRole={formatRoleLabel(state.profile.role)}
        onOpenSettings={onOpenSettings}
      />
    );
  }

  const subjectById = new Map(state.subjects.map((s) => [s.id, s]));
  const categoryById = new Map(state.categories.map((c) => [c.id, c]));

  const visibleResources = state.resources.filter((r) => {
    if (filter === 'queue') {
      return (
        r.status === 'pending_review' ||
        r.status === 'ai_reviewed' ||
        r.status === 'needs_correction'
      );
    }
    if (filter === 'approved') return r.status === 'approved';
    return r.status === 'rejected' || r.status === 'archived';
  });

  return (
    <div className="space-y-6">
      <div>
        <div className="inline-flex items-center gap-1.5 text-xs font-mono text-blue-700 font-semibold">
          <ShieldCheck className="h-3.5 w-3.5" /> Moderator Governance Queue
        </div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 mt-1">
          Resource Moderation Queue
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Verify SHA-256 duplicate flags, taxonomy placement, and syllabus alignment. Approving a student upload awards <span className="font-mono font-semibold text-emerald-700">+15 pts</span> once via the contribution ledger.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {(
          [
            ['queue', 'Pending Review'],
            ['approved', 'Approved'],
            ['rejected', 'Rejected / Archived'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`px-3 h-9 rounded-md text-xs font-medium whitespace-nowrap shrink-0 ${
              filter === key
                ? 'bg-blue-700 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
        {visibleResources.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">
            No resources currently in this moderation state.
          </div>
        ) : (
          visibleResources.map((res: AcademicResource) => {
            const sub = subjectById.get(res.subjectId);
            const cat = categoryById.get(res.categoryId);
            const dup = findDuplicateBySha256(state.resources, res.sha256Hash, res.id);
            const note = notesById[res.id] ?? res.moderationNote ?? '';

            return (
              <div key={res.id} className="p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2">
                      <span className="font-mono font-semibold text-blue-700">{sub?.code}</span>
                      <span>·</span>
                      <span>{cat?.name}</span>
                      <span>·</span>
                      <span className="font-mono uppercase">{res.fileType}</span>
                      <span>·</span>
                      <span className="font-mono tabular-nums">
                        {formatBytes(res.fileSizeBytes)}
                      </span>
                      <span>·</span>
                      <span className="font-semibold text-amber-700 capitalize">
                        {res.status.replace('_', ' ')}
                      </span>
                    </div>
                    <h2 className="font-display text-base font-semibold text-slate-900">
                      {res.title}
                    </h2>
                    <p className="text-xs text-slate-600">{res.description}</p>
                    <div className="text-[11px] font-mono text-slate-500 break-all tabular-nums flex flex-wrap items-center gap-1.5">
                      <UserAvatar
                        src={userAvatars[res.uploadedById]}
                        name={res.uploadedByName}
                        size="xs"
                      />
                      <span>
                        Uploaded by {res.uploadedByName} ({res.sourceType}) · SHA-256:{' '}
                        {res.sha256Hash.slice(0, 24)}…
                      </span>
                    </div>
                  </div>
                </div>

                {dup && (
                  <div className="rounded-md border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
                    Duplicate SHA-256 candidate matching &ldquo;{dup.title}&rdquo; ({dup.status}).
                  </div>
                )}

                <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={note}
                    onChange={(e) =>
                      setNotesById((prev) => ({ ...prev, [res.id]: e.target.value }))
                    }
                    placeholder="Optional moderator note (reason for correction or rejection)"
                    aria-label={`Moderator note for ${res.title}`}
                    className="flex-1 h-9 rounded-md border border-slate-300 bg-white px-3 text-xs"
                  />

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {res.status !== 'approved' && (
                      <button
                        type="button"
                        onClick={() => onModerateResource(res.id, 'approved', note)}
                        aria-label={`Approve ${res.title}`}
                        className="inline-flex items-center gap-1 rounded-md bg-emerald-700 hover:bg-emerald-800 px-3 h-9 text-xs font-medium text-white whitespace-nowrap shrink-0"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Approve{res.sourceType === 'student_upload' ? ' (+15 pts)' : ''}
                      </button>
                    )}

                    {res.status !== 'needs_correction' && res.status !== 'approved' && (
                      <button
                        type="button"
                        onClick={() => onModerateResource(res.id, 'needs_correction', note)}
                        aria-label={`Request correction for ${res.title}`}
                        className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 hover:bg-amber-100 px-3 h-9 text-xs font-medium text-amber-900 whitespace-nowrap shrink-0"
                      >
                        Needs Correction
                      </button>
                    )}

                    {res.status !== 'rejected' && (
                      <button
                        type="button"
                        onClick={() => onModerateResource(res.id, 'rejected', note)}
                        aria-label={`Reject ${res.title}`}
                        className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white hover:bg-rose-50 px-3 h-9 text-xs font-medium text-rose-700 whitespace-nowrap shrink-0"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Reject
                      </button>
                    )}

                    {res.status === 'approved' && (
                      <button
                        type="button"
                        onClick={() => onModerateResource(res.id, 'archived', note)}
                        aria-label={`Archive ${res.title}`}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 px-3 h-9 text-xs font-medium text-slate-700 whitespace-nowrap shrink-0"
                      >
                        <Archive className="h-3.5 w-3.5" />
                        Archive
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

/* ===========================
   2. DRIVE SYNC ADMIN VIEW
   =========================== */

interface AdminDriveViewProps {
  state: CampusState;
  latestReport: import('../types/campus').DriveSyncReport | null;
  onTriggerLiveSync: () => Promise<import('../types/campus').DriveSyncReport>;
  onOpenResource: (resourceId: string) => void;
  onOpenSettings: () => void;
}

export function AdminDriveView({
  state,
  latestReport,
  onTriggerLiveSync,
  onOpenResource,
  onOpenSettings,
}: AdminDriveViewProps) {
  const [syncing, setSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  if (!canManageDriveAndStructure(state.profile.role)) {
    return (
      <RoleGateNotice
        requiredRole="College Admin or Platform Admin"
        currentRole={formatRoleLabel(state.profile.role)}
        onOpenSettings={onOpenSettings}
      />
    );
  }

  const subjectById = new Map(state.subjects.map((s) => [s.id, s]));
  const resourceByDriveId = new Map(
    state.resources.filter((r) => r.driveFileId).map((r) => [r.driveFileId!, r])
  );

  const handleSyncNow = async () => {
    setSyncing(true);
    setSyncError(null);
    setSyncNotice(null);
    try {
      const report = await onTriggerLiveSync();
      setSyncNotice(
        `Live Google Drive sync completed: ${report.importedCount} newly imported, ${report.duplicateCount} already synced/duplicates, ${report.skippedCount} skipped (system/unsupported files), ${report.errorCount} inaccessible folder errors.`
      );
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Google Drive sync failed.');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="inline-flex items-center gap-1.5 text-xs font-mono text-blue-700 font-semibold">
          <HardDrive className="h-3.5 w-3.5" /> NHCE Google Drive Live Sync Pipeline
        </div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 mt-1">
          Google Drive Ingestion Administration
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Server-side crawler inspects both NHCE shared folders, maps academic files across the 7-level taxonomy, skips system/dev folders, deduplicates existing items, and serves safe previews &amp; downloads without exposing credentials to the browser.
        </p>
      </div>

      {/* Live Sync Action Banner */}
      <div className="rounded-lg border border-slate-200 bg-white p-4 text-xs text-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <strong className="text-slate-900">Server-Side Drive Sync Status:</strong>{' '}
          <span className="font-mono text-emerald-700 font-semibold">
            {latestReport
              ? `Active (${latestReport.totalDiscoveredFiles} academic files indexed · last run ${latestReport.syncedAt.slice(0, 16).replace('T', ' ')})`
              : 'Ready to sync NHCE folders'}
          </span>
        </div>
        <button
          type="button"
          disabled={syncing}
          onClick={handleSyncNow}
          aria-label="Sync NHCE Google Drive folders now"
          className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 hover:bg-blue-800 disabled:opacity-50 px-4 h-9 text-xs font-medium text-white whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
          {syncing ? 'Syncing Drive Folders…' : 'Sync Drive Folders Now'}
        </button>
      </div>

      {syncNotice && (
        <div role="status" className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
          {syncNotice}
        </div>
      )}
      {syncError && (
        <div role="alert" className="rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          {syncError}
        </div>
      )}

      {/* Configured NHCE Root Folders */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {state.driveSources.map((src) => (
          <div key={src.id} className="bg-white border border-slate-200 rounded-lg p-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-mono font-semibold text-blue-700">{src.yearTag}</span>
              <span
                className={`font-semibold capitalize ${
                  src.lastSyncStatus === 'synced' ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {src.lastSyncStatus.replace('_', ' ')}
              </span>
            </div>
            <h2 className="font-display text-base font-bold text-slate-900">{src.label}</h2>
            <div className="text-xs font-mono text-slate-600 break-all bg-slate-50 border border-slate-200 rounded px-2.5 py-1.5">
              Folder ID: {src.driveFolderId}
            </div>
            <div className="grid grid-cols-3 gap-2 pt-2 text-xs">
              <div>
                <div className="text-slate-500">Accessible Files</div>
                <div className="font-mono font-semibold text-slate-900 tabular-nums">
                  {src.discoveredFilesCount}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Skipped Noise</div>
                <div className="font-mono font-semibold text-amber-700 tabular-nums">
                  {src.skippedCount ?? 0}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Duplicates</div>
                <div className="font-mono font-semibold text-slate-600 tabular-nums">
                  {src.duplicateCount ?? 0}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Skipped / Inaccessible Transparency Report */}
      {latestReport && (latestReport.skippedItems.length > 0 || latestReport.errors.length > 0) && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Skipped &amp; Inaccessible Items Report ({latestReport.skippedCount} skipped ·{' '}
              {latestReport.errorCount} errors)
            </h2>
          </div>
          <div className="divide-y divide-slate-200 max-h-60 overflow-y-auto">
            {latestReport.errors.map((err, idx) => (
              <div key={`err-${idx}`} className="px-5 py-2.5 text-xs text-rose-800 bg-rose-50/40">
                <span className="font-mono font-semibold">{err.path}</span> — {err.reason}
              </div>
            ))}
            {latestReport.skippedItems.map((sk, idx) => (
              <div key={`sk-${idx}`} className="px-5 py-2.5 text-xs text-slate-600">
                <span className="font-mono text-slate-800">{sk.path}</span> — {sk.reason}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Discovered & Imported Drive Items */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Synced NHCE Drive Inventory ({state.driveDiscoveredItems.length})
          </h2>
        </div>
        <div className="divide-y divide-slate-200 max-h-[460px] overflow-y-auto">
          {state.driveDiscoveredItems.map((item) => {
            const sub = item.mappedSubjectId ? subjectById.get(item.mappedSubjectId) : null;
            const linkedResource = resourceByDriveId.get(item.driveFileId);
            return (
              <div
                key={item.id}
                className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="text-sm font-semibold text-slate-900 break-all">{item.name}</div>
                  <div className="text-xs font-mono text-slate-500 truncate">{item.folderPath}</div>
                  <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2">
                    <span>Subject: {sub ? `${sub.code} (${sub.name})` : 'Unmapped'}</span>
                    <span>·</span>
                    <span
                      className={`font-semibold ${
                        item.importStatus === 'imported'
                          ? 'text-emerald-700'
                          : item.importStatus === 'source_deleted'
                          ? 'text-rose-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {item.importStatus.replace('_', ' ')}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {linkedResource && (
                    <button
                      type="button"
                      onClick={() => onOpenResource(linkedResource.id)}
                      className="rounded-md border border-slate-300 bg-white hover:bg-slate-50 px-3 h-8 text-xs font-medium text-slate-800 whitespace-nowrap shrink-0"
                    >
                      Preview in Hub
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

/* ===========================
   3. ANALYTICS & TAXONOMY VIEW
   =========================== */

interface AdminAnalyticsStructureViewProps {
  state: CampusState;
  onAddSubject: (payload: {
    academicYearId: string;
    branchId: string;
    schemeId: string;
    semesterId: string;
    code: string;
    name: string;
    credits: number;
  }) => void;
  onToggleSubjectActive: (subjectId: string) => void;
  onOpenSettings: () => void;
}

export function AdminAnalyticsStructureView({
  state,
  onAddSubject,
  onToggleSubjectActive,
  onOpenSettings,
}: AdminAnalyticsStructureViewProps) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [credits, setCredits] = useState('4');
  const [branchId, setBranchId] = useState(state.branches[0]?.id ?? '');
  const [semesterId, setSemesterId] = useState(state.semesters[2]?.id ?? state.semesters[0]?.id ?? '');
  const [schemeId, setSchemeId] = useState(state.schemes[0]?.id ?? '');
  const [error, setError] = useState<string | null>(null);

  const subjectMetrics = useMemo(() => {
    return state.subjects.map((sub) => {
      const approved = state.resources.filter(
        (r) => r.status === 'approved' && r.subjectId === sub.id
      );
      const views = approved.reduce((sum, r) => sum + r.accessCount, 0);
      return { subject: sub, resourceCount: approved.length, views };
    });
  }, [state.subjects, state.resources]);

  if (!canManageDriveAndStructure(state.profile.role)) {
    return (
      <RoleGateNotice
        requiredRole="College Admin or Platform Admin"
        currentRole={formatRoleLabel(state.profile.role)}
        onOpenSettings={onOpenSettings}
      />
    );
  }

  const totalViews = subjectMetrics.reduce((s, m) => s + m.views, 0);
  const maxViews = Math.max(1, ...subjectMetrics.map((m) => m.views));

  const handleAddSubject = (e: React.FormEvent) => {
    e.preventDefault();
    const credNum = Number(credits);
    if (!code.trim() || !name.trim() || !Number.isFinite(credNum) || credNum < 1) {
      setError('Subject code, name, and valid credits (1–6) are required.');
      return;
    }
    const sem = state.semesters.find((s) => s.id === semesterId);
    onAddSubject({
      academicYearId: sem?.academicYearId ?? 'yr-2',
      branchId,
      schemeId,
      semesterId,
      code: code.trim().toUpperCase(),
      name: name.trim(),
      credits: credNum,
    });
    setCode('');
    setName('');
    setError(null);
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="inline-flex items-center gap-1.5 text-xs font-mono text-blue-700 font-semibold">
          <BarChart3 className="h-3.5 w-3.5" /> Privacy-Preserving Campus Analytics &amp; Taxonomy
        </div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 mt-1">
          Analytics &amp; Academic Structure Manager
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Aggregate subject-level access telemetry only — individual student browsing histories are never tracked or exposed to admins.
        </p>
      </div>

      {/* Aggregate KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y lg:divide-y-0 divide-x divide-slate-200">
        <div className="p-4">
          <div className="text-xs text-slate-500">Total Aggregate Views</div>
          <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
            {totalViews}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">Approved Resources</div>
          <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
            {state.resources.filter((r) => r.status === 'approved').length}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">Active Subjects</div>
          <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
            {state.subjects.filter((s) => s.active).length}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">Event Registrations</div>
          <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
            {state.events.reduce((s, e) => s + e.registeredCount, 0)}
          </div>
        </div>
      </div>

      {/* Aggregate Access by Subject */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <h2 className="font-display text-sm font-semibold text-slate-900">
          Aggregate Resource Views by Subject
        </h2>
        <div className="space-y-3">
          {subjectMetrics.map(({ subject, resourceCount, views }) => {
            const pct = Math.round((views / maxViews) * 100);
            return (
              <div key={subject.id} className="space-y-1">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="font-medium text-slate-900 truncate">
                    <span className="font-mono text-blue-700 font-semibold">{subject.code}</span> —{' '}
                    {subject.name}
                  </span>
                  <span className="font-mono text-slate-600 tabular-nums shrink-0">
                    {views} views · {resourceCount} files
                  </span>
                </div>
                <div className="h-2 w-full rounded bg-slate-100 overflow-hidden">
                  <div
                    className="h-full bg-blue-700 rounded"
                    style={{ width: `${Math.max(pct, views > 0 ? 4 : 0)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Taxonomy Subject Manager */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Manage 7-Level Taxonomy Subjects
          </h2>
        </div>

        <form onSubmit={handleAddSubject} className="p-5 border-b border-slate-200 bg-slate-50/70 space-y-3">
          {error && (
            <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {error}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Code (e.g., 22CSE42)"
              aria-label="New subject code"
              className="h-9 rounded-md border border-slate-300 bg-white px-3 text-xs font-mono"
            />
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Subject Name"
              aria-label="New subject name"
              className="h-9 rounded-md border border-slate-300 bg-white px-3 text-xs sm:col-span-2"
            />
            <select
              aria-label="New subject branch"
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="h-9 rounded-md border border-slate-300 bg-white px-2.5 text-xs"
            >
              {state.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} — {b.name}
                </option>
              ))}
            </select>
            <select
              aria-label="New subject semester"
              value={semesterId}
              onChange={(e) => setSemesterId(e.target.value)}
              className="h-9 rounded-md border border-slate-300 bg-white px-2.5 text-xs"
            >
              {state.semesters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <select
                aria-label="New subject scheme"
                value={schemeId}
                onChange={(e) => setSchemeId(e.target.value)}
                className="h-9 rounded-md border border-slate-300 bg-white px-2.5 text-xs"
              >
                {state.schemes.map((sc) => (
                  <option key={sc.id} value={sc.id}>
                    {sc.label}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                max={6}
                value={credits}
                onChange={(e) => setCredits(e.target.value)}
                aria-label="New subject credits"
                className="w-20 h-9 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-mono"
              />
              <span className="text-xs text-slate-500">credits</span>
            </div>
            <button
              type="submit"
              aria-label="Add subject to academic taxonomy"
              className="inline-flex items-center gap-1 rounded-md bg-blue-700 hover:bg-blue-800 px-3.5 h-9 text-xs font-medium text-white whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" /> Add Subject
            </button>
          </div>
        </form>

        <div className="divide-y divide-slate-200">
          {state.subjects.map((sub) => (
            <div
              key={sub.id}
              className="px-5 py-3 flex items-center justify-between gap-3 text-xs"
            >
              <div className="min-w-0">
                <span className="font-mono font-semibold text-blue-700">{sub.code}</span> ·{' '}
                <span className="font-medium text-slate-900">{sub.name}</span> ·{' '}
                <span className="font-mono text-slate-500 tabular-nums">{sub.credits} cr</span>
              </div>
              <button
                type="button"
                onClick={() => onToggleSubjectActive(sub.id)}
                aria-label={`${sub.active ? 'Deactivate' : 'Reactivate'} subject ${sub.code}`}
                className={`rounded-md border px-2.5 h-8 font-medium whitespace-nowrap shrink-0 ${
                  sub.active
                    ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    : 'border-emerald-300 bg-emerald-50 text-emerald-800'
                }`}
              >
                {sub.active ? 'Active (Deactivate)' : 'Inactive (Reactivate)'}
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
