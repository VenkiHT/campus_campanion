import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, FileUp, ShieldCheck } from 'lucide-react';
import type { AcademicResource, CampusState, ResourceFileType } from '../types/campus';
import {
  computeBrowserSha256,
  findDuplicateBySha256,
  formatBytes,
} from '../lib/campusLogic';

interface UploadResourceViewProps {
  state: CampusState;
  onCreateUpload: (payload: {
    subjectId: string;
    categoryId: string;
    title: string;
    description: string;
    fileName: string;
    fileType: ResourceFileType;
    fileSizeBytes: number;
    sha256Hash: string;
    extractedText: string;
    isExamRelevant: boolean;
    isLabRelevant: boolean;
    duplicateOfResourceId?: string;
  }) => void;
  onGoToModeration: () => void;
}

const MAX_BYTES = 25 * 1024 * 1024; // 25 MiB per PRD

function inferFileType(fileName: string): ResourceFileType | null {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.pdf')) return 'pdf';
  if (lower.endsWith('.docx')) return 'docx';
  if (lower.endsWith('.md')) return 'md';
  if (lower.endsWith('.txt')) return 'txt';
  if (lower.endsWith('.png') || lower.endsWith('.jpg') || lower.endsWith('.jpeg')) {
    return 'image';
  }
  return null;
}

