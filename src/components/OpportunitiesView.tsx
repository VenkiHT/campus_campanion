import React, { useMemo, useState } from 'react';
import { Bookmark, ExternalLink, Plus, Search } from 'lucide-react';
import type { CampusState, OpportunityCategory } from '../types/campus';
import { isOpportunityExpired } from '../lib/campusLogic';
import { REFERENCE_DATE_ISO } from '../data/nhceSeed';

interface OpportunitiesViewProps {
  state: CampusState;
  onToggleBookmark: (opportunityId: string) => void;
  onSubmitOpportunity: (payload: {
    title: string;
    organization: string;
    category: OpportunityCategory;
    deadline: string;
    location: string;
    stipendOrAward: string;
    applyUrl: string;
    description: string;
  }) => void;
}

const OPP_CATEGORIES: OpportunityCategory[] = [
  'Internship',
  'Scholarship',
  'Hackathon',
  'Research Fellowship',
  'Competition',
];

export function OpportunitiesView({
  state,
  onToggleBookmark,
  onSubmitOpportunity,
}: OpportunitiesViewProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'all' | OpportunityCategory>('all');
  const [bookmarksOnly, setBookmarksOnly] = useState(false);
  const [showForm, setShowForm] = useState(false);

  const [title, setTitle] = useState('');
  const [organization, setOrganization] = useState('');
  const [formCategory, setFormCategory] = useState<OpportunityCategory>('Internship');
  const [deadline, setDeadline] = useState('2026-12-30');
  const [location, setLocation] = useState('Bengaluru / Remote');
  const [stipend, setStipend] = useState('');
  const [applyUrl, setApplyUrl] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const bm = new Set(state.bookmarkedOpportunityIds);
    return state.opportunities
      .filter((o) => o.status === 'approved')
      .filter((o) => (category === 'all' ? true : o.category === category))
      .filter((o) => (!bookmarksOnly ? true : bm.has(o.id)))
      .filter((o) => {
        if (!q) return true;
        return `${o.title} ${o.organization} ${o.location} ${o.description}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => {
        const aExp = isOpportunityExpired(a.deadline, REFERENCE_DATE_ISO);
        const bExp = isOpportunityExpired(b.deadline, REFERENCE_DATE_ISO);
        if (aExp !== bExp) return aExp ? 1 : -1;
        return a.deadline.localeCompare(b.deadline);
      });
  }, [state.opportunities, state.bookmarkedOpportunityIds, search, category, bookmarksOnly]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !organization.trim() || !applyUrl.trim() || !description.trim()) {
      setError('Title, organization, external apply URL, and description are required.');
      return;
    }
    if (!applyUrl.startsWith('https://') && !applyUrl.startsWith('http://')) {
      setError('Application link must start with https:// or http://.');
      return;
    }
    onSubmitOpportunity({
      title: title.trim(),
      organization: organization.trim(),
      category: formCategory,
      deadline,
      location: location.trim() || 'Bengaluru',
      stipendOrAward: stipend.trim() || 'See official notice',
      applyUrl: applyUrl.trim(),
      description: description.trim(),
    });
    setTitle('');
    setOrganization('');
    setStipend('');
    setApplyUrl('');
    setDescription('');
    setError(null);
    setShowForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Student Opportunities Explorer
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Verified internships, scholarships, research fellowships, and hackathons relevant to NHCE engineering cohorts.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((s) => !s)}
          aria-label="Toggle share opportunity form"
          className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 hover:bg-blue-800 px-4 h-10 text-sm font-medium text-white whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          {showForm ? 'Close Form' : 'Share Opportunity'}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
        >
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Submit Verified Student Opportunity
          </h2>
          {error && (
            <div className="rounded-md border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
              {error}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="opp-title" className="block text-xs font-semibold text-slate-700 mb-1">
                Title
              </label>
              <input
                id="opp-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="opp-org" className="block text-xs font-semibold text-slate-700 mb-1">
                Organization
              </label>
              <input
                id="opp-org"
                type="text"
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="opp-cat" className="block text-xs font-semibold text-slate-700 mb-1">
                Category
              </label>
              <select
                id="opp-cat"
                value={formCategory}
                onChange={(e) => setFormCategory(e.target.value as OpportunityCategory)}
                className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-sm"
              >
                {OPP_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="opp-dl" className="block text-xs font-semibold text-slate-700 mb-1">
                Deadline
              </label>
              <input
                id="opp-dl"
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm font-mono"
              />
            </div>
            <div>
              <label htmlFor="opp-loc" className="block text-xs font-semibold text-slate-700 mb-1">
                Location
              </label>
              <input
                id="opp-loc"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="opp-stipend" className="block text-xs font-semibold text-slate-700 mb-1">
                Stipend / Award
              </label>
              <input
                id="opp-stipend"
                type="text"
                value={stipend}
                onChange={(e) => setStipend(e.target.value)}
                placeholder="e.g., ₹50,000 / month"
                className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm"
              />
            </div>
          </div>
          <div>
            <label htmlFor="opp-url" className="block text-xs font-semibold text-slate-700 mb-1">
              Official Application URL
            </label>
            <input
              id="opp-url"
              type="url"
              value={applyUrl}
              onChange={(e) => setApplyUrl(e.target.value)}
              placeholder="https://..."
              className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm font-mono"
            />
          </div>
          <div>
            <label htmlFor="opp-desc" className="block text-xs font-semibold text-slate-700 mb-1">
              Eligibility &amp; Summary
            </label>
            <textarea
              id="opp-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-md border border-slate-300 p-3 text-sm"
            />
          </div>
          <button
            type="submit"
            aria-label="Publish student opportunity"
            className="rounded-md bg-blue-700 hover:bg-blue-800 px-4 h-10 text-sm font-medium text-white"
          >
            Publish Opportunity
          </button>
        </form>
      )}

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search internships, IISc fellowships, scholarships..."
            aria-label="Search student opportunities"
            className="w-full h-10 pl-9 pr-3 rounded-md border border-slate-300 text-sm"
          />
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <select
            aria-label="Filter opportunities by category"
            value={category}
            onChange={(e) => setCategory(e.target.value as 'all' | OpportunityCategory)}
            className="h-10 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700"
          >
            <option value="all">All Categories</option>
            {OPP_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setBookmarksOnly((b) => !b)}
            aria-pressed={bookmarksOnly}
            aria-label="Filter saved opportunities only"
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 h-10 text-xs font-medium whitespace-nowrap shrink-0 ${
              bookmarksOnly
                ? 'border-blue-600 bg-blue-50 text-blue-700'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Bookmark className="h-3.5 w-3.5" />
            Saved ({state.bookmarkedOpportunityIds.length})
          </button>
        </div>
      </div>

      {/* Opportunity List */}
      <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
        {filtered.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">
            No matching opportunities found.
          </div>
        ) : (
          filtered.map((opp) => {
            const expired = isOpportunityExpired(opp.deadline, REFERENCE_DATE_ISO);
            const isBookmarked = state.bookmarkedOpportunityIds.includes(opp.id);
            return (
              <div
                key={opp.id}
                className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2">
                    <span className="font-mono font-semibold text-blue-700">{opp.category}</span>
                    <span>·</span>
                    <span>{opp.organization}</span>
                    <span>·</span>
                    <span>{opp.location}</span>
                    <span>·</span>
                    <span
                      className={`font-mono tabular-nums font-semibold ${
                        expired ? 'text-rose-700' : 'text-emerald-700'
                      }`}
                    >
                      {expired ? `Expired (${opp.deadline})` : `Deadline: ${opp.deadline}`}
                    </span>
                  </div>
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    {opp.title}
                  </h2>
                  <p className="text-xs text-slate-600 leading-relaxed">{opp.description}</p>
                  <div className="text-xs text-slate-500 pt-0.5">
                    Award / Stipend: <strong className="text-slate-800">{opp.stipendOrAward}</strong> ·
                    Posted by {opp.postedByName}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleBookmark(opp.id)}
                    aria-label={`${isBookmarked ? 'Remove bookmark for' : 'Bookmark'} ${opp.title}`}
                    className={`inline-flex items-center justify-center rounded-md border h-9 w-9 ${
                      isBookmarked
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 bg-white text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    <Bookmark className="h-4 w-4" />
                  </button>
                  <a
                    href={opp.applyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex items-center gap-1.5 rounded-md border px-3 h-9 text-xs font-medium whitespace-nowrap shrink-0 ${
                      expired
                        ? 'border-slate-200 bg-slate-50 text-slate-500'
                        : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-800'
                    }`}
                  >
                    Apply <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
