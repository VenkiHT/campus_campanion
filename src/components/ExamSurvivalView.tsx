import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  Eye,
  Flame,
  Plus,
  Search,
  Sparkles,
} from 'lucide-react';
import type { CampusState, ExamSurvivalQuestion } from '../types/campus';
import { canModerate, formatBytes } from '../lib/campusLogic';
import { UserAvatar } from './UserAvatar';

interface ExamSurvivalViewProps {
  state: CampusState;
  questions: ExamSurvivalQuestion[];
  userAvatars?: Record<string, string>;
  onOpenResource: (resourceId: string) => void;
  onToggleBookmark: (resourceId: string) => void;
  onCreateQuestion: (payload: {
    subjectId: string;
    branchId: string;
    semesterId: string;
    moduleNumber: number;
    questionType: 'important' | 'pyq' | 'revision';
    question: string;
    guidance: string;
    sourceLabel: string;
    examYear?: string;
  }) => Promise<void>;
  onVerifyQuestion: (questionId: string) => Promise<void>;
}

function provenanceStyle(provenance: ExamSurvivalQuestion['provenance']): {
  label: string;
  className: string;
} {
  switch (provenance) {
    case 'verified_academic':
      return { label: 'Verified Academic', className: 'text-emerald-700 font-semibold' };
    case 'faculty_curated':
      return { label: 'Faculty Curated', className: 'text-blue-700 font-semibold' };
    case 'ai_suggestion':
      return {
        label: 'AI Study Suggestion — Unverified (Not a predicted or guaranteed exam question)',
        className: 'text-amber-700 font-semibold',
      };
  }
}

