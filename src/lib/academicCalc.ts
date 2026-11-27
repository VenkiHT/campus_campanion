import type { GpaCourseEntry, GpaGrade, TimetableDay, TimetableSlot } from '../types/campus';

/**
 * NHCE / VTU 10-point Autonomous Grading Scale
 */
export const NHCE_GRADE_POINTS: Record<GpaGrade, number> = {
  O: 10,
  'A+': 9,
  A: 8,
  'B+': 7,
  B: 6,
  C: 5,
  P: 4,
  F: 0,
};

export const GPA_GRADES: GpaGrade[] = ['O', 'A+', 'A', 'B+', 'B', 'C', 'P', 'F'];

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculateSgpa(courses: GpaCourseEntry[]): {
  sgpa: number;
  totalCredits: number;
  earnedPoints: number;
} {
  let totalCredits = 0;
  let earnedPoints = 0;

  for (const c of courses) {
    const credits = Number.isFinite(c.credits) && c.credits > 0 ? c.credits : 0;
    const pts = NHCE_GRADE_POINTS[c.grade] ?? 0;
    totalCredits += credits;
    earnedPoints += credits * pts;
  }

  return {
    sgpa: totalCredits > 0 ? round2(earnedPoints / totalCredits) : 0,
    totalCredits: round2(totalCredits),
    earnedPoints: round2(earnedPoints),
  };
}

export function calculateCumulativeCgpa(
  priorCredits: number,
  priorCgpa: number,
  courses: GpaCourseEntry[]
): {
  cgpa: number;
  cumulativeCredits: number;
} {
  const safePriorCredits = Number.isFinite(priorCredits) && priorCredits > 0 ? priorCredits : 0;
  const safePriorCgpa =
    Number.isFinite(priorCgpa) && priorCgpa >= 0 ? Math.min(10, priorCgpa) : 0;

  const { totalCredits, earnedPoints } = calculateSgpa(courses);
  const cumulativeCredits = safePriorCredits + totalCredits;
  if (cumulativeCredits <= 0) {
    return { cgpa: 0, cumulativeCredits: 0 };
  }

  const totalWeighted = safePriorCredits * safePriorCgpa + earnedPoints;
  return {
    cgpa: round2(totalWeighted / cumulativeCredits),
    cumulativeCredits: round2(cumulativeCredits),
  };
}

export function calculateProjectedGpa(
  priorCredits: number,
  priorCgpa: number,
  currentCourses: GpaCourseEntry[],
  projectedCourses: GpaCourseEntry[]
): {
  currentSgpa: number;
  currentCgpa: number;
  projectedSgpa: number;
  projectedCgpa: number;
  totalProjectedCredits: number;
  deltaCgpa: number;
} {
  const current = calculateSgpa(currentCourses);
  const currentCum = calculateCumulativeCgpa(priorCredits, priorCgpa, currentCourses);
  const projected = calculateSgpa(projectedCourses);
  const projectedCum = calculateCumulativeCgpa(
    currentCum.cumulativeCredits,
    currentCum.cgpa,
    projectedCourses
  );

  return {
    currentSgpa: current.sgpa,
    currentCgpa: currentCum.cgpa,
    projectedSgpa: projected.sgpa,
    projectedCgpa: projectedCum.cgpa,
    totalProjectedCredits: projectedCum.cumulativeCredits,
    deltaCgpa: round2(projectedCum.cgpa - currentCum.cgpa),
  };
}

export function requiredSgpaForTargetCgpa(
  currentCredits: number,
  currentCgpa: number,
  upcomingCredits: number,
  targetCgpa: number
): { requiredSgpa: number; achievable: boolean } {
  if (upcomingCredits <= 0) {
    return { requiredSgpa: 0, achievable: currentCgpa >= targetCgpa };
  }
  const neededPoints =
    targetCgpa * (currentCredits + upcomingCredits) - currentCgpa * currentCredits;
  const req = round2(neededPoints / upcomingCredits);
  return {
    requiredSgpa: Math.max(0, req),
    achievable: req <= 10,
  };
}

export function hasTimetableConflict(
  slots: TimetableSlot[],
  dayOfWeek: TimetableDay,
  startHour: number,
  durationHours: number,
  excludeId?: string
): TimetableSlot | null {
  const endHour = startHour + durationHours;
  return (
    slots.find(
      (s) =>
        s.id !== excludeId &&
        s.dayOfWeek === dayOfWeek &&
        startHour < s.startHour + s.durationHours &&
        endHour > s.startHour
    ) ?? null
  );
}
