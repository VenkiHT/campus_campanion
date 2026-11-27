import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
  History,
  MessageSquare,
  Search,
  X,
} from 'lucide-react';
import type {
  AcademicResource,
  CampusState,
  ResourceFeedbackEntry,
  ResourceFileType,
} from '../types/campus';
import { filterAndSortResources, formatBytes } from '../lib/campusLogic';
import { campusApi } from '../lib/apiClient';
import { UserAvatar } from './UserAvatar';

interface ResourcePreviewModalProps {
  resource: AcademicResource | null;
  state: CampusState;
  userAvatars?: Record<string, string>;
  onClose: () => void;
  onToggleBookmark: (resourceId: string) => void;
  onSubmitFeedback: (
    resourceId: string,
    type: ResourceFeedbackEntry['type'],
    note: string
  ) => void;
}

export function ResourcePreviewModal({
  resource,
  state,
  userAvatars = {},
  onClose,
  onToggleBookmark,
  onSubmitFeedback,
}: ResourcePreviewModalProps) {
  const [feedbackType, setFeedbackType] = useState<ResourceFeedbackEntry['type']>('helpful');
  const [feedbackNote, setFeedbackNote] = useState('');
  const [submittedNotice, setSubmittedNotice] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  if (!resource) return null;

  const subject = state.subjects.find((s) => s.id === resource.subjectId);
  const category = state.categories.find((c) => c.id === resource.categoryId);
  const isBookmarked = state.bookmarkedResourceIds.includes(resource.id);
  const resourceFeedback = state.feedbackEntries.filter(
    (f) => f.resourceId === resource.id
  );

  const handleFeedback = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmitFeedback(resource.id, feedbackType, feedbackNote.trim());
    setFeedbackNote('');
    setSubmittedNotice(true);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Preview ${resource.title}`}
    >
      <div className="fixed inset-0 bg-slate-900/50" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 w-full max-w-3xl max-h-[90vh] bg-white border border-slate-200 rounded-lg shadow-xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="text-xs font-mono text-slate-500">
              {subject?.code} · {category?.name} ·{' '}
              <span className="uppercase">{resource.fileType}</span> ·{' '}
              <span className="tabular-nums">
                {resource.fileSizeBytes > 0 ? formatBytes(resource.fileSizeBytes) : 'Google Drive'}
              </span>
            </div>
            <h2 className="font-display text-lg font-bold text-slate-900 mt-1">
              {resource.title}
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onToggleBookmark(resource.id)}
              aria-label={`${isBookmarked ? 'Remove bookmark for' : 'Bookmark'} ${resource.title}`}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 h-9 text-xs font-medium whitespace-nowrap shrink-0 ${
                isBookmarked
                  ? 'border-blue-600 bg-blue-50 text-blue-700'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" />
              {isBookmarked ? 'Bookmarked' : 'Bookmark'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close resource preview"
              className="flex h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          <p className="text-sm text-slate-700 leading-relaxed">{resource.description}</p>

          {/* Metadata & Integrity Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-md p-4 text-xs">
            <div>
              <span className="text-slate-500">File Name:</span>{' '}
              <span className="font-mono text-slate-900 break-all">{resource.fileName}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-slate-500">Uploaded By:</span>
              <UserAvatar
                src={userAvatars[resource.uploadedById]}
                name={resource.uploadedByName}
                size="xs"
              />
              <span className="text-slate-900 font-medium truncate">{resource.uploadedByName}</span>
            </div>
            <div>
              <span className="text-slate-500">OCR Extraction:</span>{' '}
              <span
                className={
                  resource.ocrStatus === 'unconfigured'
                    ? 'text-amber-700 font-medium'
                    : 'text-emerald-700 font-medium'
                }
              >
                {resource.ocrStatus === 'extracted'
                  ? 'Extracted'
                  : resource.ocrStatus === 'not_needed'
                  ? 'Native Text'
                  : 'Unconfigured (server OCR pending)'}
              </span>
            </div>
            <div>
              <span className="text-slate-500">Aggregate Views:</span>{' '}
              <span className="font-mono tabular-nums text-slate-900">
                {resource.accessCount}
              </span>
            </div>
            <div className="sm:col-span-2">
              <span className="text-slate-500">SHA-256 Digest:</span>{' '}
              <span className="font-mono text-[11px] text-slate-700 break-all tabular-nums">
                {resource.sha256Hash}
              </span>
            </div>
            <div className="sm:col-span-2">
              <span className="text-slate-500">Verification Note:</span>{' '}
              <span className="text-slate-700">{resource.aiVerificationSummary}</span>
            </div>
          </div>

          {/* Live Google Drive Preview & Download Controls */}
          {resource.drivePreviewUrl && (
            <section className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Live Google Drive Document Preview
                </h3>
                <div className="flex items-center gap-2">
                  {resource.driveDownloadUrl && (
                    <button
                      type="button"
                      disabled={downloading}
                      onClick={async () => {
                        setDownloading(true);
                        setDownloadError(null);
                        try {
                          await campusApi.downloadDriveFile(
                            resource.driveDownloadUrl!,
                            resource.fileName
                          );
                        } catch (err) {
                          setDownloadError(
                            err instanceof Error ? err.message : 'Unable to download file.'
                          );
                        } finally {
                          setDownloading(false);
                        }
                      }}
                      aria-label={`Download ${resource.fileName}`}
                      className="inline-flex items-center rounded-md bg-blue-700 hover:bg-blue-800 disabled:opacity-50 px-3 h-8 text-xs font-medium text-white whitespace-nowrap shrink-0"
                    >
                      {downloading ? 'Downloading…' : 'Download File'}
                    </button>
                  )}
                  {resource.driveViewUrl && (
                    <a
                      href={resource.driveViewUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center rounded-md border border-slate-300 bg-white hover:bg-slate-50 px-3 h-8 text-xs font-medium text-slate-800 whitespace-nowrap shrink-0"
                    >
                      Open in Drive
                    </a>
                  )}
                </div>
              </div>
              {downloadError && (
                <div role="alert" className="text-xs text-rose-700 font-medium">
                  {downloadError}
                </div>
              )}
              {resource.driveFolderPath && (
                <div className="text-[11px] font-mono text-slate-500">
                  Source Folder: {resource.driveFolderPath}
                </div>
              )}
              <div className="rounded-md border border-slate-200 overflow-hidden bg-slate-100 h-80 sm:h-96">
                <iframe
                  src={resource.drivePreviewUrl}
                  title={`Google Drive preview of ${resource.title}`}
                  className="w-full h-full border-0"
                  loading="lazy"
                  sandbox="allow-scripts allow-same-origin allow-popups"
                />
              </div>
            </section>
          )}

          {/* Extracted Text Preview */}
          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <FileText className="h-3.5 w-3.5" /> Indexed Content Preview
            </h3>
            <div className="rounded-md border border-slate-200 bg-white p-4 text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">
              {resource.extractedText || 'No extracted text available for this file.'}
            </div>
          </section>

          {/* Version History */}
          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <History className="h-3.5 w-3.5" /> Version History ({resource.versions.length})
            </h3>
            <div className="border border-slate-200 rounded-md divide-y divide-slate-200 bg-white">
              {resource.versions.map((ver) => (
                <div
                  key={ver.version}
                  className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <span className="font-mono font-semibold text-slate-900">
                      v{ver.version}
                    </span>{' '}
                    · <span className="text-slate-700">{ver.summary}</span>
                    <div className="font-mono text-[11px] text-slate-400 mt-0.5 tabular-nums">
                      SHA-256: {ver.sha256Hash.slice(0, 16)}… · {formatBytes(ver.fileSizeBytes)}
                    </div>
                  </div>
                  <span
                    className={`font-medium capitalize shrink-0 ${
                      ver.status === 'approved'
                        ? 'text-emerald-700'
                        : ver.status === 'pending_review'
                        ? 'text-amber-700'
                        : 'text-slate-500'
                    }`}
                  >
                    {ver.status.replace('_', ' ')}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Structured Quality Feedback */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <MessageSquare className="h-3.5 w-3.5" /> Structured Quality Feedback (
              {resourceFeedback.length})
            </h3>

            {resourceFeedback.length > 0 && (
              <div className="border border-slate-200 rounded-md divide-y divide-slate-200 bg-white">
                {resourceFeedback.map((fb) => (
                  <div key={fb.id} className="px-4 py-2.5 text-xs flex items-start justify-between gap-3">
                    <div>
                      <span className="font-semibold text-slate-900 capitalize">
                        {fb.type.replace(/_/g, ' ')}
                      </span>
                      {fb.note && <span className="text-slate-600"> — {fb.note}</span>}
                    </div>
                    <span className="font-mono text-slate-400 shrink-0 tabular-nums">
                      {fb.createdAt.slice(0, 10)}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <form
              onSubmit={handleFeedback}
              className="border border-slate-200 rounded-md p-4 bg-slate-50/70 space-y-3"
            >
              {submittedNotice && (
                <div className="text-xs text-emerald-700 font-medium">
                  Quality feedback recorded for moderators.
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="fb-type"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Signal Type
                  </label>
                  <select
                    id="fb-type"
                    value={feedbackType}
                    onChange={(e) =>
                      setFeedbackType(e.target.value as ResourceFeedbackEntry['type'])
                    }
                    className="w-full h-9 rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
                  >
                    <option value="helpful">Helpful</option>
                    <option value="outdated">Outdated Syllabus</option>
                    <option value="wrong_subject">Wrong Subject Mapping</option>
                    <option value="low_scan_quality">Low Scan Quality</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label
                    htmlFor="fb-note"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Optional Context
                  </label>
                  <input
                    id="fb-note"
                    type="text"
                    value={feedbackNote}
                    onChange={(e) => setFeedbackNote(e.target.value)}
                    placeholder="e.g., Covers Module 3 clearly or page 4 is cropped"
                    className="w-full h-9 rounded-md border border-slate-300 bg-white px-3 text-xs text-slate-900"
                  />
                </div>
              </div>
              <button
                type="submit"
                aria-label="Submit resource quality feedback"
                className="inline-flex items-center justify-center rounded-md bg-blue-700 hover:bg-blue-800 px-3.5 h-9 text-xs font-medium text-white whitespace-nowrap shrink-0"
              >
                Submit Quality Feedback
              </button>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}

interface ResourceHubViewProps {
  state: CampusState;
  userAvatars?: Record<string, string>;
  initialSubjectId?: string;
  initialCategoryId?: string;
  onOpenResource: (resourceId: string) => void;
  onToggleBookmark: (resourceId: string) => void;
}

const PAGE_SIZE = 6;

export function ResourceHubView({
  state,
  userAvatars = {},
  initialSubjectId,
  initialCategoryId,
  onOpenResource,
  onToggleBookmark,
}: ResourceHubViewProps) {
  const [query, setQuery] = useState('');
  const [academicYearId, setAcademicYearId] = useState('all');
  const [branchId, setBranchId] = useState('all');
  const [semesterId, setSemesterId] = useState('all');
  const [subjectId, setSubjectId] = useState(initialSubjectId || 'all');
  const [categoryId, setCategoryId] = useState(initialCategoryId || 'all');
  const [fileType, setFileType] = useState<'all' | ResourceFileType>('all');
  const [bookmarksOnly, setBookmarksOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'newest' | 'most_accessed' | 'title'>('newest');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    return filterAndSortResources(state.resources, {
      query,
      academicYearId,
      branchId,
      semesterId,
      subjectId,
      categoryId,
      fileType,
      bookmarksOnly,
      bookmarkedIds: state.bookmarkedResourceIds,
      sortBy,
    });
  }, [
    state.resources,
    state.bookmarkedResourceIds,
    query,
    academicYearId,
    branchId,
    semesterId,
    subjectId,
    categoryId,
    fileType,
    bookmarksOnly,
    sortBy,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const subjectById = new Map(state.subjects.map((s) => [s.id, s]));
  const categoryById = new Map(state.categories.map((c) => [c.id, c]));
  const rowPad = state.profile.compactDensity ? 'py-2.5 px-4' : 'py-3.5 px-5';

  const resetFilters = () => {
    setQuery('');
    setAcademicYearId('all');
    setBranchId('all');
    setSemesterId('all');
    setSubjectId('all');
    setCategoryId('all');
    setFileType('all');
    setBookmarksOnly(false);
    setSortBy('newest');
    setPage(1);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Academic Resource Hub
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Search approved NHCE notes, PYQs, CIE question banks, and lab manuals across metadata and extracted text.
          </p>
        </div>
        <div className="font-mono text-xs text-slate-500 tabular-nums">
          {filtered.length} approved {filtered.length === 1 ? 'resource' : 'resources'}
        </div>
      </div>

      {/* Multi-facet Filter Bar */}
      <section className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Full-text search (e.g., Banker, AVL, K-Map, Polar Curves)..."
              aria-label="Search approved academic resources"
              className="w-full h-10 pl-9 pr-3 rounded-md border border-slate-300 bg-white text-sm text-slate-900"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setBookmarksOnly((b) => !b);
                setPage(1);
              }}
              aria-pressed={bookmarksOnly}
              aria-label="Filter bookmarked resources only"
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 h-10 text-xs font-medium whitespace-nowrap shrink-0 ${
                bookmarksOnly
                  ? 'border-blue-600 bg-blue-50 text-blue-700'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" />
              Bookmarks ({state.bookmarkedResourceIds.length})
            </button>

            <select
              aria-label="Sort academic resources"
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as 'newest' | 'most_accessed' | 'title')
              }
              className="h-10 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700"
            >
              <option value="newest">Sort: Newest</option>
              <option value="most_accessed">Sort: Most Accessed</option>
              <option value="title">Sort: Title A–Z</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <select
            aria-label="Filter by academic year"
            value={academicYearId}
            onChange={(e) => {
              setAcademicYearId(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-md border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-800"
          >
            <option value="all">All Years</option>
            {state.academicYears.map((y) => (
              <option key={y.id} value={y.id}>
                {y.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by branch"
            value={branchId}
            onChange={(e) => {
              setBranchId(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-md border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-800"
          >
            <option value="all">All Branches</option>
            {state.branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.code} — {b.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by semester"
            value={semesterId}
            onChange={(e) => {
              setSemesterId(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-md border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-800"
          >
            <option value="all">All Semesters</option>
            {state.semesters.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by subject"
            value={subjectId}
            onChange={(e) => {
              setSubjectId(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-md border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-800"
          >
            <option value="all">All Subjects</option>
            {state.subjects.map((sub) => (
              <option key={sub.id} value={sub.id}>
                {sub.code} — {sub.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by category"
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-md border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-800"
          >
            <option value="all">All Categories</option>
            {state.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by file type"
            value={fileType}
            onChange={(e) => {
              setFileType(e.target.value as 'all' | ResourceFileType);
              setPage(1);
            }}
            className="h-9 rounded-md border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-800"
          >
            <option value="all">All File Types</option>
            <option value="pdf">PDF</option>
            <option value="pptx">PPTX Slides</option>
            <option value="docx">DOCX</option>
            <option value="md">Markdown (.md)</option>
            <option value="txt">TXT / Code</option>
            <option value="image">Image</option>
          </select>
        </div>

        {(query ||
          academicYearId !== 'all' ||
          branchId !== 'all' ||
          semesterId !== 'all' ||
          subjectId !== 'all' ||
          categoryId !== 'all' ||
          fileType !== 'all' ||
          bookmarksOnly) && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={resetFilters}
              aria-label="Clear all resource hub filters"
              className="text-xs font-medium text-blue-700 hover:underline"
            >
              Clear all filters
            </button>
          </div>
        )}
      </section>

      {/* Resource List */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {pageItems.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <div className="text-sm font-semibold text-slate-900">
              No approved resources match your filters
            </div>
            <p className="text-xs text-slate-600">
              Adjust your search terms or clear filters to browse all NHCE verified materials.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {pageItems.map((res) => {
              const subject = subjectById.get(res.subjectId);
              const category = categoryById.get(res.categoryId);
              const isBookmarked = state.bookmarkedResourceIds.includes(res.id);

              return (
                <div
                  key={res.id}
                  className={`${rowPad} flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-blue-700">
                        {subject?.code}
                      </span>
                      <span>·</span>
                      <span>{category?.name}</span>
                      <span>·</span>
                      <span className="uppercase font-mono">{res.fileType}</span>
                      <span>·</span>
                      <span className="font-mono tabular-nums">
                        {res.fileSizeBytes > 0 ? formatBytes(res.fileSizeBytes) : 'Google Drive'}
                      </span>
                      {res.isExamRelevant && (
                        <>
                          <span>·</span>
                          <span className="text-amber-700 font-medium">Exam Survival</span>
                        </>
                      )}
                      {res.isLabRelevant && (
                        <>
                          <span>·</span>
                          <span className="text-emerald-700 font-medium">Lab Material</span>
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenResource(res.id)}
                      className="text-left block font-display text-base font-semibold text-slate-900 hover:text-blue-700 transition-colors"
                    >
                      {res.title}
                    </button>

                    <p className="text-xs text-slate-600 line-clamp-2">{res.description}</p>

                    <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5 pt-0.5">
                      <span className="inline-flex items-center gap-1.5">
                        <UserAvatar
                          src={userAvatars[res.uploadedById]}
                          name={res.uploadedByName}
                          size="xs"
                        />
                        <span>By {res.uploadedByName}</span>
                      </span>
                      <span>·</span>
                      <span className="font-mono tabular-nums">{res.accessCount} views</span>
                      <span>·</span>
                      <span className="font-mono tabular-nums">
                        v{res.versions[res.versions.length - 1]?.version ?? 1}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleBookmark(res.id)}
                      aria-label={`${isBookmarked ? 'Remove bookmark for' : 'Bookmark'} ${res.title}`}
                      className={`inline-flex items-center justify-center rounded-md border h-9 w-9 transition-colors shrink-0 ${
                        isBookmarked
                          ? 'border-blue-600 bg-blue-50 text-blue-700'
                          : 'border-slate-200 bg-white text-slate-500 hover:text-slate-900 hover:bg-slate-50'
                      }`}
                    >
                      <Bookmark className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenResource(res.id)}
                      aria-label={`Preview ${res.title}`}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 px-3 h-9 text-xs font-medium text-slate-800 whitespace-nowrap shrink-0"
                    >
                      <Eye className="h-3.5 w-3.5 text-slate-500" />
                      Preview
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between text-xs text-slate-600">
            <span className="font-mono tabular-nums">
              Page {safePage} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label="Previous resource page"
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 h-8 font-medium disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Prev
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Next resource page"
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 h-8 font-medium disabled:opacity-40"
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