export function ExamSurvivalView({
  state,
  questions,
  userAvatars = {},
  onOpenResource,
  onToggleBookmark,
  onCreateQuestion,
  onVerifyQuestion,
}: ExamSurvivalViewProps) {
  const [search, setSearch] = useState('');
  const [branchId, setBranchId] = useState('all');
  const [semesterId, setSemesterId] = useState('all');
  const [subjectId, setSubjectId] = useState('all');
  const [moduleFilter, setModuleFilter] = useState<'all' | '1' | '2' | '3' | '4' | '5'>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'important' | 'pyq' | 'revision'>('all');

  // Add question form state
  const [showForm, setShowForm] = useState(false);
  const [formSubjectId, setFormSubjectId] = useState(state.subjects[1]?.id ?? state.subjects[0]?.id ?? '');
  const [formModule, setFormModule] = useState('1');
  const [formType, setFormType] = useState<'important' | 'pyq' | 'revision'>('important');
  const [formQuestion, setFormQuestion] = useState('');
  const [formGuidance, setFormGuidance] = useState('');
  const [formSource, setFormSource] = useState('');
  const [formYear, setFormYear] = useState('2025');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isModerator = canModerate(state.profile.role);
  const subjectById = new Map(state.subjects.map((s) => [s.id, s]));
  const branchById = new Map(state.branches.map((b) => [b.id, b]));
  const categoryById = new Map(state.categories.map((c) => [c.id, c]));

  const filteredQuestions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return questions
      .filter((item) => (branchId === 'all' ? true : item.branchId === branchId))
      .filter((item) => (semesterId === 'all' ? true : item.semesterId === semesterId))
      .filter((item) => (subjectId === 'all' ? true : item.subjectId === subjectId))
      .filter((item) =>
        moduleFilter === 'all' ? true : item.moduleNumber === Number(moduleFilter)
      )
      .filter((item) => (typeFilter === 'all' ? true : item.questionType === typeFilter))
      .filter((item) => {
        if (!q) return true;
        const sub = subjectById.get(item.subjectId);
        return `${item.question} ${item.guidance} ${item.sourceLabel} ${sub?.code ?? ''} ${sub?.name ?? ''}`
          .toLowerCase()
          .includes(q);
      });
  }, [questions, branchId, semesterId, subjectId, moduleFilter, typeFilter, search, subjectById]);

  const filteredExamResources = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.resources
      .filter((r) => r.status === 'approved' && r.isExamRelevant)
      .filter((r) => (branchId === 'all' ? true : r.branchId === branchId))
      .filter((r) => (semesterId === 'all' ? true : r.semesterId === semesterId))
      .filter((r) => (subjectId === 'all' ? true : r.subjectId === subjectId))
      .filter((r) =>
        moduleFilter === 'all'
          ? true
          : r.moduleNumber === undefined || r.moduleNumber === Number(moduleFilter)
      )
      .filter((r) => {
        if (typeFilter === 'pyq') return r.categoryId === 'cat-pyq';
        if (typeFilter === 'important') return r.categoryId === 'cat-qb';
        if (typeFilter === 'revision') return r.categoryId === 'cat-notes' || r.categoryId === 'cat-slides';
        return true;
      })
      .filter((r) => {
        if (!q) return true;
        const sub = subjectById.get(r.subjectId);
        return `${r.title} ${r.description} ${r.extractedText} ${sub?.code ?? ''} ${sub?.name ?? ''}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => b.accessCount - a.accessCount);
  }, [state.resources, branchId, semesterId, subjectId, moduleFilter, typeFilter, search, subjectById]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!formQuestion.trim() || !formGuidance.trim()) {
      setFormError('Question text and solution/revision guidance are required.');
      return;
    }
    const sub = subjectById.get(formSubjectId);
    setSubmitting(true);
    try {
      await onCreateQuestion({
        subjectId: formSubjectId,
        branchId: sub?.branchId ?? state.profile.branchId,
        semesterId: sub?.semesterId ?? state.profile.semesterId,
        moduleNumber: Number(formModule),
        questionType: formType,
        question: formQuestion.trim(),
        guidance: formGuidance.trim(),
        sourceLabel:
          formSource.trim() ||
          (isModerator ? 'NHCE Verified Academic Bank' : 'Student Study Draft (Unverified)'),
        examYear: formType === 'pyq' ? formYear.trim() : undefined,
      });
      setFormQuestion('');
      setFormGuidance('');
      setFormSource('');
      setShowForm(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save question.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-mono text-amber-700 font-semibold">
            <Flame className="h-3.5 w-3.5" /> Centralised CIE &amp; SEE Preparation Hub
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 mt-1">
            Exam Survival Mode
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Organised by Semester, Branch, Subject, and Module (1–5) combining verified PYQs, important questions, and synced NHCE Drive revision packs.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((s) => !s)}
          aria-label="Toggle add Exam Survival question form"
          className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 hover:bg-blue-800 px-4 h-10 text-sm font-medium text-white whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          {showForm ? 'Close Form' : 'Add Exam Question'}
        </button>
      </div>

      {/* Add Question Form */}
      {showForm && (
        <form
          onSubmit={handleCreate}
          className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Submit Exam Survival Question
            </h2>
            <span className="text-xs text-slate-500">
              Provenance:{' '}
              <strong className={isModerator ? 'text-emerald-700' : 'text-amber-700'}>
                {isModerator ? 'Verified Academic' : 'Unverified Study Suggestion'}
              </strong>
            </span>
          </div>

          {formError && (
            <div className="rounded-md border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="es-sub" className="block text-xs font-semibold text-slate-700 mb-1">
                Subject
              </label>
              <select
                id="es-sub"
                value={formSubjectId}
                onChange={(e) => setFormSubjectId(e.target.value)}
                className="w-full h-10 rounded-md border border-slate-300 bg-white px-2.5 text-xs"
              >
                {state.subjects
                  .filter((s) => s.active)
                  .map((sub) => {
                    const br = branchById.get(sub.branchId);
                    return (
                      <option key={sub.id} value={sub.id}>
                        [{br?.code ?? 'NHCE'}] {sub.code} — {sub.name}
                      </option>
                    );
                  })}
              </select>
            </div>

            <div>
              <label htmlFor="es-mod" className="block text-xs font-semibold text-slate-700 mb-1">
                Module
              </label>
              <select
                id="es-mod"
                value={formModule}
                onChange={(e) => setFormModule(e.target.value)}
                className="w-full h-10 rounded-md border border-slate-300 bg-white px-2.5 text-xs"
              >
                {[1, 2, 3, 4, 5].map((m) => (
                  <option key={m} value={String(m)}>
                    Module {m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="es-type" className="block text-xs font-semibold text-slate-700 mb-1">
                Category
              </label>
              <select
                id="es-type"
                value={formType}
                onChange={(e) =>
                  setFormType(e.target.value as 'important' | 'pyq' | 'revision')
                }
                className="w-full h-10 rounded-md border border-slate-300 bg-white px-2.5 text-xs"
              >
                <option value="important">Important Question</option>
                <option value="pyq">Previous-Year Question (PYQ)</option>
                <option value="revision">Revision Concept</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="es-q" className="block text-xs font-semibold text-slate-700 mb-1">
              Question Statement
            </label>
            <textarea
              id="es-q"
              rows={2}
              value={formQuestion}
              onChange={(e) => setFormQuestion(e.target.value)}
              placeholder="Enter exact PYQ or syllabus question..."
              className="w-full rounded-md border border-slate-300 p-3 text-sm"
            />
          </div>

          <div>
            <label htmlFor="es-g" className="block text-xs font-semibold text-slate-700 mb-1">
              Key Marking Scheme / Revision Approach
            </label>
            <textarea
              id="es-g"
              rows={2}
              value={formGuidance}
              onChange={(e) => setFormGuidance(e.target.value)}
              placeholder="Outline key equations, steps, or diagrams expected by evaluators..."
              className="w-full rounded-md border border-slate-300 p-3 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="es-src" className="block text-xs font-semibold text-slate-700 mb-1">
                Source Attribution
              </label>
              <input
                id="es-src"
                type="text"
                value={formSource}
                onChange={(e) => setFormSource(e.target.value)}
                placeholder="e.g., NHCE 2024 SEE Paper or Module 2 Question Bank"
                className="w-full h-9 rounded-md border border-slate-300 px-3 text-xs"
              />
            </div>
            {formType === 'pyq' && (
              <div>
                <label htmlFor="es-yr" className="block text-xs font-semibold text-slate-700 mb-1">
                  Exam Year
                </label>
                <input
                  id="es-yr"
                  type="text"
                  value={formYear}
                  onChange={(e) => setFormYear(e.target.value)}
                  className="w-full h-9 rounded-md border border-slate-300 px-3 text-xs font-mono"
                />
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            aria-label="Save Exam Survival question"
            className="rounded-md bg-blue-700 hover:bg-blue-800 disabled:opacity-50 px-4 h-10 text-sm font-medium text-white"
          >
            {submitting ? 'Saving…' : 'Save Question'}
          </button>
        </form>
      )}

      {/* Multi-Facet Filter Bar */}
      <section className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
        <div className="relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search PYQs, Newton-Raphson, K-Maps, Simplex, Banker algorithm..."
            aria-label="Search Exam Survival questions and revision packs"
            className="w-full h-10 pl-9 pr-3 rounded-md border border-slate-300 bg-white text-sm"
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          <select
            aria-label="Filter Exam Survival by semester"
            value={semesterId}
            onChange={(e) => setSemesterId(e.target.value)}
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
            aria-label="Filter Exam Survival by branch"
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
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
            aria-label="Filter Exam Survival by subject"
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
            className="h-9 rounded-md border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-800"
          >
            <option value="all">All Subjects</option>
            {state.subjects
              .filter((s) => s.active)
              .map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.code} — {sub.name}
                </option>
              ))}
          </select>

          <select
            aria-label="Filter Exam Survival by module"
            value={moduleFilter}
            onChange={(e) =>
              setModuleFilter(e.target.value as 'all' | '1' | '2' | '3' | '4' | '5')
            }
            className="h-9 rounded-md border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-800"
          >
            <option value="all">All Modules (1–5)</option>
            <option value="1">Module 1</option>
            <option value="2">Module 2</option>
            <option value="3">Module 3</option>
            <option value="4">Module 4</option>
            <option value="5">Module 5</option>
          </select>

          <select
            aria-label="Filter Exam Survival by type"
            value={typeFilter}
            onChange={(e) =>
              setTypeFilter(e.target.value as 'all' | 'important' | 'pyq' | 'revision')
            }
            className="h-9 rounded-md border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-800"
          >
            <option value="all">All Types</option>
            <option value="pyq">Previous-Year Questions</option>
            <option value="important">Important Questions</option>
            <option value="revision">Revision Material</option>
          </select>
        </div>
      </section>

      {/* Database-Backed Question Bank */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Module-Wise Question Bank ({filteredQuestions.length})
          </h2>
          <span className="text-xs text-slate-500">
            Verified academic items are strictly separated from unverified study suggestions
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          {filteredQuestions.length === 0 ? (
            <div className="p-6 text-sm text-slate-500">
              No exam questions match these filters. Try broadening the module or semester selection.
            </div>
          ) : (
            filteredQuestions.map((item) => {
              const sub = subjectById.get(item.subjectId);
              const prov = provenanceStyle(item.provenance);
              return (
                <div key={item.id} className="p-5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-slate-500">
                      <span className="font-mono font-semibold text-blue-700">{sub?.code}</span>
                      <span>·</span>
                      <span className="font-mono font-semibold text-slate-700">
                        Module {item.moduleNumber}
                      </span>
                      <span>·</span>
                      <span className="uppercase font-mono text-slate-700">
                        {item.questionType === 'pyq'
                          ? `PYQ${item.examYear ? ` (${item.examYear})` : ''}`
                          : item.questionType === 'important'
                          ? 'Important Q'
                          : 'Revision'}
                      </span>
                      <span>·</span>
                      <span className={prov.className}>
                        {item.provenance === 'ai_suggestion' && (
                          <Sparkles className="h-3 w-3 inline mr-1" />
                        )}
                        {prov.label}
                      </span>
                    </div>

                    {isModerator && item.provenance === 'ai_suggestion' && (
                      <button
                        type="button"
                        onClick={() => onVerifyQuestion(item.id)}
                        aria-label={`Verify exam question ${item.id}`}
                        className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 px-2.5 h-8 text-xs font-medium text-emerald-800 whitespace-nowrap shrink-0"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Mark Verified
                      </button>
                    )}
                  </div>

                  <h3 className="font-display text-base font-semibold text-slate-900">
                    {item.question}
                  </h3>
                  <p className="text-sm text-slate-700 leading-relaxed">{item.guidance}</p>
                  <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5">
                    <UserAvatar
                      src={userAvatars[item.createdById]}
                      name={item.createdByName}
                      size="xs"
                    />
                    <span>
                      Source: {item.sourceLabel} · Added by {item.createdByName}
                      {item.verifiedByName ? ` · Verified by ${item.verifiedByName}` : ''}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Synced Revision Material & Question Papers */}
      <section className="space-y-3">
        <h2 className="font-display text-sm font-semibold text-slate-900">
          PYQ Papers &amp; Revision Files ({filteredExamResources.length})
        </h2>

        <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          {filteredExamResources.length === 0 ? (
            <div className="p-6 text-sm text-slate-500">
              No exam revision files match these filters.
            </div>
          ) : (
            filteredExamResources.map((res) => {
              const sub = subjectById.get(res.subjectId);
              const cat = categoryById.get(res.categoryId);
              const isBookmarked = state.bookmarkedResourceIds.includes(res.id);
              return (
                <div
                  key={res.id}
                  className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2">
                      <span className="font-mono font-semibold text-blue-700">{sub?.code}</span>
                      <span>·</span>
                      <span>{cat?.name}</span>
                      {res.moduleNumber && (
                        <>
                          <span>·</span>
                          <span className="font-mono text-slate-700">
                            Module {res.moduleNumber}
                          </span>
                        </>
                      )}
                      <span>·</span>
                      <span className="uppercase font-mono">{res.fileType}</span>
                      {res.fileSizeBytes > 0 && (
                        <>
                          <span>·</span>
                          <span className="font-mono tabular-nums">
                            {formatBytes(res.fileSizeBytes)}
                          </span>
                        </>
                      )}
                      <span>·</span>
                      <span className="text-emerald-700 font-medium">
                        {res.sourceType === 'drive_import' ? 'NHCE Drive Verified' : 'Approved Academic'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenResource(res.id)}
                      className="text-left font-display text-base font-semibold text-slate-900 hover:text-blue-700"
                    >
                      {res.title}
                    </button>
                    <p className="text-xs text-slate-600">{res.description}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleBookmark(res.id)}
                      aria-label={`${isBookmarked ? 'Remove bookmark for' : 'Bookmark'} ${res.title}`}
                      className={`inline-flex items-center justify-center rounded-md border h-9 w-9 ${
                        isBookmarked
                          ? 'border-blue-600 bg-blue-50 text-blue-700'
                          : 'border-slate-200 bg-white text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      <Bookmark className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenResource(res.id)}
                      aria-label={`Open exam pack ${res.title}`}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 px-3 h-9 text-xs font-medium text-slate-800 whitespace-nowrap shrink-0"
                    >
                      <Eye className="h-3.5 w-3.5 text-slate-500" />
                      Preview Pack
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
