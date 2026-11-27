import React, { useMemo, useState } from 'react';
import {
  Award,
  Calendar,
  CheckCircle2,
  Copy,
  MapPin,
  QrCode,
  Search,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import type {
  CampusEvent,
  CampusState,
  EventCategory,
  EventRegistration,
} from '../types/campus';
import { buildQrMatrix, canCreateEvents } from '../lib/campusLogic';
import { REFERENCE_NOW_ISO } from '../data/nhceSeed';

interface EventsViewProps {
  state: CampusState;
  openCreateModalSignal: number;
  onRegisterEvent: (eventId: string) => Promise<{ ok: boolean; error?: string }>;
  onCancelRegistration: (eventId: string, registrationId: string) => Promise<void>;
  onFetchQrPass: (eventId: string) => Promise<{ ok: boolean; token?: string; error?: string }>;
  onVerifyCheckIn: (
    eventId: string,
    token: string
  ) => Promise<{
    ok: boolean;
    registrationId?: string;
    certificateCode?: string;
    error?: string;
  }>;
  onCreateEvent: (payload: {
    title: string;
    organizer: string;
    category: EventCategory;
    venue: string;
    startsAt: string;
    endsAt: string;
    registrationDeadline: string;
    capacity: number;
    description: string;
  }) => Promise<void>;
}

const EVENT_CATEGORIES: EventCategory[] = [
  'Workshop',
  'Hackathon',
  'Seminar',
  'Club Meet',
  'Tech Talk',
];

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function QrMatrixSvg({ token }: { token: string }) {
  const matrix = useMemo(() => buildQrMatrix(token), [token]);
  const cellSize = 8;
  const padding = 12;
  const size = matrix.length * cellSize + padding * 2;
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label="Opaque QR attendance pass matrix"
      className="border border-slate-200 rounded-md bg-white mx-auto"
    >
      <rect width={size} height={size} fill="#ffffff" />
      {matrix.map((row, r) =>
        row.map((filled, c) =>
          filled ? (
            <rect
              key={`${r}-${c}`}
              x={padding + c * cellSize}
              y={padding + r * cellSize}
              width={cellSize}
              height={cellSize}
              fill="#0f172a"
            />
          ) : null
        )
      )}
    </svg>
  );
}

