import React, { useMemo, useState } from 'react';
import { CheckCircle2, Eye, FlaskConical, Plus } from 'lucide-react';
import type { CampusState, VivaProvenance } from '../types/campus';
import { canModerate } from '../lib/campusLogic';

interface LabVivaViewProps {
  state: CampusState;
  onOpenResource: (resourceId: string) => void;
  onAddVivaItem: (payload: {
    subjectId: string;
    labTitle: string;
    question: string;
    answer: string;
    provenance: VivaProvenance;
  }) => void;
  onVerifyVivaItem: (vivaId: string) => void;
}

function provenanceMeta(provenance: VivaProvenance): { label: string; colorClass: string } {
  switch (provenance) {
    case 'verified_academic':
      return { label: 'Verified Academic', colorClass: 'text-emerald-700 font-semibold' };
    case 'faculty_manual':
      return { label: 'Faculty Manual', colorClass: 'text-blue-700 font-semibold' };
    case 'ai_suggestion':
      return {
        label: 'AI Suggestion — Unverified (Requires Moderator Review)',
        colorClass: 'text-amber-700 font-semibold',
      };
  }
}

export function LabVivaView({
  state,
  onOpenResource,
  onAddVivaItem,
  onVerifyVivaItem,
}: LabVivaViewProps) {
  const [selectedSubjectId, setSelectedSubjectId] = useState('all');
  const [showAddForm, setShowAddForm] = useState(false);
  const [formSubjectId, setFormSubjectId] = useState(
    state.subjects[1]?.id ?? state.subjects[0]?.id ?? ''
  );
  const [labTitle, setLabTitle] = useState('');
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const moderator = canModerate(state.profile.role);
  const subjectById = new Map(state.subjects.map((s) => [s.id, s]));

  const labResources = useMemo(
    () =>
      state.resources.filter(
        (r) =>
          r.status === 'approved' &&
          r.isLabRelevant &&
          (selectedSubjectId === 'all' || r.subjectId === selectedSubjectId)
      ),
    [state.resources, selectedSubjectId]
  );

  const vivaItems = useMemo(
    () =>
      state.labVivaItems.filter((v) =>
        selectedSubjectId === 'all' ? true : v.subjectId === selectedSubjectId
      ),
    [state.labVivaItems, selectedSubjectId]
  );

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!labTitle.trim() || !question.trim() || !answer.trim()) {
      setFormError('Lab title, viva question, and model answer are all required.');
      return;
    }
    onAddVivaItem({
      subjectId: formSubjectId,
      labTitle: labTitle.trim(),
      question: question.trim(),
      answer: answer.trim(),
      provenance: moderator ? 'verified_academic' : 'ai_suggestion',
    });
    setLabTitle('');
    setQuestion('');
    setAnswer('');
    setFormError(null);
    setShowAddForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-mono text-blue-700 font-semibold">
            <FlaskConical className="h-3.5 w-3.5" /> Provenance-Labelled Practical Prep
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 mt-1">
            Lab Viva Bank &amp; Manuals
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Every viva answer displays its explicit verification provenance so students can distinguish faculty-verified facts from unverified drafts.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <select
            aria-label="Filter Lab Viva Bank by subject"
            value={selectedSubjectId}
            onChange={(e) => setSelectedSubjectId(e.target.value)}
            className="h-10 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900"
          >
            <option value="all">All Lab Subjects</option>
            {state.subjects.map((sub) => (
              <option key={sub.id} value={sub.id}>
                {sub.code} — {sub.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            aria-label="Toggle add lab viva question form"
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 hover:bg-blue-800 px-3.5 h-10 text-sm font-medium text-white whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Add Q&amp;A
          </button>
        </div>
      </div>

      {showAddForm && (
        <form
          onSubmit={handleAdd}
          className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
        >
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Contribute a Lab Viva Q&amp;A
          </h2>
          {formError && (
            <div className="rounded-md border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="viva-sub" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Subject
              </label>
              <select
                id="viva-sub"
                value={formSubjectId}
                onChange={(e) => setFormSubjectId(e.target.value)}
                className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-sm"
              >
                {state.subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.code} — {sub.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="viva-lab" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Lab Experiment Title
              </label>
              <input
                id="viva-lab"
                type="text"
                value={labTitle}
                onChange={(e) => setLabTitle(e.target.value)}
                placeholder="e.g., Program 7 — Singly Linked List"
                className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-sm"
              />
            </div>
          </div>
          <div>
            <label htmlFor="viva-q" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Viva Question
            </label>
            <input
              id="viva-q"
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask a specific conceptual or edge-case question"
              className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-sm"
            />
          </div>
          <div>
            <label htmlFor="viva-a" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Concise Technical Answer
            </label>
            <textarea
              id="viva-a"
              rows={3}
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white p-3 text-sm"
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-slate-500">
              Provenance will be tagged as{' '}
              <strong>{moderator ? 'Verified Academic' : 'Unverified Draft'}</strong>.
            </span>
            <button
              type="submit"
              aria-label="Save lab viva question"
              className="rounded-md bg-blue-700 hover:bg-blue-800 px-4 h-10 text-sm font-medium text-white whitespace-nowrap shrink-0"
            >
              Save Viva Q&amp;A
            </button>
          </div>
        </form>
      )}

      {/* Approved Lab Manuals */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Approved Lab Manuals &amp; Programs ({labResources.length})
          </h2>
        </div>
        {labResources.length === 0 ? (
          <div className="p-5 text-sm text-slate-500">
            No approved lab manuals for the selected subject yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {labResources.map((res) => {
              const sub = subjectById.get(res.subjectId);
              return (
                <div
                  key={res.id}
                  className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-xs font-mono text-blue-700 font-semibold">
                      {sub?.code} · {sub?.name}
                    </div>
                    <div className="text-sm font-semibold text-slate-900 mt-0.5">{res.title}</div>
                    <div className="text-xs text-slate-600 mt-0.5">{res.description}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenResource(res.id)}
                    aria-label={`Open lab manual ${res.title}`}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 px-3 h-9 text-xs font-medium text-slate-800 whitespace-nowrap shrink-0 self-start sm:self-center"
                  >
                    <Eye className="h-3.5 w-3.5 text-slate-500" />
                    Open Manual
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Viva Q&A Bank */}
      <section className="space-y-3">
        <h2 className="font-display text-sm font-semibold text-slate-900">
          Lab Viva Q&amp;A Bank ({vivaItems.length})
        </h2>
        <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          {vivaItems.map((item) => {
            const sub = subjectById.get(item.subjectId);
            const meta = provenanceMeta(item.provenance);
            return (
              <div key={item.id} className="p-5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="text-slate-500 flex flex-wrap items-center gap-x-2">
                    <span className="font-mono font-semibold text-blue-700">{sub?.code}</span>
                    <span>·</span>
                    <span>{item.labTitle}</span>
                    <span>·</span>
                    <span className={meta.colorClass}>{meta.label}</span>
                  </div>
                  {moderator && item.provenance === 'ai_suggestion' && (
                    <button
                      type="button"
                      onClick={() => onVerifyVivaItem(item.id)}
                      aria-label={`Mark verified academic for ${item.labTitle}`}
                      className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 px-2.5 h-8 text-xs font-medium text-emerald-800 whitespace-nowrap shrink-0"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Verify Academic
                    </button>
                  )}
                </div>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  {item.question}
                </h3>
                <p className="text-sm text-slate-700 leading-relaxed">{item.answer}</p>
                <div className="text-[11px] text-slate-500">
                  Source: {item.addedByName}
                  {item.verifiedAt ? ` · Verified ${item.verifiedAt}` : ''}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
