import React, { useMemo, useState } from 'react';
import { ArrowRight, BookOpen, ChevronRight, Lock } from 'lucide-react';
import type { CampusState } from '../types/campus';

interface AcademicsViewProps {
  state: CampusState;
  onBrowseSubjectInHub: (subjectId: string, categoryId?: string) => void;
}

export function AcademicsView({ state, onBrowseSubjectInHub }: AcademicsViewProps) {
  const [selectedYearId, setSelectedYearId] = useState<string>(state.profile.academicYearId);
  const [selectedBranchId, setSelectedBranchId] = useState<string>(state.profile.branchId);
  const [selectedSchemeId, setSelectedSchemeId] = useState<string>(state.profile.schemeId);
  const [selectedSemesterId, setSelectedSemesterId] = useState<string>(state.profile.semesterId);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);

  const activeYears = state.academicYears.filter((y) => y.active);
  const activeBranches = state.branches.filter((b) => b.active);
  const activeSchemes = state.schemes.filter((s) => s.active);

  const semestersForYear = useMemo(
    () => state.semesters.filter((s) => s.active && s.academicYearId === selectedYearId),
    [state.semesters, selectedYearId]
  );

  const effectiveSemesterId = semestersForYear.some((s) => s.id === selectedSemesterId)
    ? selectedSemesterId
    : semestersForYear[0]?.id ?? '';

  const matchingSubjects = useMemo(() => {
    return state.subjects.filter(
      (sub) =>
        sub.active &&
        sub.academicYearId === selectedYearId &&
        sub.branchId === selectedBranchId &&
        sub.schemeId === selectedSchemeId &&
        sub.semesterId === effectiveSemesterId
    );
  }, [
    state.subjects,
    selectedYearId,
    selectedBranchId,
    selectedSchemeId,
    effectiveSemesterId,
  ]);

  const approvedBySubject = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of state.resources) {
      if (r.status === 'approved') {
        map.set(r.subjectId, (map.get(r.subjectId) ?? 0) + 1);
      }
    }
    return map;
  }, [state.resources]);

  const selectedSubject =
    matchingSubjects.find((s) => s.id === selectedSubjectId) ?? matchingSubjects[0] ?? null;

  const yearLabel = activeYears.find((y) => y.id === selectedYearId)?.label ?? '';
  const branchLabel = activeBranches.find((b) => b.id === selectedBranchId)?.code ?? '';
  const schemeLabel = activeSchemes.find((s) => s.id === selectedSchemeId)?.label ?? '';
  const semLabel = semestersForYear.find((s) => s.id === effectiveSemesterId)?.label ?? '';

  return (
    <div className="space-y-6">
      <div>
        <div className="inline-flex items-center gap-1.5 text-xs font-mono text-slate-500">
          <Lock className="h-3.5 w-3.5 text-slate-400" />
          7-Level Locked Academic Taxonomy
        </div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 mt-1">
          {state.college.name} Academic Structure
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Every resource is normalized across College → Year → Branch → Scheme → Semester → Subject → Category.
        </p>
      </div>

      {/* Hierarchy Path Summary */}
      <div className="bg-white border border-slate-200 rounded-lg px-4 py-3 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
        <span className="font-semibold text-slate-900">{state.college.code}</span>
        <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
        <span>{yearLabel}</span>
        <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
        <span>{branchLabel}</span>
        <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
        <span>{schemeLabel}</span>
        <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
        <span>{semLabel}</span>
        {selectedSubject && (
          <>
            <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
            <span className="font-mono font-semibold text-blue-700">{selectedSubject.code}</span>
          </>
        )}
      </div>

      {/* Levels 2–5 Selectors */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div>
          <label htmlFor="tax-year" className="block text-xs font-semibold text-slate-700 mb-1.5">
            2. Academic Year
          </label>
          <select
            id="tax-year"
            value={selectedYearId}
            onChange={(e) => {
              setSelectedYearId(e.target.value);
              setSelectedSubjectId(null);
            }}
            className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900"
          >
            {activeYears.map((y) => (
              <option key={y.id} value={y.id}>
                {y.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="tax-branch" className="block text-xs font-semibold text-slate-700 mb-1.5">
            3. Engineering Branch
          </label>
          <select
            id="tax-branch"
            value={selectedBranchId}
            onChange={(e) => {
              setSelectedBranchId(e.target.value);
              setSelectedSubjectId(null);
            }}
            className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900"
          >
            {activeBranches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.code} — {b.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="tax-scheme" className="block text-xs font-semibold text-slate-700 mb-1.5">
            4. Curriculum Scheme
          </label>
          <select
            id="tax-scheme"
            value={selectedSchemeId}
            onChange={(e) => {
              setSelectedSchemeId(e.target.value);
              setSelectedSubjectId(null);
            }}
            className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900"
          >
            {activeSchemes.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="tax-sem" className="block text-xs font-semibold text-slate-700 mb-1.5">
            5. Semester
          </label>
          <select
            id="tax-sem"
            value={effectiveSemesterId}
            onChange={(e) => {
              setSelectedSemesterId(e.target.value);
              setSelectedSubjectId(null);
            }}
            className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900"
          >
            {semestersForYear.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Levels 6 & 7: Subjects + Resource Categories */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              6. Subjects ({matchingSubjects.length})
            </h2>
            <span className="text-xs text-slate-500">Select a subject to inspect categories</span>
          </div>

          {matchingSubjects.length === 0 ? (
            <div className="p-6 text-sm text-slate-600">
              No active subjects seeded under {yearLabel} · {branchLabel} · {semLabel}. Switch to
              2nd Year · CSE · Semester 3 or 1st Year · CSE · Semester 1, or add a subject in
              Analytics &amp; Taxonomy (College Admin).
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {matchingSubjects.map((sub) => {
                const count = approvedBySubject.get(sub.id) ?? 0;
                const isSelected = selectedSubject?.id === sub.id;
                return (
                  <div
                    key={sub.id}
                    className={`p-4 flex items-center justify-between gap-4 transition-colors ${
                      isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedSubjectId(sub.id)}
                      className="text-left flex-1 min-w-0"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-blue-700">
                          {sub.code}
                        </span>
                        <span className="text-xs text-slate-400">·</span>
                        <span className="text-xs font-mono text-slate-500 tabular-nums">
                          {sub.credits} credits
                        </span>
                      </div>
                      <div className="text-sm font-semibold text-slate-900 mt-0.5 truncate">
                        {sub.name}
                      </div>
                    </button>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono text-xs text-slate-600 tabular-nums">
                        {count} {count === 1 ? 'file' : 'files'}
                      </span>
                      <button
                        type="button"
                        onClick={() => onBrowseSubjectInHub(sub.id)}
                        aria-label={`Open ${sub.code} in Resource Hub`}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 px-3 h-9 text-xs font-medium text-slate-700 whitespace-nowrap shrink-0"
                      >
                        Open Hub <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              7. Resource Categories
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {selectedSubject
                ? `Approved materials for ${selectedSubject.code} — ${selectedSubject.name}`
                : 'Select a subject to filter by category'}
            </p>
          </div>

          <div className="divide-y divide-slate-200">
            {state.categories
              .filter((c) => c.active)
              .map((cat) => {
                const count = selectedSubject
                  ? state.resources.filter(
                      (r) =>
                        r.status === 'approved' &&
                        r.subjectId === selectedSubject.id &&
                        r.categoryId === cat.id
                    ).length
                  : 0;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    disabled={!selectedSubject}
                    onClick={() =>
                      selectedSubject && onBrowseSubjectInHub(selectedSubject.id, cat.id)
                    }
                    className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 disabled:opacity-50 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <BookOpen className="h-4 w-4 text-slate-400 shrink-0" />
                      <span className="text-sm font-medium text-slate-900 truncate">
                        {cat.name}
                      </span>
                    </div>
                    <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
                      {count} approved
                    </span>
                  </button>
                );
              })}
          </div>
        </section>
      </div>
    </div>
  );
}
