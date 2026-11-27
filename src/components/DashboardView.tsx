import React from 'react';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  Flame,
  FlaskConical,
  Upload,
  Award,
  Clock,
} from 'lucide-react';
import type { CampusState, NavRoute } from '../types/campus';
import { getUserTotalPoints } from '../lib/campusLogic';
import { REFERENCE_NOW_ISO } from '../data/nhceSeed';
import { UserAvatar } from './UserAvatar';

interface DashboardViewProps {
  state: CampusState;
  onNavigate: (route: NavRoute) => void;
  onOpenResource: (resourceId: string) => void;
}

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function DashboardView({
  state,
  onNavigate,
  onOpenResource,
}: DashboardViewProps) {
  const pad = state.profile.compactDensity ? 'p-4' : 'p-5';
  const totalPoints = getUserTotalPoints(state.contributionLedger, state.profile.id);
  const approvedResources = state.resources.filter((r) => r.status === 'approved');
  const activeRegistrations = state.registrations.filter(
    (r) => r.userId === state.profile.id && r.status === 'registered'
  );
  const unreadNotifications = state.notifications.filter(
    (n) => n.userId === state.profile.id && !n.read
  );

  const currentBranch = state.branches.find((b) => b.id === state.profile.branchId);
  const currentSem = state.semesters.find((s) => s.id === state.profile.semesterId);
  const currentScheme = state.schemes.find((s) => s.id === state.profile.schemeId);

  const subjectById = new Map(state.subjects.map((s) => [s.id, s]));
  const categoryById = new Map(state.categories.map((c) => [c.id, c]));
  const resourceById = new Map(state.resources.map((r) => [r.id, r]));

  const recentResources = state.recentAccessLog
    .map((entry) => ({
      accessedAt: entry.accessedAt,
      resource: resourceById.get(entry.resourceId),
    }))
    .filter((x): x is { accessedAt: string; resource: NonNullable<typeof x.resource> } =>
      Boolean(x.resource && x.resource.status === 'approved')
    )
    .slice(0, 4);

  const upcomingEvents = state.events
    .filter((e) => e.status === 'approved' && e.startsAt >= REFERENCE_NOW_ISO)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    .slice(0, 3);

  const userLedger = state.contributionLedger
    .filter((l) => l.userId === state.profile.id)
    .slice(0, 3);

  return (
    <div className="space-y-6">
      {/* Identity Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="flex items-start gap-3.5 min-w-0">
          <UserAvatar
            src={state.profile.avatarUrl}
            name={state.profile.name}
            size="lg"
            className="mt-0.5"
          />
          <div className="min-w-0">
            <p className="font-mono text-xs uppercase tracking-wider text-slate-500">
              {state.college.name} · {state.college.city}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 mt-1">
              Welcome back, {state.profile.name.split(' ')[0]}
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              <span className="font-mono tabular-nums">{state.profile.usn}</span> ·{' '}
              {currentBranch?.name ?? currentBranch?.code ?? 'CSE'} ·{' '}
              {currentSem?.label ?? 'Semester 3'} · {currentScheme?.label ?? '2022 Scheme'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('academics')}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          Browse 7-Level Taxonomy <ArrowRight className="h-4 w-4" />
        </button>
      </div>

      {/* 4-cell flat hairline metric strip */}
      <section
        aria-label="Workspace key metrics"
        className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y lg:divide-y-0 divide-x divide-slate-200"
      >
        <div className={pad}>
          <div className="text-xs font-medium text-slate-500">Contribution Points</div>
          <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
            {totalPoints} <span className="text-xs font-normal text-slate-500">pts</span>
          </div>
          <div className="text-xs text-emerald-700 mt-1">+15 pts per approved upload</div>
        </div>

        <div className={pad}>
          <div className="text-xs font-medium text-slate-500">Approved Resources</div>
          <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
            {approvedResources.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {state.bookmarkedResourceIds.length} bookmarked
          </div>
        </div>

        <div className={pad}>
          <div className="text-xs font-medium text-slate-500">Event Registrations</div>
          <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
            {activeRegistrations.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {(() => {
              const certCount = activeRegistrations.filter((r) => Boolean(r.certificateCode)).length;
              return `${certCount} ${certCount === 1 ? 'certificate' : 'certificates'} issued`;
            })()}
          </div>
        </div>

        <div className={pad}>
          <div className="text-xs font-medium text-slate-500">Unread Notifications</div>
          <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
            {unreadNotifications.length}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('notifications')}
            className="text-xs font-medium text-blue-700 hover:underline mt-1"
          >
            Open inbox
          </button>
        </div>
      </section>

      {/* Quick Study Modes */}
      <section aria-label="Quick study modes" className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('exam-survival')}
          className={`text-left bg-white border border-slate-200 hover:border-blue-300 rounded-lg ${pad} transition-colors group`}
        >
          <div className="flex items-center justify-between">
            <Flame className="h-5 w-5 text-blue-700" />
            <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-blue-700 transition-colors" />
          </div>
          <div className="font-display font-semibold text-slate-900 mt-3">Exam Survival Mode</div>
          <p className="text-xs text-slate-600 mt-1">
            High-yield CIE question banks, SEE PYQ compilations, and revision sheets.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('lab-viva')}
          className={`text-left bg-white border border-slate-200 hover:border-blue-300 rounded-lg ${pad} transition-colors group`}
        >
          <div className="flex items-center justify-between">
            <FlaskConical className="h-5 w-5 text-blue-700" />
            <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-blue-700 transition-colors" />
          </div>
          <div className="font-display font-semibold text-slate-900 mt-3">Lab Viva Bank</div>
          <p className="text-xs text-slate-600 mt-1">
            Verified viva Q&amp;A and GCC-tested lab manuals with explicit provenance labels.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('upload')}
          className={`text-left bg-white border border-slate-200 hover:border-blue-300 rounded-lg ${pad} transition-colors group`}
        >
          <div className="flex items-center justify-between">
            <Upload className="h-5 w-5 text-blue-700" />
            <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-blue-700 transition-colors" />
          </div>
          <div className="font-display font-semibold text-slate-900 mt-3">Contribute Notes</div>
          <p className="text-xs text-slate-600 mt-1">
            SHA-256 duplicate-checked uploads routed through moderator approval (+15 pts).
          </p>
        </button>
      </section>

      {/* Main 2-column content: Recent Access + Upcoming Campus Events */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recent Access History */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-slate-500" />
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Recent Resource Access
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('hub')}
              className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
            >
              View all in Hub
            </button>
          </div>
          <div className="divide-y divide-slate-200">
            {recentResources.length === 0 ? (
              <div className="p-5 text-sm text-slate-500">
                No recently opened resources yet. Open any resource in the Academic Hub.
              </div>
            ) : (
              recentResources.map(({ resource, accessedAt }) => {
                const subject = subjectById.get(resource.subjectId);
                const category = categoryById.get(resource.categoryId);
                return (
                  <button
                    key={resource.id}
                    type="button"
                    onClick={() => onOpenResource(resource.id)}
                    className={`w-full text-left ${pad} hover:bg-slate-50 transition-colors flex items-start justify-between gap-4`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {resource.title}
                      </div>
                      <div className="text-xs text-slate-500 mt-1">
                        <span className="font-mono text-slate-700">{subject?.code}</span> ·{' '}
                        {category?.name} ·{' '}
                        <span className="uppercase font-mono">{resource.fileType}</span>
                      </div>
                    </div>
                    <div className="text-xs font-mono text-slate-400 tabular-nums shrink-0">
                      {formatShortDate(accessedAt)}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Upcoming Events + Contribution Ledger */}
        <div className="lg:col-span-5 space-y-6">
          <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-slate-500" />
                <h2 className="font-display text-sm font-semibold text-slate-900">
                  Upcoming Campus Events
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('events')}
                className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
              >
                Explore all
              </button>
            </div>
            <div className="divide-y divide-slate-200">
              {upcomingEvents.map((evt) => {
                const seatsLeft = Math.max(0, evt.capacity - evt.registeredCount);
                return (
                  <div key={evt.id} className={pad}>
                    <div className="text-sm font-semibold text-slate-900">{evt.title}</div>
                    <div className="text-xs text-slate-500 mt-1">
                      {evt.category} · {formatShortDate(evt.startsAt)} · {evt.venue}
                    </div>
                    <div className="flex items-center justify-between mt-2 text-xs">
                      <span
                        className={`font-mono tabular-nums ${
                          seatsLeft <= 5 ? 'text-amber-700 font-semibold' : 'text-slate-600'
                        }`}
                      >
                        {seatsLeft} of {evt.capacity} seats left
                      </span>
                      <button
                        type="button"
                        onClick={() => onNavigate('events')}
                        className="font-medium text-blue-700 hover:underline"
                      >
                        Register
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Award className="h-4 w-4 text-slate-500" />
                <h2 className="font-display text-sm font-semibold text-slate-900">
                  Contribution Ledger
                </h2>
              </div>
              <span className="font-mono text-xs font-semibold text-emerald-700 tabular-nums">
                {totalPoints} pts total
              </span>
            </div>
            <div className="divide-y divide-slate-200">
              {userLedger.length === 0 ? (
                <div className="p-4 text-xs text-slate-500">
                  No approved contributions recorded yet.
                </div>
              ) : (
                userLedger.map((entry) => (
                  <div key={entry.id} className="px-5 py-3 flex items-start justify-between gap-3">
                    <div className="text-xs text-slate-700 leading-relaxed">{entry.reason}</div>
                    <span className="font-mono text-xs font-semibold text-emerald-700 tabular-nums shrink-0">
                      +{entry.points}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>

      {/* Quick link to Approved Hub count */}
      <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
        <span className="inline-flex items-center gap-1.5">
          <BookOpen className="h-3.5 w-3.5" />
          Scoped strictly to {state.college.name} ({state.college.code}) · Phases 1–3 active
        </span>
      </div>
    </div>
  );
}
