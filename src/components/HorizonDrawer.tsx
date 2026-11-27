import React, { useMemo, useState } from 'react';
import { X, Search, BookOpen, FlaskConical, Calendar, Compass, ArrowRight } from 'lucide-react';
import type { CampusState, NavRoute } from '../types/campus';
import { runHorizonGroundedQuery } from '../lib/campusLogic';

interface HorizonDrawerProps {
  open: boolean;
  onClose: () => void;
  state: CampusState;
  onSelectResource: (resourceId: string) => void;
  onNavigate: (route: NavRoute) => void;
}

const SUGGESTED_QUERIES = ['Banker', 'AVL Tree', 'Kubernetes', 'Atlassian', 'Semaphore'];

export function HorizonDrawer({
  open,
  onClose,
  state,
  onSelectResource,
  onNavigate,
}: HorizonDrawerProps) {
  const [query, setQuery] = useState('');

  const results = useMemo(() => {
    return runHorizonGroundedQuery(query, {
      resources: state.resources,
      vivaItems: state.labVivaItems,
      events: state.events,
      opportunities: state.opportunities,
    });
  }, [query, state.resources, state.labVivaItems, state.events, state.opportunities]);

  const totalMatches =
    results.resources.length +
    results.vivaItems.length +
    results.events.length +
    results.opportunities.length;

  if (!open) return null;

  const subjectById = new Map(state.subjects.map((s) => [s.id, s]));

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Horizon database-grounded campus lookup"
    >
      <div className="fixed inset-0 bg-slate-900/40" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 w-full max-w-lg bg-white h-full border-l border-slate-200 flex flex-col shadow-xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Horizon Campus Lookup
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Grounded strictly in approved NHCE resources, lab viva items, events, and opportunities.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Horizon lookup"
            className="flex h-10 w-10 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Search input */}
        <div className="p-4 border-b border-slate-200 space-y-3 bg-slate-50/70">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search syllabus topics, PYQs, viva questions, events..."
              aria-label="Search approved NHCE campus data"
              autoFocus
              className="w-full h-10 pl-9 pr-3 rounded-md border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className="text-slate-500">Try:</span>
            {SUGGESTED_QUERIES.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => setQuery(term)}
                className="text-blue-700 hover:underline font-medium whitespace-nowrap"
              >
                {term}
              </button>
            ))}
          </div>
        </div>

        {/* Results body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {query.trim().length < 2 ? (
            <div className="text-sm text-slate-600 space-y-2">
              <p className="font-medium text-slate-900">Zero-hallucination campus search</p>
              <p>
                Enter at least 2 characters to search verified NHCE notes, extracted PDF text,
                lab viva answers, approved campus events, and curated opportunities. Pending or
                rejected uploads are never returned here.
              </p>
            </div>
          ) : totalMatches === 0 ? (
            <div className="rounded-md border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700 space-y-1.5">
              <div className="font-semibold text-slate-900">No verified campus records matched</div>
              <p className="text-slate-600">
                Horizon does not invent answers outside approved NHCE records. Try another subject
                code or submit a peer resource request.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigate('requests');
                }}
                className="inline-flex items-center gap-1 text-blue-700 font-medium hover:underline pt-1"
              >
                Request this resource from peers <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <>
              <div className="text-xs font-mono text-slate-500 tabular-nums">
                {totalMatches} grounded {totalMatches === 1 ? 'record' : 'records'} found
              </div>

              {results.resources.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <BookOpen className="h-3.5 w-3.5" /> Approved Resources ({results.resources.length})
                  </h3>
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-md bg-white">
                    {results.resources.map((res) => {
                      const sub = subjectById.get(res.subjectId);
                      return (
                        <button
                          key={res.id}
                          type="button"
                          onClick={() => {
                            onClose();
                            onSelectResource(res.id);
                          }}
                          className="w-full text-left p-3 hover:bg-slate-50 transition-colors"
                        >
                          <div className="text-sm font-semibold text-slate-900">{res.title}</div>
                          <div className="text-xs text-slate-500 mt-0.5 font-mono">
                            {sub ? `${sub.code} · ${sub.name}` : res.fileName}
                          </div>
                          <p className="text-xs text-slate-600 mt-1 line-clamp-2">
                            {res.extractedText}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {results.vivaItems.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <FlaskConical className="h-3.5 w-3.5" /> Lab Viva Q&amp;A ({results.vivaItems.length})
                  </h3>
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-md bg-white">
                    {results.vivaItems.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onClose();
                          onNavigate('lab-viva');
                        }}
                        className="w-full text-left p-3 hover:bg-slate-50 transition-colors"
                      >
                        <div className="text-sm font-semibold text-slate-900">{item.question}</div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {item.labTitle} ·{' '}
                          <span
                            className={
                              item.provenance === 'ai_suggestion'
                                ? 'text-amber-700 font-medium'
                                : 'text-emerald-700 font-medium'
                            }
                          >
                            {item.provenance === 'verified_academic'
                              ? 'Verified Academic'
                              : item.provenance === 'faculty_manual'
                              ? 'Faculty Manual'
                              : 'AI Suggestion — Unverified'}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {results.events.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5" /> Campus Events ({results.events.length})
                  </h3>
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-md bg-white">
                    {results.events.map((evt) => (
                      <button
                        key={evt.id}
                        type="button"
                        onClick={() => {
                          onClose();
                          onNavigate('events');
                        }}
                        className="w-full text-left p-3 hover:bg-slate-50 transition-colors"
                      >
                        <div className="text-sm font-semibold text-slate-900">{evt.title}</div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {evt.category} · {evt.venue} · {evt.registeredCount}/{evt.capacity} seats
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {results.opportunities.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <Compass className="h-3.5 w-3.5" /> Opportunities ({results.opportunities.length})
                  </h3>
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-md bg-white">
                    {results.opportunities.map((opp) => (
                      <button
                        key={opp.id}
                        type="button"
                        onClick={() => {
                          onClose();
                          onNavigate('opportunities');
                        }}
                        className="w-full text-left p-3 hover:bg-slate-50 transition-colors"
                      >
                        <div className="text-sm font-semibold text-slate-900">{opp.title}</div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {opp.organization} · {opp.category} · Deadline {opp.deadline}
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
