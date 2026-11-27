import React, { useState } from 'react';
import { CalendarDays, Plus, Trash2 } from 'lucide-react';
import type { Subject, TimetableDay, TimetableSlot } from '../types/campus';

interface TimetableViewProps {
  subjects: Subject[];
  slots: TimetableSlot[];
  onAddSlot: (payload: {
    dayOfWeek: TimetableDay;
    startHour: number;
    durationHours: number;
    subjectId: string;
    subjectCode: string;
    subjectName: string;
    slotType: 'Theory' | 'Lab';
    room: string;
    faculty: string;
  }) => Promise<void>;
  onDeleteSlot: (slotId: string) => Promise<void>;
}

const DAYS: TimetableDay[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17];

function formatHour(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
}

export function TimetableView({
  subjects,
  slots,
  onAddSlot,
  onDeleteSlot,
}: TimetableViewProps) {
  const activeSubjects = subjects.filter((s) => s.active);
  const [dayOfWeek, setDayOfWeek] = useState<TimetableDay>('Mon');
  const [startHour, setStartHour] = useState('14');
  const [durationHours, setDurationHours] = useState('1');
  const [subjectId, setSubjectId] = useState(activeSubjects[0]?.id ?? '');
  const [slotType, setSlotType] = useState<'Theory' | 'Lab'>('Theory');
  const [room, setRoom] = useState('C-304');
  const [faculty, setFaculty] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const chosen = activeSubjects.find((s) => s.id === subjectId) ?? activeSubjects[0];
    if (!chosen) {
      setError('Select an active NHCE subject.');
      return;
    }
    setSubmitting(true);
    try {
      await onAddSlot({
        dayOfWeek,
        startHour: Number(startHour),
        durationHours: Number(durationHours),
        subjectId: chosen.id,
        subjectCode: chosen.code,
        subjectName: chosen.name,
        slotType,
        room: room.trim(),
        faculty: faculty.trim(),
      });
      setFaculty('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add timetable slot.');
    } finally {
      setSubmitting(false);
    }
  };

  const theoryHours = slots
    .filter((s) => s.slotType === 'Theory')
    .reduce((sum, s) => sum + s.durationHours, 0);
  const labHours = slots
    .filter((s) => s.slotType === 'Lab')
    .reduce((sum, s) => sum + s.durationHours, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-mono text-blue-700 font-semibold">
            <CalendarDays className="h-3.5 w-3.5" /> Weekly Academic Schedule
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 mt-1">
            Weekly Timetable Grid
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Block out weekly class timings for your active subjects with distinct Theory vs Lab visual differentiation.
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs font-mono tabular-nums shrink-0">
          <span className="text-blue-700 font-semibold">Theory: {theoryHours} hrs/wk</span>
          <span className="text-slate-300">·</span>
          <span className="text-emerald-700 font-semibold">Lab: {labHours} hrs/wk</span>
        </div>
      </div>

      {/* Add Timetable Slot Form */}
      <form
        onSubmit={handleAdd}
        className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
      >
        <h2 className="font-display text-sm font-semibold text-slate-900">
          Block Class Timing
        </h2>

        {error && (
          <div
            role="alert"
            className="rounded-md border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
          >
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2">
            <label htmlFor="tt-subject" className="block text-xs font-semibold text-slate-700 mb-1">
              Active Subject
            </label>
            <select
              id="tt-subject"
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="w-full h-10 rounded-md border border-slate-300 bg-white px-2.5 text-xs"
            >
              {activeSubjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} — {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="tt-day" className="block text-xs font-semibold text-slate-700 mb-1">
              Day
            </label>
            <select
              id="tt-day"
              value={dayOfWeek}
              onChange={(e) => setDayOfWeek(e.target.value as TimetableDay)}
              className="w-full h-10 rounded-md border border-slate-300 bg-white px-2.5 text-xs"
            >
              {DAYS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="tt-start" className="block text-xs font-semibold text-slate-700 mb-1">
              Start Time
            </label>
            <select
              id="tt-start"
              value={startHour}
              onChange={(e) => setStartHour(e.target.value)}
              className="w-full h-10 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-mono"
            >
              {HOURS.map((h) => (
                <option key={h} value={String(h)}>
                  {formatHour(h)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="tt-dur" className="block text-xs font-semibold text-slate-700 mb-1">
              Duration
            </label>
            <select
              id="tt-dur"
              value={durationHours}
              onChange={(e) => setDurationHours(e.target.value)}
              className="w-full h-10 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-mono"
            >
              <option value="1">1 Hour</option>
              <option value="2">2 Hours</option>
              <option value="3">3 Hours</option>
            </select>
          </div>

          <div>
            <label htmlFor="tt-type" className="block text-xs font-semibold text-slate-700 mb-1">
              Class Type
            </label>
            <select
              id="tt-type"
              value={slotType}
              onChange={(e) => setSlotType(e.target.value as 'Theory' | 'Lab')}
              className="w-full h-10 rounded-md border border-slate-300 bg-white px-2.5 text-xs"
            >
              <option value="Theory">Theory (Cobalt)</option>
              <option value="Lab">Lab (Emerald)</option>
            </select>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
            <div>
              <label htmlFor="tt-room" className="block text-xs font-semibold text-slate-700 mb-1">
                Room / Lab Hall
              </label>
              <input
                id="tt-room"
                type="text"
                value={room}
                onChange={(e) => setRoom(e.target.value)}
                placeholder="e.g., C-304 or CSE Lab 2"
                className="w-full h-9 rounded-md border border-slate-300 px-3 text-xs"
              />
            </div>
            <div>
              <label htmlFor="tt-faculty" className="block text-xs font-semibold text-slate-700 mb-1">
                Faculty (Optional)
              </label>
              <input
                id="tt-faculty"
                type="text"
                value={faculty}
                onChange={(e) => setFaculty(e.target.value)}
                placeholder="e.g., Prof. Ramesh Kulkarni"
                className="w-full h-9 rounded-md border border-slate-300 px-3 text-xs"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            aria-label="Add class block to weekly timetable"
            className="inline-flex items-center justify-center gap-1.5 rounded-md bg-blue-700 hover:bg-blue-800 disabled:opacity-50 px-4 h-9 text-xs font-medium text-white whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Class Block
          </button>
        </div>
      </form>

      {/* Visual Weekly Grid */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                <th className="w-20 px-3 py-2.5 text-left font-mono text-[11px] font-semibold text-slate-500 border-r border-slate-200">
                  Time
                </th>
                {DAYS.map((day) => (
                  <th
                    key={day}
                    className="px-3 py-2.5 text-left font-display text-xs font-semibold text-slate-900 border-r last:border-r-0 border-slate-200"
                  >
                    {day}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {HOURS.map((hour) => (
                <tr key={hour} className="align-top">
                  <td className="px-3 py-3 font-mono text-[11px] text-slate-500 tabular-nums border-r border-slate-200 bg-slate-50/40 whitespace-nowrap">
                    {formatHour(hour)}
                  </td>
                  {DAYS.map((day) => {
                    const startingSlot = slots.find(
                      (s) => s.dayOfWeek === day && s.startHour === hour
                    );
                    const coveredByEarlier = slots.some(
                      (s) =>
                        s.dayOfWeek === day &&
                        s.startHour < hour &&
                        s.startHour + s.durationHours > hour
                    );

                    if (coveredByEarlier) {
                      return null;
                    }

                    if (startingSlot) {
                      const isLab = startingSlot.slotType === 'Lab';
                      return (
                        <td
                          key={day}
                          rowSpan={startingSlot.durationHours}
                          className="p-1.5 border-r last:border-r-0 border-slate-200"
                        >
                          <div
                            className={`h-full rounded-md border p-2.5 flex flex-col justify-between gap-2 ${
                              isLab
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                                : 'bg-blue-50 border-blue-200 text-blue-950'
                            }`}
                          >
                            <div className="space-y-0.5">
                              <div className="flex items-start justify-between gap-1">
                                <span
                                  className={`font-mono text-[11px] font-semibold ${
                                    isLab ? 'text-emerald-800' : 'text-blue-800'
                                  }`}
                                >
                                  {startingSlot.subjectCode} · {startingSlot.slotType}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onDeleteSlot(startingSlot.id)}
                                  aria-label={`Remove ${startingSlot.subjectCode} on ${day} at ${formatHour(hour)}`}
                                  className="text-slate-400 hover:text-rose-700 p-0.5"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                              <div className="font-semibold text-xs leading-snug">
                                {startingSlot.subjectName}
                              </div>
                            </div>

                            <div className="text-[11px] text-slate-600 space-y-0.5">
                              <div className="font-mono tabular-nums">
                                {formatHour(startingSlot.startHour)}–
                                {formatHour(startingSlot.startHour + startingSlot.durationHours)}
                                {startingSlot.room ? ` · ${startingSlot.room}` : ''}
                              </div>
                              {startingSlot.faculty && (
                                <div className="truncate">{startingSlot.faculty}</div>
                              )}
                            </div>
                          </div>
                        </td>
                      );
                    }

                    return (
                      <td
                        key={day}
                        className="h-14 p-1.5 border-r last:border-r-0 border-slate-200 text-slate-300"
                      />
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
