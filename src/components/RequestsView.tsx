import React, { useState } from 'react';
import { CheckCircle2, Plus, XCircle } from 'lucide-react';
import type { CampusState, RequestStatus } from '../types/campus';
import { canModerate } from '../lib/campusLogic';
import { UserAvatar } from './UserAvatar';

interface RequestsViewProps {
  state: CampusState;
  userAvatars?: Record<string, string>;
  onCreateRequest: (payload: {
    subjectId: string;
    categoryId: string;
    title: string;
    details: string;
  }) => void;
  onCloseRequest: (requestId: string) => void;
  onFulfillRequest: (requestId: string, resourceId: string) => void;
  onOpenResource: (resourceId: string) => void;
}

export function RequestsView({
  state,
  userAvatars = {},
  onCreateRequest,
  onCloseRequest,
  onFulfillRequest,
  onOpenResource,
}: RequestsViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | RequestStatus>('all');
  const [branchFilter, setBranchFilter] = useState('all');
  const [showForm, setShowForm] = useState(false);
  const [subjectId, setSubjectId] = useState(state.subjects[1]?.id ?? state.subjects[0]?.id ?? '');
  const [categoryId, setCategoryId] = useState(state.categories[1]?.id ?? state.categories[0]?.id ?? '');
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [fulfillingId, setFulfillingId] = useState<string | null>(null);
  const [linkResourceId, setLinkResourceId] = useState('');

  const moderator = canModerate(state.profile.role);
  const subjectById = new Map(state.subjects.map((s) => [s.id, s]));
  const branchById = new Map(state.branches.map((b) => [b.id, b]));
  const categoryById = new Map(state.categories.map((c) => [c.id, c]));
  const approvedResources = state.resources.filter((r) => r.status === 'approved');

  const visibleRequests = state.requests.filter((r) => {
    const statusOk = statusFilter === 'all' ? true : r.status === statusFilter;
    const sub = subjectById.get(r.subjectId);
    const branchOk = branchFilter === 'all' ? true : sub?.branchId === branchFilter;
    return statusOk && branchOk;
  });

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !details.trim()) {
      setFormError('Please provide both a request title and helpful syllabus details.');
      return;
    }
    onCreateRequest({
      subjectId,
      categoryId,
      title: title.trim(),
      details: details.trim(),
    });
    setTitle('');
    setDetails('');
    setFormError(null);
    setShowForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Peer Resource Requests
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Request missing PYQs, CIE question banks, or lab sheets from NHCE peers and moderators.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((s) => !s)}
          aria-label="Toggle new peer resource request form"
          className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 hover:bg-blue-800 px-4 h-10 text-sm font-medium text-white whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          {showForm ? 'Hide Form' : 'New Request'}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
        >
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Submit a Resource Request
          </h2>
          {formError && (
            <div className="rounded-md border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="req-sub" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Subject
              </label>
              <select
                id="req-sub"
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-sm"
              >
                {state.subjects.map((sub) => {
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
              <label htmlFor="req-cat" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Category
              </label>
              <select
                id="req-cat"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-sm"
              >
                {state.categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="req-title" className="block text-xs font-semibold text-slate-700 mb-1.5">
              What do you need?
            </label>
            <input
              id="req-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., 22CSE33 Module 5 Cache Coherence Solved Problems"
              className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-sm"
            />
          </div>

          <div>
            <label htmlFor="req-details" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Details (Exam year, module, or scheme)
            </label>
            <textarea
              id="req-details"
              rows={2}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Specify scheme year or exact unit so contributors upload the right file."
              className="w-full rounded-md border border-slate-300 bg-white p-3 text-sm"
            />
          </div>

          <button
            type="submit"
            aria-label="Publish peer resource request"
            className="inline-flex items-center justify-center rounded-md bg-blue-700 hover:bg-blue-800 px-4 h-10 text-sm font-medium text-white whitespace-nowrap shrink-0"
          >
            Publish Request
          </button>
        </form>
      )}

      {/* Status & Branch Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'open', 'in_progress', 'fulfilled', 'closed'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 h-9 rounded-md text-xs font-medium capitalize whitespace-nowrap shrink-0 transition-colors ${
                statusFilter === st
                  ? 'bg-blue-700 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {st.replace('_', ' ')}
            </button>
          ))}
        </div>

        <select
          aria-label="Filter peer requests by branch"
          value={branchFilter}
          onChange={(e) => setBranchFilter(e.target.value)}
          className="h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-800"
        >
          <option value="all">All Branches</option>
          {state.branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.code} — {b.name}
            </option>
          ))}
        </select>
      </div>

      {/* Request List */}
      <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
        {visibleRequests.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">
            No peer resource requests in this status view.
          </div>
        ) : (
          visibleRequests.map((req) => {
            const sub = subjectById.get(req.subjectId);
            const cat = categoryById.get(req.categoryId);
            const isMine = req.requestedById === state.profile.id;

            return (
              <div key={req.id} className="p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2">
                      <span className="font-mono font-semibold text-blue-700">{sub?.code}</span>
                      <span>·</span>
                      <span>{cat?.name}</span>
                      <span>·</span>
                      <span
                        className={`font-semibold capitalize ${
                          req.status === 'fulfilled'
                            ? 'text-emerald-700'
                            : req.status === 'open'
                            ? 'text-amber-700'
                            : 'text-slate-600'
                        }`}
                      >
                        {req.status.replace('_', ' ')}
                      </span>
                    </div>
                    <h3 className="font-display text-base font-semibold text-slate-900">
                      {req.title}
                    </h3>
                    <p className="text-sm text-slate-600">{req.details}</p>
                    <div className="text-xs text-slate-500 flex items-center gap-1.5">
                      <UserAvatar
                        src={userAvatars[req.requestedById]}
                        name={req.requestedByName}
                        size="xs"
                      />
                      <span>
                        Requested by {req.requestedByName} · {req.createdAt.slice(0, 10)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {req.fulfilledResourceId && (
                      <button
                        type="button"
                        onClick={() => onOpenResource(req.fulfilledResourceId!)}
                        className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-3 h-9 text-xs font-medium text-emerald-800 hover:bg-emerald-100 whitespace-nowrap shrink-0"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Open Linked File
                      </button>
                    )}

                    {isMine && req.status === 'open' && (
                      <button
                        type="button"
                        onClick={() => onCloseRequest(req.id)}
                        aria-label={`Close request ${req.title}`}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-3 h-9 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                      >
                        <XCircle className="h-3.5 w-3.5" /> Close
                      </button>
                    )}

                    {moderator && (req.status === 'open' || req.status === 'in_progress') && (
                      <button
                        type="button"
                        onClick={() => {
                          setFulfillingId(fulfillingId === req.id ? null : req.id);
                          setLinkResourceId(approvedResources[0]?.id ?? '');
                        }}
                        aria-label={`Fulfill request ${req.title}`}
                        className="inline-flex items-center gap-1 rounded-md bg-blue-700 hover:bg-blue-800 px-3 h-9 text-xs font-medium text-white whitespace-nowrap shrink-0"
                      >
                        Link Resource
                      </button>
                    )}
                  </div>
                </div>

                {fulfillingId === req.id && (
                  <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <select
                      aria-label="Select approved resource to fulfill request"
                      value={linkResourceId}
                      onChange={(e) => setLinkResourceId(e.target.value)}
                      className="flex-1 h-9 rounded-md border border-slate-300 bg-white px-2.5 text-xs"
                    >
                      {approvedResources.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.title}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        if (linkResourceId) {
                          onFulfillRequest(req.id, linkResourceId);
                          setFulfillingId(null);
                        }
                      }}
                      className="rounded-md bg-emerald-700 hover:bg-emerald-800 px-3.5 h-9 text-xs font-medium text-white whitespace-nowrap shrink-0"
                    >
                      Mark Fulfilled
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
