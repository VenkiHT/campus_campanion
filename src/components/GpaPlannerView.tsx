import React, { useMemo, useState } from 'react';
import { Calculator, Plus, Save, Trash2, TrendingUp } from 'lucide-react';
import type { GpaCourseEntry, GpaGrade, GpaPlanState } from '../types/campus';
import {
  calculateProjectedGpa,
  calculateSgpa,
  GPA_GRADES,
  NHCE_GRADE_POINTS,
  requiredSgpaForTargetCgpa,
} from '../lib/academicCalc';

interface GpaPlannerViewProps {
  gpaPlan: GpaPlanState;
  compactDensity: boolean;
  onSavePlan: (plan: GpaPlanState) => Promise<void>;
}

export function GpaPlannerView({
  gpaPlan,
  compactDensity,
  onSavePlan,
}: GpaPlannerViewProps) {
  const [priorCredits, setPriorCredits] = useState(String(gpaPlan.priorCredits));
  const [priorCgpa, setPriorCgpa] = useState(String(gpaPlan.priorCgpa));
  const [currentCourses, setCurrentCourses] = useState<GpaCourseEntry[]>(gpaPlan.currentCourses);
  const [projectedCourses, setProjectedCourses] = useState<GpaCourseEntry[]>(
    gpaPlan.projectedCourses
  );
  const [targetCgpa, setTargetCgpa] = useState('9.00');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const priorCredNum = Math.max(0, Number(priorCredits) || 0);
  const priorCgpaNum = Math.max(0, Math.min(10, Number(priorCgpa) || 0));

  const metrics = useMemo(
    () => calculateProjectedGpa(priorCredNum, priorCgpaNum, currentCourses, projectedCourses),
    [priorCredNum, priorCgpaNum, currentCourses, projectedCourses]
  );

  const currentCreditsSummary = useMemo(() => calculateSgpa(currentCourses), [currentCourses]);
  const projectedCreditsSummary = useMemo(
    () => calculateSgpa(projectedCourses),
    [projectedCourses]
  );

  const targetAnalysis = useMemo(() => {
    const t = Math.max(0, Math.min(10, Number(targetCgpa) || 0));
    const currentTotalCreds = priorCredNum + currentCreditsSummary.totalCredits;
    return requiredSgpaForTargetCgpa(
      currentTotalCreds,
      metrics.currentCgpa,
      projectedCreditsSummary.totalCredits,
      t
    );
  }, [
    targetCgpa,
    priorCredNum,
    currentCreditsSummary.totalCredits,
    metrics.currentCgpa,
    projectedCreditsSummary.totalCredits,
  ]);

  const updateCourse = (
    listType: 'current' | 'projected',
    id: string,
    patch: Partial<GpaCourseEntry>
  ) => {
    setSavedNotice(null);
    const updater = (prev: GpaCourseEntry[]) =>
      prev.map((c) => (c.id === id ? { ...c, ...patch } : c));
    if (listType === 'current') setCurrentCourses(updater);
    else setProjectedCourses(updater);
  };

  const addCourse = (listType: 'current' | 'projected') => {
    setSavedNotice(null);
    const entry: GpaCourseEntry = {
      id: `${listType}-${Date.now().toString(36)}`,
      subjectCode: listType === 'current' ? '22CSE3X' : '22CSE4X',
      subjectName: 'New Engineering Subject',
      credits: 3,
      grade: 'A',
    };
    if (listType === 'current') setCurrentCourses((prev) => [...prev, entry]);
    else setProjectedCourses((prev) => [...prev, entry]);
  };

  const removeCourse = (listType: 'current' | 'projected', id: string) => {
    setSavedNotice(null);
    if (listType === 'current') {
      setCurrentCourses((prev) => prev.filter((c) => c.id !== id));
    } else {
      setProjectedCourses((prev) => prev.filter((c) => c.id !== id));
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setSavedNotice(null);
    try {
      await onSavePlan({
        priorCredits: priorCredNum,
        priorCgpa: priorCgpaNum,
        currentCourses,
        projectedCourses,
      });
      setSavedNotice('GPA plan & projection saved to your account.');
    } finally {
      setSaving(false);
    }
  };

  const pad = compactDensity ? 'p-4' : 'p-5';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-mono text-blue-700 font-semibold">
            <Calculator className="h-3.5 w-3.5" /> Credit-Weighted NHCE 10-Point Scale
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 mt-1">
            SGPA / CGPA Calculator &amp; Future Simulator
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Input current semester grades per subject to compute SGPA/CGPA and simulate how expected upcoming grades affect your cumulative standing.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          aria-label="Save GPA plan to account"
          className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 hover:bg-blue-800 disabled:opacity-50 px-4 h-10 text-sm font-medium text-white whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Saving…' : 'Save Projection'}
        </button>
      </div>

      {savedNotice && (
        <div
          role="status"
          className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800"
        >
          {savedNotice}
        </div>
      )}

      {/* 4-cell KPI strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y lg:divide-y-0 divide-x divide-slate-200">
        <div className={pad}>
          <div className="text-xs font-medium text-slate-500">Current SGPA</div>
          <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
            {metrics.currentSgpa.toFixed(2)}
          </div>
          <div className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
            {currentCreditsSummary.totalCredits} active credits
          </div>
        </div>

        <div className={pad}>
          <div className="text-xs font-medium text-slate-500">Current CGPA</div>
          <div className="font-mono text-2xl font-semibold text-blue-700 tabular-nums mt-1">
            {metrics.currentCgpa.toFixed(2)}
          </div>
          <div className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
            {priorCredNum + currentCreditsSummary.totalCredits} cumulative credits
          </div>
        </div>

        <div className={pad}>
          <div className="text-xs font-medium text-slate-500">Simulated Next SGPA</div>
          <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
            {metrics.projectedSgpa.toFixed(2)}
          </div>
          <div className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
            {projectedCreditsSummary.totalCredits} upcoming credits
          </div>
        </div>

        <div className={pad}>
          <div className="text-xs font-medium text-slate-500">Projected CGPA</div>
          <div className="font-mono text-2xl font-semibold text-emerald-700 tabular-nums mt-1">
            {metrics.projectedCgpa.toFixed(2)}
          </div>
          <div
            className={`text-xs mt-1 font-mono tabular-nums font-medium ${
              metrics.deltaCgpa >= 0 ? 'text-emerald-700' : 'text-amber-700'
            }`}
          >
            {metrics.deltaCgpa >= 0 ? '+' : ''}
            {metrics.deltaCgpa.toFixed(2)} vs current CGPA
          </div>
        </div>
      </section>

      {/* Prior Semesters & Target CGPA Feasibility */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Previous Semesters Baseline
          </h2>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="prior-credits" className="block text-xs font-semibold text-slate-700 mb-1">
                Prior Earned Credits
              </label>
              <input
                id="prior-credits"
                type="number"
                min={0}
                max={240}
                step={1}
                value={priorCredits}
                onChange={(e) => setPriorCredits(e.target.value)}
                className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="prior-cgpa" className="block text-xs font-semibold text-slate-700 mb-1">
                Prior CGPA (0–10)
              </label>
              <input
                id="prior-cgpa"
                type="number"
                min={0}
                max={10}
                step={0.01}
                value={priorCgpa}
                onChange={(e) => setPriorCgpa(e.target.value)}
                className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm font-mono tabular-nums"
              />
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-blue-700" />
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Target CGPA Goal Check
            </h2>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="w-36 shrink-0">
              <label htmlFor="target-cgpa" className="block text-xs font-semibold text-slate-700 mb-1">
                Target CGPA
              </label>
              <input
                id="target-cgpa"
                type="number"
                min={0}
                max={10}
                step={0.05}
                value={targetCgpa}
                onChange={(e) => setTargetCgpa(e.target.value)}
                className="w-full h-10 rounded-md border border-slate-300 px-3 text-sm font-mono tabular-nums"
              />
            </div>
            <div className="text-xs text-slate-700 pt-2 sm:pt-4">
              {targetAnalysis.achievable ? (
                <span>
                  Requires an upcoming SGPA of{' '}
                  <strong className="font-mono text-emerald-700 tabular-nums">
                    {targetAnalysis.requiredSgpa.toFixed(2)}
                  </strong>{' '}
                  across your next {projectedCreditsSummary.totalCredits} credits.
                </span>
              ) : (
                <span className="text-amber-700 font-medium">
                  Target requires {targetAnalysis.requiredSgpa.toFixed(2)} SGPA (&gt; 10.00 max) in one semester — spread across 2+ semesters.
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Current Semester Subjects Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Current Semester Subjects ({currentCourses.length})
            </h2>
            <p className="text-xs text-slate-500">
              Grade scale: O=10 · A+=9 · A=8 · B+=7 · B=6 · C=5 · P=4 · F=0
            </p>
          </div>
          <button
            type="button"
            onClick={() => addCourse('current')}
            aria-label="Add current semester subject"
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white hover:bg-slate-50 px-3 h-9 text-xs font-medium text-slate-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" /> Add Subject
          </button>
        </div>

        <div className="divide-y divide-slate-200">
          {currentCourses.map((course) => (
            <div
              key={course.id}
              className="p-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
            >
              <input
                type="text"
                value={course.subjectCode}
                onChange={(e) =>
                  updateCourse('current', course.id, { subjectCode: e.target.value.toUpperCase() })
                }
                aria-label={`Subject code for ${course.subjectName}`}
                className="sm:col-span-2 h-9 rounded-md border border-slate-300 px-2.5 text-xs font-mono"
              />
              <input
                type="text"
                value={course.subjectName}
                onChange={(e) =>
                  updateCourse('current', course.id, { subjectName: e.target.value })
                }
                aria-label={`Subject name for ${course.subjectCode}`}
                className="sm:col-span-5 h-9 rounded-md border border-slate-300 px-2.5 text-xs"
              />
              <div className="sm:col-span-2 flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={6}
                  value={course.credits}
                  onChange={(e) =>
                    updateCourse('current', course.id, {
                      credits: Math.max(1, Math.min(6, Number(e.target.value) || 1)),
                    })
                  }
                  aria-label={`Credits for ${course.subjectCode}`}
                  className="w-16 h-9 rounded-md border border-slate-300 px-2 text-xs font-mono tabular-nums"
                />
                <span className="text-xs text-slate-500">cr</span>
              </div>
              <select
                value={course.grade}
                onChange={(e) =>
                  updateCourse('current', course.id, { grade: e.target.value as GpaGrade })
                }
                aria-label={`Grade for ${course.subjectCode}`}
                className="sm:col-span-2 h-9 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-mono"
              >
                {GPA_GRADES.map((g) => (
                  <option key={g} value={g}>
                    {g} ({NHCE_GRADE_POINTS[g]})
                  </option>
                ))}
              </select>
              <div className="sm:col-span-1 flex justify-end">
                <button
                  type="button"
                  onClick={() => removeCourse('current', course.id)}
                  aria-label={`Remove ${course.subjectCode}`}
                  className="flex h-9 w-9 items-center justify-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Future Semester Simulator */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50/70">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Future Semester GPA Simulator ({projectedCourses.length})
            </h2>
            <p className="text-xs text-slate-500">
              Adjust expected grades below to simulate your next-semester SGPA and cumulative CGPA trajectory.
            </p>
          </div>
          <button
            type="button"
            onClick={() => addCourse('projected')}
            aria-label="Add simulated future subject"
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white hover:bg-slate-50 px-3 h-9 text-xs font-medium text-slate-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" /> Add Expected Subject
          </button>
        </div>

        <div className="divide-y divide-slate-200">
          {projectedCourses.map((course) => (
            <div
              key={course.id}
              className="p-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
            >
              <input
                type="text"
                value={course.subjectCode}
                onChange={(e) =>
                  updateCourse('projected', course.id, {
                    subjectCode: e.target.value.toUpperCase(),
                  })
                }
                aria-label={`Projected subject code ${course.subjectCode}`}
                className="sm:col-span-2 h-9 rounded-md border border-slate-300 px-2.5 text-xs font-mono"
              />
              <input
                type="text"
                value={course.subjectName}
                onChange={(e) =>
                  updateCourse('projected', course.id, { subjectName: e.target.value })
                }
                aria-label={`Projected subject name ${course.subjectCode}`}
                className="sm:col-span-5 h-9 rounded-md border border-slate-300 px-2.5 text-xs"
              />
              <div className="sm:col-span-2 flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={6}
                  value={course.credits}
                  onChange={(e) =>
                    updateCourse('projected', course.id, {
                      credits: Math.max(1, Math.min(6, Number(e.target.value) || 1)),
                    })
                  }
                  aria-label={`Projected credits ${course.subjectCode}`}
                  className="w-16 h-9 rounded-md border border-slate-300 px-2 text-xs font-mono tabular-nums"
                />
                <span className="text-xs text-slate-500">cr</span>
              </div>
              <select
                value={course.grade}
                onChange={(e) =>
                  updateCourse('projected', course.id, { grade: e.target.value as GpaGrade })
                }
                aria-label={`Expected grade for ${course.subjectCode}`}
                className="sm:col-span-2 h-9 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-mono"
              >
                {GPA_GRADES.map((g) => (
                  <option key={g} value={g}>
                    {g} ({NHCE_GRADE_POINTS[g]})
                  </option>
                ))}
              </select>
              <div className="sm:col-span-1 flex justify-end">
                <button
                  type="button"
                  onClick={() => removeCourse('projected', course.id)}
                  aria-label={`Remove simulated ${course.subjectCode}`}
                  className="flex h-9 w-9 items-center justify-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