export function UploadResourceView({
  state,
  onCreateUpload,
  onGoToModeration,
}: UploadResourceViewProps) {
  const activeSubjects = state.subjects.filter((s) => s.active);
  const activeCategories = state.categories.filter((c) => c.active);
  const branchById = new Map(state.branches.map((b) => [b.id, b]));

  const [branchFilter, setBranchFilter] = useState('all');
  const filteredSubjects =
    branchFilter === 'all'
      ? activeSubjects
      : activeSubjects.filter((s) => s.branchId === branchFilter);

  const [subjectId, setSubjectId] = useState(activeSubjects[1]?.id ?? activeSubjects[0]?.id ?? '');
  const [categoryId, setCategoryId] = useState(activeCategories[0]?.id ?? '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [extractedText, setExtractedText] = useState('');
  const [isExamRelevant, setIsExamRelevant] = useState(true);
  const [isLabRelevant, setIsLabRelevant] = useState(false);

  const [fileName, setFileName] = useState('');
  const [fileType, setFileType] = useState<ResourceFileType>('md');
  const [fileSizeBytes, setFileSizeBytes] = useState(0);
  const [sha256Hash, setSha256Hash] = useState('');
  const [duplicateMatch, setDuplicateMatch] = useState<AcademicResource | null>(null);
  const [hashing, setHashing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedTitle, setSubmittedTitle] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    setSubmittedTitle(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const inferred = inferFileType(file.name);
    if (!inferred) {
      setError('Unsupported file format. Allowed formats: .pdf, .docx, .md, .txt, .png, .jpg.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setError(`File exceeds the 25 MiB private bucket limit (${formatBytes(file.size)}).`);
      return;
    }

    setHashing(true);
    try {
      const buffer = await file.arrayBuffer();
      const digest = await computeBrowserSha256(buffer);
      setFileName(file.name);
      setFileType(inferred);
      setFileSizeBytes(file.size);
      setSha256Hash(digest);
      setDuplicateMatch(findDuplicateBySha256(state.resources, digest));

      if (inferred === 'md' || inferred === 'txt') {
        const text = await file.text();
        setExtractedText(text.slice(0, 1200));
      } else if (!extractedText) {
        setExtractedText(
          `Uploaded ${file.name} (${formatBytes(file.size)}). Server OCR extraction runs after moderator approval.`
        );
      }
      if (!title.trim()) {
        setTitle(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
      }
    } finally {
      setHashing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError('Please enter a descriptive resource title before submitting.');
      return;
    }
    if (!subjectId || !categoryId) {
      setError('Select both a valid NHCE subject and a resource category.');
      return;
    }
    if (!description.trim()) {
      setError('Add a short description covering which modules or topics this file addresses.');
      return;
    }

    let finalName = fileName;
    let finalSize = fileSizeBytes;
    let finalType = fileType;
    let finalHash = sha256Hash;
    let finalText = extractedText.trim();

    if (!finalHash) {
      if (!finalText) {
        setError(
          'Attach a file (.pdf, .docx, .md, .txt, .png, .jpg) or paste study notes text to compute a SHA-256 fingerprint.'
        );
        return;
      }
      finalName = `${title.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_')}.md`;
      finalType = 'md';
      finalSize = new TextEncoder().encode(finalText).byteLength;
      finalHash = await computeBrowserSha256(finalText);
    }

    const dup = findDuplicateBySha256(state.resources, finalHash);

    onCreateUpload({
      subjectId,
      categoryId,
      title: title.trim(),
      description: description.trim(),
      fileName: finalName,
      fileType: finalType,
      fileSizeBytes: finalSize,
      sha256Hash: finalHash,
      extractedText: finalText || description.trim(),
      isExamRelevant,
      isLabRelevant,
      duplicateOfResourceId: dup?.id,
    });

    setSubmittedTitle(title.trim());
    setTitle('');
    setDescription('');
    setExtractedText('');
    setFileName('');
    setFileSizeBytes(0);
    setSha256Hash('');
    setDuplicateMatch(null);
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          Upload Academic Resource
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Files are SHA-256 fingerprinted for duplicate detection and routed strictly to the Moderation Queue (`pending_review`). Approved uploads award <span className="font-mono font-semibold text-emerald-700">+15 pts</span>.
        </p>
      </div>

      {submittedTitle && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-sm text-emerald-900">
            <CheckCircle2 className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">Submitted for moderator review</div>
              <p className="text-xs text-emerald-800 mt-0.5">
                &ldquo;{submittedTitle}&rdquo; is now queued with status{' '}
                <span className="font-mono">pending_review</span>. Points are awarded once a moderator approves it.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onGoToModeration}
            className="text-xs font-semibold text-emerald-900 underline whitespace-nowrap shrink-0 self-start sm:self-center"
          >
            View Moderation Queue
          </button>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        noValidate
        className="bg-white border border-slate-200 rounded-lg p-5 space-y-5"
      >
        {error && (
          <div
            role="alert"
            className="rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
          >
            {error}
          </div>
        )}

        {/* File input */}
        <div className="space-y-2">
          <label htmlFor="upload-file" className="block text-xs font-semibold text-slate-700">
            Attach File (Max 25 MiB · PDF, DOCX, MD, TXT, PNG, JPG)
          </label>
          <div className="rounded-md border border-dashed border-slate-300 bg-slate-50/70 p-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <FileUp className="h-5 w-5 text-blue-700 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 truncate">
                    {fileName || 'Choose a study file from your computer'}
                  </div>
                  <div className="text-xs text-slate-500">
                    {fileSizeBytes > 0
                      ? `${formatBytes(fileSizeBytes)} · ${fileType.toUpperCase()}`
                      : 'Or paste Markdown notes below to generate a verified .md submission'}
                  </div>
                </div>
              </div>
              <input
                id="upload-file"
                type="file"
                accept=".pdf,.docx,.md,.txt,.png,.jpg,.jpeg"
                onChange={handleFileChange}
                className="text-xs text-slate-600 file:mr-3 file:rounded-md file:border file:border-slate-300 file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-slate-800 hover:file:bg-slate-50"
              />
            </div>

            {hashing && (
              <div className="mt-3 text-xs font-mono text-blue-700">
                Computing browser SHA-256 digest…
              </div>
            )}

            {sha256Hash && (
              <div className="mt-3 pt-3 border-t border-slate-200 text-[11px] font-mono text-slate-600 break-all tabular-nums flex items-start gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
                <span>SHA-256: {sha256Hash}</span>
              </div>
            )}

            {duplicateMatch && (
              <div className="mt-3 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <strong>Duplicate SHA-256 detected:</strong> matches existing resource &ldquo;
                  {duplicateMatch.title}&rdquo;. Moderators will see this duplicate flag during review.
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Taxonomy */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="up-branch" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Branch Filter
            </label>
            <select
              id="up-branch"
              value={branchFilter}
              onChange={(e) => {
                const nextBranch = e.target.value;
                setBranchFilter(nextBranch);
                const matching =
                  nextBranch === 'all'
                    ? activeSubjects
                    : activeSubjects.filter((s) => s.branchId === nextBranch);
                if (matching.length > 0 && !matching.some((s) => s.id === subjectId)) {
                  setSubjectId(matching[0].id);
                }
              }}
              className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900"
            >
              <option value="all">All Branches</option>
              {state.branches
                .filter((b) => b.active)
                .map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.name}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label htmlFor="up-subject" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Subject (Locked Taxonomy)
            </label>
            <select
              id="up-subject"
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900"
            >
              {filteredSubjects.length === 0 ? (
                <option value="">No active subjects in selected branch</option>
              ) : (
                filteredSubjects.map((sub) => {
                  const br = branchById.get(sub.branchId);
                  return (
                    <option key={sub.id} value={sub.id}>
                      [{br?.code ?? 'NHCE'}] {sub.code} — {sub.name}
                    </option>
                  );
                })
              )}
            </select>
          </div>

          <div>
            <label htmlFor="up-category" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Resource Category
            </label>
            <select
              id="up-category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900"
            >
              {activeCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Title & Description */}
        <div>
          <label htmlFor="up-title" className="block text-xs font-semibold text-slate-700 mb-1.5">
            Resource Title
          </label>
          <input
            id="up-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., 22CSE32 Operating Systems Module 4 — Virtual Memory Summary"
            className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900"
          />
        </div>

        <div>
          <label htmlFor="up-desc" className="block text-xs font-semibold text-slate-700 mb-1.5">
            Coverage Summary
          </label>
          <textarea
            id="up-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Mention modules covered, solved numericals, or CIE/SEE exam alignment..."
            className="w-full rounded-md border border-slate-300 bg-white p-3 text-sm text-slate-900"
          />
        </div>

        <div>
          <label htmlFor="up-notes" className="block text-xs font-semibold text-slate-700 mb-1.5">
            Markdown Notes / Indexed Text Preview
          </label>
          <textarea
            id="up-notes"
            rows={4}
            value={extractedText}
            onChange={(e) => setExtractedText(e.target.value)}
            placeholder="Auto-populated for .md/.txt files, or paste concise study notes here for instant full-text indexing..."
            className="w-full rounded-md border border-slate-300 bg-white p-3 text-xs font-mono text-slate-800"
          />
        </div>

        {/* Flags */}
        <div className="flex flex-wrap gap-6 pt-1">
          <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={isExamRelevant}
              onChange={(e) => setIsExamRelevant(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-700"
            />
            Tag for Exam Survival Mode
          </label>
          <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={isLabRelevant}
              onChange={(e) => setIsLabRelevant(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-700"
            />
            Tag as Lab Manual / Program
          </label>
        </div>

        <div className="pt-2 flex items-center justify-between gap-4 border-t border-slate-200">
          <span className="text-xs text-slate-500">
            Bucket: <span className="font-mono">campus-resources</span> (private, signed URLs)
          </span>
          <button
            type="submit"
            disabled={hashing}
            aria-label="Submit resource to moderation queue"
            className="inline-flex items-center justify-center rounded-md bg-blue-700 hover:bg-blue-800 disabled:opacity-50 px-5 h-10 text-sm font-medium text-white whitespace-nowrap shrink-0"
          >
            Submit for Moderation
          </button>
        </div>
      </form>
    </div>
  );
}