export function EventsView({
  state,
  openCreateModalSignal,
  onRegisterEvent,
  onCancelRegistration,
  onFetchQrPass,
  onVerifyCheckIn,
  onCreateEvent,
}: EventsViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | EventCategory>('all');
  const [timeframe, setTimeframe] = useState<'all' | 'upcoming' | 'past'>('all');
  const [actionFeedback, setActionFeedback] = useState<{
    type: 'error' | 'success';
    text: string;
  } | null>(null);

  const [qrModal, setQrModal] = useState<{
    event: CampusEvent;
    registration: EventRegistration;
    token: string;
  } | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);

  const [certModal, setCertModal] = useState<{
    event: CampusEvent;
    registration: EventRegistration;
  } | null>(null);

  const [checkInEventId, setCheckInEventId] = useState(state.events[0]?.id ?? '');
  const [tokenInput, setTokenInput] = useState('');
  const [checkInResult, setCheckInResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [lastSignal, setLastSignal] = useState(openCreateModalSignal);
  if (openCreateModalSignal !== lastSignal) {
    setLastSignal(openCreateModalSignal);
    if (canCreateEvents(state.profile.role)) {
      setShowCreateModal(true);
    }
  }

  // Create Event form state
  const [newTitle, setNewTitle] = useState('');
  const [newOrganizer, setNewOrganizer] = useState('NHCE Engineering Club');
  const [newCategory, setNewCategory] = useState<EventCategory>('Workshop');
  const [newVenue, setNewVenue] = useState('Chanakya Seminar Hall');
  const [newDate, setNewDate] = useState('2026-12-15');
  const [newCapacity, setNewCapacity] = useState('60');
  const [newDesc, setNewDesc] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);

  const filteredEvents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.events
      .filter((e) => e.status === 'approved' || e.status === 'completed')
      .filter((e) => (categoryFilter === 'all' ? true : e.category === categoryFilter))
      .filter((e) => {
        if (timeframe === 'upcoming') return e.startsAt >= REFERENCE_NOW_ISO;
        if (timeframe === 'past') return e.startsAt < REFERENCE_NOW_ISO;
        return true;
      })
      .filter((e) => {
        if (!q) return true;
        return `${e.title} ${e.organizer} ${e.venue} ${e.description}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  }, [state.events, search, categoryFilter, timeframe]);

  const userRegistrationsByEvent = useMemo(() => {
    const map = new Map<string, EventRegistration>();
    for (const r of state.registrations) {
      if (r.userId === state.profile.id && r.status === 'registered') {
        map.set(r.eventId, r);
      }
    }
    return map;
  }, [state.registrations, state.profile.id]);

  const handleRegister = async (eventId: string) => {
    const res = await onRegisterEvent(eventId);
    if (!res.ok) {
      setActionFeedback({ type: 'error', text: res.error ?? 'Unable to register.' });
    } else {
      setActionFeedback({
        type: 'success',
        text: 'Registration confirmed. Your opaque QR Attendance Pass is now ready.',
      });
    }
  };

  const openQrPass = async (event: CampusEvent, registration: EventRegistration) => {
    setActionFeedback(null);
    const res = await onFetchQrPass(event.id);
    if (!res.ok || !res.token) {
      setActionFeedback({
        type: 'error',
        text: res.error ?? 'Could not fetch server-signed QR Attendance Pass.',
      });
      return;
    }
    setCopiedToken(false);
    setQrModal({ event, registration, token: res.token });
  };

  const handleCopyToken = async (token: string) => {
    try {
      await navigator.clipboard.writeText(token);
      setCopiedToken(true);
    } catch {
      setCopiedToken(true);
    }
  };

  const handleVerifyCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckInResult(null);
    if (!checkInEventId) {
      setCheckInResult({ ok: false, message: 'Select a valid event to verify passes.' });
      return;
    }
    const res = await onVerifyCheckIn(checkInEventId, tokenInput.trim());
    if (!res.ok) {
      setCheckInResult({ ok: false, message: res.error ?? 'Could not complete check-in.' });
      return;
    }
    setCheckInResult({
      ok: true,
      message: `Attendance verified for registration ${res.registrationId ?? ''}. Verifiable certificate issued: ${res.certificateCode}`,
    });
    setTokenInput('');
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cap = Number(newCapacity);
    if (!newTitle.trim() || !newVenue.trim() || !newDesc.trim() || !Number.isFinite(cap) || cap < 5) {
      setCreateError('Provide title, venue, description, and capacity of at least 5 seats.');
      return;
    }
    try {
      await onCreateEvent({
        title: newTitle.trim(),
        organizer: newOrganizer.trim() || 'NHCE Student Council',
        category: newCategory,
        venue: newVenue.trim(),
        startsAt: `${newDate}T14:00:00+05:30`,
        endsAt: `${newDate}T17:00:00+05:30`,
        registrationDeadline: `${newDate}T12:00:00+05:30`,
        capacity: cap,
        description: newDesc.trim(),
      });
      setNewTitle('');
      setNewDesc('');
      setCreateError(null);
      setShowCreateModal(false);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Unable to create event.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          Campus Events &amp; Attendance Passes
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Register for NHCE workshops, hackathons, and tech talks with capacity-enforced seats, zero-PII QR passes, and verifiable certificates.
        </p>
      </div>

      {actionFeedback && (
        <div
          role={actionFeedback.type === 'error' ? 'alert' : 'status'}
          className={`rounded-md border px-4 py-3 text-xs font-medium ${
            actionFeedback.type === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-800'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          {actionFeedback.text}
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search workshops, hackathons, venues..."
            aria-label="Search campus events"
            className="w-full h-10 pl-9 pr-3 rounded-md border border-slate-300 bg-white text-sm"
          />
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <select
            aria-label="Filter events by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | EventCategory)}
            className="h-10 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700"
          >
            <option value="all">All Categories</option>
            {EVENT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter events by timeframe"
            value={timeframe}
            onChange={(e) => setTimeframe(e.target.value as 'all' | 'upcoming' | 'past')}
            className="h-10 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700"
          >
            <option value="all">All Dates</option>
            <option value="upcoming">Upcoming</option>
            <option value="past">Past / Completed</option>
          </select>
        </div>
      </div>

      {/* Events Directory */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {filteredEvents.map((evt) => {
          const myReg = userRegistrationsByEvent.get(evt.id);
          const seatsLeft = Math.max(0, evt.capacity - evt.registeredCount);
          const isPast = evt.status === 'completed' || evt.startsAt < REFERENCE_NOW_ISO;
          const isDeadlinePassed = REFERENCE_NOW_ISO > evt.registrationDeadline;

          return (
            <article
              key={evt.id}
              className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono font-semibold text-blue-700">{evt.category}</span>
                  <span
                    className={`font-medium ${
                      isPast
                        ? 'text-slate-500'
                        : seatsLeft === 0
                        ? 'text-rose-700'
                        : seatsLeft <= 5
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                    }`}
                  >
                    {isPast
                      ? 'Completed'
                      : seatsLeft === 0
                      ? 'Capacity Full'
                      : `${seatsLeft} seats left`}
                  </span>
                </div>

                <h2 className="font-display text-lg font-bold text-slate-900 leading-snug">
                  {evt.title}
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">{evt.description}</p>

                <div className="pt-1 space-y-1 text-xs text-slate-600">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span className="font-mono tabular-nums">{formatDateTime(evt.startsAt)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span>
                      {evt.venue} · {evt.organizer}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Users className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span className="font-mono tabular-nums">
                      {evt.registeredCount} / {evt.capacity} registered
                    </span>
                  </div>
                </div>
              </div>

              {/* Action row */}
              <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                {myReg ? (
                  <>
                    <div className="text-xs font-medium text-emerald-700 flex items-center gap-1">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {myReg.checkedInAt ? 'Attended' : 'Registered'}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openQrPass(evt, myReg)}
                        aria-label={`View QR Attendance Pass for ${evt.title}`}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 px-3 h-9 text-xs font-medium text-slate-800 whitespace-nowrap shrink-0"
                      >
                        <QrCode className="h-3.5 w-3.5 text-blue-700" />
                        QR Pass
                      </button>

                      {myReg.certificateCode && (
                        <button
                          type="button"
                          onClick={() => setCertModal({ event: evt, registration: myReg })}
                          aria-label={`View verifiable certificate for ${evt.title}`}
                          className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 hover:bg-emerald-800 px-3 h-9 text-xs font-medium text-white whitespace-nowrap shrink-0"
                        >
                          <Award className="h-3.5 w-3.5" />
                          Certificate
                        </button>
                      )}

                      {!isPast && !myReg.checkedInAt && (
                        <button
                          type="button"
                          onClick={async () => {
                            await onCancelRegistration(evt.id, myReg.id);
                            setActionFeedback({
                              type: 'success',
                              text: `Cancelled registration for "${evt.title}". Seat returned to pool.`,
                            });
                          }}
                          aria-label={`Cancel registration for ${evt.title}`}
                          className="inline-flex items-center rounded-md border border-slate-200 bg-white hover:bg-rose-50 hover:text-rose-700 px-3 h-9 text-xs font-medium text-slate-600 whitespace-nowrap shrink-0"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <span className="text-xs text-slate-500">
                      {isPast
                        ? 'Event ended'
                        : isDeadlinePassed
                        ? 'Registration closed'
                        : `Closes ${evt.registrationDeadline.slice(0, 10)}`}
                    </span>
                    <button
                      type="button"
                      disabled={isPast}
                      onClick={() => handleRegister(evt.id)}
                      aria-label={`Register for ${evt.title}`}
                      className="inline-flex items-center justify-center rounded-md bg-blue-700 hover:bg-blue-800 disabled:bg-slate-200 disabled:text-slate-500 px-4 h-9 text-xs font-medium text-white whitespace-nowrap shrink-0"
                    >
                      Register Now
                    </button>
                  </>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* Organizer QR Check-In & Certificate Issuance Desk */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-blue-700" />
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Organizer QR Check-In &amp; Certificate Issuance Desk
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            Verifies HMAC-signed <span className="font-mono">ccqr1</span> tokens (zero PII)
          </span>
        </div>

        <form onSubmit={handleVerifyCheckIn} className="p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="checkin-event"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Target Event
              </label>
              <select
                id="checkin-event"
                value={checkInEventId}
                onChange={(e) => setCheckInEventId(e.target.value)}
                className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-xs text-slate-900"
              >
                {state.events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label
                htmlFor="checkin-token"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Scanned / Pasted Attendance Pass Token
              </label>
              <div className="flex gap-2">
                <input
                  id="checkin-token"
                  type="text"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="ccqr1.<registrationId>.<issuedAt>.<sig>"
                  className="flex-1 h-10 rounded-md border border-slate-300 bg-white px-3 text-xs font-mono text-slate-900"
                />
                <button
                  type="submit"
                  aria-label="Verify QR pass and issue certificate"
                  className="rounded-md bg-blue-700 hover:bg-blue-800 px-4 h-10 text-xs font-medium text-white whitespace-nowrap shrink-0"
                >
                  Verify &amp; Issue Cert
                </button>
              </div>
            </div>
          </div>

          {checkInResult && (
            <div
              role="status"
              className={`rounded-md border px-4 py-3 text-xs font-medium ${
                checkInResult.ok
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
              }`}
            >
              {checkInResult.message}
            </div>
          )}
        </form>
      </section>

      {/* QR Pass Modal */}
      {qrModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="QR Attendance Pass"
        >
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setQrModal(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md bg-white border border-slate-200 rounded-lg shadow-xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-mono text-blue-700 font-semibold">
                  Opaque Attendance Pass (Zero PII)
                </div>
                <h3 className="font-display text-base font-bold text-slate-900 mt-0.5">
                  {qrModal.event.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setQrModal(null)}
                aria-label="Close QR attendance pass modal"
                className="flex h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <QrMatrixSvg token={qrModal.token} />

            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-slate-700">Signed Pass Token</div>
              <div className="rounded-md border border-slate-200 bg-slate-50 p-2.5 font-mono text-[11px] text-slate-800 break-all select-all">
                {qrModal.token}
              </div>
              <p className="text-[11px] text-slate-500">
                Contains only an opaque registration reference and signature — no name, email, or USN is embedded in the QR payload.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleCopyToken(qrModal.token)}
                aria-label="Copy QR attendance pass token"
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 px-3.5 h-9 text-xs font-medium text-slate-800 whitespace-nowrap shrink-0"
              >
                <Copy className="h-3.5 w-3.5" />
                {copiedToken ? 'Copied Token' : 'Copy Token'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setCheckInEventId(qrModal.event.id);
                  setTokenInput(qrModal.token);
                  setQrModal(null);
                }}
                aria-label="Send token to organizer check-in desk"
                className="inline-flex items-center rounded-md bg-blue-700 hover:bg-blue-800 px-3.5 h-9 text-xs font-medium text-white whitespace-nowrap shrink-0"
              >
                Test in Check-In Desk
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Verifiable Certificate Modal */}
      {certModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Verifiable Campus Certificate"
        >
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setCertModal(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-lg bg-white border border-slate-300 rounded-lg shadow-xl p-6 space-y-5">
            <div className="flex items-start justify-between">
              <div className="font-mono text-xs uppercase tracking-wider text-blue-700 font-semibold">
                {state.college.name} · Verified Attendance
              </div>
              <button
                type="button"
                onClick={() => setCertModal(null)}
                aria-label="Close certificate viewer"
                className="flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="border border-slate-200 rounded-md p-5 bg-slate-50/70 space-y-3 text-center">
              <Award className="h-8 w-8 text-blue-700 mx-auto" />
              <div className="text-xs uppercase tracking-widest text-slate-500">
                Certificate of Participation
              </div>
              <div className="font-display text-2xl font-bold text-slate-900">
                {certModal.registration.userName}
              </div>
              <div className="font-mono text-xs text-slate-600 tabular-nums">
                USN: {certModal.registration.usn}
              </div>
              <p className="text-sm text-slate-700 pt-1">
                for verified attendance at <strong>{certModal.event.title}</strong> hosted by{' '}
                {certModal.event.organizer}.
              </p>
              <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs">
                <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                  Code: {certModal.registration.certificateCode}
                </span>
                <span className="font-mono text-slate-500 tabular-nums">
                  Issued: {certModal.registration.certificateIssuedAt?.slice(0, 10)}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create Event Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Create Campus Event"
        >
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setShowCreateModal(false)}
            aria-hidden="true"
          />
          <form
            onSubmit={handleCreateSubmit}
            className="relative z-10 w-full max-w-lg bg-white border border-slate-200 rounded-lg shadow-xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900">
                Create NHCE Campus Event
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                aria-label="Close create event modal"
                className="flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {createError && (
              <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                {createError}
              </div>
            )}
            <div className="space-y-3">
              <div>
                <label htmlFor="ev-title" className="block text-xs font-semibold text-slate-700 mb-1">
                  Event Title
                </label>
                <input
                  id="ev-title"
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full h-9 rounded-md border border-slate-300 px-3 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ev-cat" className="block text-xs font-semibold text-slate-700 mb-1">
                    Category
                  </label>
                  <select
                    id="ev-cat"
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as EventCategory)}
                    className="w-full h-9 rounded-md border border-slate-300 bg-white px-2.5 text-sm"
                  >
                    {EVENT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="ev-cap" className="block text-xs font-semibold text-slate-700 mb-1">
                    Seat Capacity
                  </label>
                  <input
                    id="ev-cap"
                    type="number"
                    min={5}
                    value={newCapacity}
                    onChange={(e) => setNewCapacity(e.target.value)}
                    className="w-full h-9 rounded-md border border-slate-300 px-3 text-sm font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ev-venue" className="block text-xs font-semibold text-slate-700 mb-1">
                    Venue
                  </label>
                  <input
                    id="ev-venue"
                    type="text"
                    value={newVenue}
                    onChange={(e) => setNewVenue(e.target.value)}
                    className="w-full h-9 rounded-md border border-slate-300 px-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="ev-date" className="block text-xs font-semibold text-slate-700 mb-1">
                    Event Date
                  </label>
                  <input
                    id="ev-date"
                    type="date"
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    className="w-full h-9 rounded-md border border-slate-300 px-3 text-sm font-mono"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="ev-org" className="block text-xs font-semibold text-slate-700 mb-1">
                  Organizer / Club
                </label>
                <input
                  id="ev-org"
                  type="text"
                  value={newOrganizer}
                  onChange={(e) => setNewOrganizer(e.target.value)}
                  className="w-full h-9 rounded-md border border-slate-300 px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="ev-desc" className="block text-xs font-semibold text-slate-700 mb-1">
                  Description
                </label>
                <textarea
                  id="ev-desc"
                  rows={2}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  className="w-full rounded-md border border-slate-300 p-2.5 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-md border border-slate-300 bg-white px-3.5 h-9 text-xs font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                aria-label="Publish campus event"
                className="rounded-md bg-blue-700 hover:bg-blue-800 px-4 h-9 text-xs font-medium text-white"
              >
                Publish Event
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
