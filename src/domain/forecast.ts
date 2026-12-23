import { addDays, diffDays, timeToMinutes } from './dates';
import { computeOverallStats, computeStatsFromCounts, computeSubjectStats, targetToBasisPoints } from './math';
import { getEffectiveEntries, resolveDayClasses } from './schedule';
import type { AppState, AttendanceStats, ResolvedDayClass, Semester, Subject } from './types';

export interface NextClassHint {
  date: string;
  startTime: string;
  endTime: string;
  room?: string;
  units: number;
}

export interface SemesterForecast {
  remainingUnits: number;
  remainingSessions: number;
  nextClass: NextClassHint | null;
  /** Max attendance % reachable if every remaining scheduled unit is attended. */
  maxPossiblePercent: number | null;
  /** False when even attending every remaining scheduled unit finishes below target. */
  salvageable: boolean;
  /** Minimum units to attend out of remainingUnits to finish >= target. Null if not salvageable. */
  minAttendNeeded: number | null;
  /** Max units that can still be skipped among remainingUnits while finishing >= target. */
  canSkipRemaining: number | null;
  /** True when semester end date has already passed or no future slots exist. */
  hasRemaining: boolean;
}

const BP_SCALE = 10_000;
const MAX_FORECAST_DAYS = 240;

/**
 * Projects remaining scheduled classes for a subject from today through semester.endDate,
 * skipping holiday dates and already-logged slots.
 */
export function computeSubjectForecast(
  state: AppState,
  semester: Semester,
  subject: Subject,
  stats: AttendanceStats,
  refToday: string,
): SemesterForecast {
  const start = refToday > subject.startDate ? refToday : subject.startDate;
  if (subject.archived || start > semester.endDate) {
    return {
      remainingUnits: 0,
      remainingSessions: 0,
      nextClass: null,
      maxPossiblePercent: stats.percent,
      salvageable: stats.tier !== 'below',
      minAttendNeeded: stats.tier === 'below' ? null : 0,
      canSkipRemaining: 0,
      hasRemaining: false,
    };
  }

  const totalDays = Math.min(MAX_FORECAST_DAYS, diffDays(start, semester.endDate));
  let remainingUnits = 0;
  let remainingSessions = 0;
  let nextClass: NextClassHint | null = null;

  for (let i = 0; i <= totalDays; i++) {
    const date = addDays(start, i);
    if (semester.holidays[date]) continue;
    const classes = resolveDayClasses(state, semester.id, date);
    for (const c of classes) {
      if (c.subjectId !== subject.id) continue;
      // Only count unmarked future/today slots; already-logged marks are already inside stats
      if (c.status !== 'unmarked') continue;
      const u = Math.max(1, Math.round(c.units || 1));
      remainingUnits += u;
      remainingSessions += 1;
      if (!nextClass) {
        nextClass = {
          date,
          startTime: c.startTime,
          endTime: c.endTime,
          room: c.room,
          units: u,
        };
      }
    }
  }

  if (remainingUnits === 0) {
    return {
      remainingUnits: 0,
      remainingSessions: 0,
      nextClass: null,
      maxPossiblePercent: stats.percent,
      salvageable: stats.tier !== 'below',
      minAttendNeeded: stats.tier === 'below' ? null : 0,
      canSkipRemaining: 0,
      hasRemaining: false,
    };
  }

  const finalHeld = stats.held + remainingUnits;
  const maxAttended = stats.attended + remainingUnits;
  const maxPossiblePercent = (maxAttended / finalHeld) * 100;
  const bp = targetToBasisPoints(stats.targetPercent);

  if (maxAttended * BP_SCALE < bp * finalHeld) {
    return {
      remainingUnits,
      remainingSessions,
      nextClass,
      maxPossiblePercent,
      salvageable: false,
      minAttendNeeded: null,
      canSkipRemaining: 0,
      hasRemaining: true,
    };
  }

  // Find smallest integer m in [0, remainingUnits] such that (attended + m) * 10000 >= bp * finalHeld
  const neededRaw = bp * finalHeld - stats.attended * BP_SCALE;
  const minAttendNeeded = neededRaw <= 0 ? 0 : Math.floor((neededRaw + BP_SCALE - 1) / BP_SCALE);
  const canSkipRemaining = Math.max(0, remainingUnits - minAttendNeeded);

  return {
    remainingUnits,
    remainingSessions,
    nextClass,
    maxPossiblePercent,
    salvageable: true,
    minAttendNeeded,
    canSkipRemaining,
    hasRemaining: true,
  };
}

export interface LeaveImpactRow {
  subject: Subject;
  missedUnits: number;
  sessionsCount: number;
  before: AttendanceStats;
  after: AttendanceStats;
  dropsBelowTarget: boolean;
  turnsCaution: boolean;
}

export interface LeavePlanResult {
  startDate: string;
  endDate: string;
  totalDays: number;
  instructionalDays: number;
  holidayDays: number;
  totalUnits: number;
  totalSessions: number;
  rows: LeaveImpactRow[];
  overallBefore: AttendanceStats;
  overallAfter: AttendanceStats;
  items: ResolvedDayClass[];
}

const MAX_LEAVE_RANGE_DAYS = 60;

/**
 * Simulates skipping/taking leave across [startDate, endDate] using the actual
 * recurring timetable, skipping holidays and already-cancelled classes.
 */
export function simulateLeaveRange(
  state: AppState,
  semester: Semester,
  startDate: string,
  endDate: string,
): LeavePlanResult {
  const safeStart = startDate <= endDate ? startDate : endDate;
  const rawEnd = startDate <= endDate ? endDate : startDate;
  const span = Math.min(MAX_LEAVE_RANGE_DAYS - 1, Math.max(0, diffDays(safeStart, rawEnd)));
  const safeEnd = addDays(safeStart, span);

  const items: ResolvedDayClass[] = [];
  const bySubject = new Map<string, { units: number; sessions: number }>();
  let holidayDays = 0;
  let instructionalDays = 0;

  for (let i = 0; i <= span; i++) {
    const date = addDays(safeStart, i);
    if (semester.holidays[date]) {
      holidayDays++;
      continue;
    }
    const dayClasses = resolveDayClasses(state, semester.id, date).filter(
      (c) => c.status !== 'cancelled' && c.status !== 'absent' && c.status !== 'duty' && c.status !== 'present',
    );
    if (dayClasses.length > 0) instructionalDays++;
    for (const c of dayClasses) {
      items.push(c);
      const u = Math.max(1, Math.round(c.units || 1));
      const curr = bySubject.get(c.subjectId) ?? { units: 0, sessions: 0 };
      curr.units += u;
      curr.sessions += 1;
      bySubject.set(c.subjectId, curr);
    }
  }

  const allEntries = getEffectiveEntries(state, semester, safeStart);
  const activeSubjects = Object.values(state.subjects).filter(
    (s) => s.semesterId === semester.id && !s.archived,
  );
  const overallBefore = computeOverallStats(
    activeSubjects,
    allEntries,
    semester.id,
    semester.defaultTargetPercent,
    state.settings.dutyPolicy,
  );

  let totalUnits = 0;
  const rows: LeaveImpactRow[] = [];

  for (const [subjectId, delta] of bySubject.entries()) {
    const subject = state.subjects[subjectId];
    if (!subject) continue;
    totalUnits += delta.units;
    const before = computeSubjectStats(
      subject,
      allEntries,
      semester.defaultTargetPercent,
      state.settings.dutyPolicy,
    );
    const after = computeStatsFromCounts({
      attended: before.attended,
      held: before.held + delta.units,
      targetPercent: before.targetPercent,
      presentUnits: before.presentUnits,
      absentUnits: before.absentUnits + delta.units,
      cancelledUnits: before.cancelledUnits,
      dutyUnits: before.dutyUnits,
    });
    rows.push({
      subject,
      missedUnits: delta.units,
      sessionsCount: delta.sessions,
      before,
      after,
      dropsBelowTarget: before.tier !== 'below' && after.tier === 'below',
      turnsCaution: before.tier === 'safe' && after.tier === 'caution',
    });
  }

  rows.sort((a, b) => {
    if (a.dropsBelowTarget !== b.dropsBelowTarget) return a.dropsBelowTarget ? -1 : 1;
    if (a.after.tier === 'below' && b.after.tier !== 'below') return -1;
    if (b.after.tier === 'below' && a.after.tier !== 'below') return 1;
    return (a.after.percent ?? 100) - (b.after.percent ?? 100);
  });

  const overallAfter = computeStatsFromCounts({
    attended: overallBefore.attended,
    held: overallBefore.held + totalUnits,
    targetPercent: overallBefore.targetPercent,
    presentUnits: overallBefore.presentUnits,
    absentUnits: overallBefore.absentUnits + totalUnits,
    cancelledUnits: overallBefore.cancelledUnits,
    dutyUnits: overallBefore.dutyUnits,
  });

  return {
    startDate: safeStart,
    endDate: safeEnd,
    totalDays: span + 1,
    instructionalDays,
    holidayDays,
    totalUnits,
    totalSessions: items.length,
    rows,
    overallBefore,
    overallAfter,
    items,
  };
}

/**
 * Returns the live status of a scheduled class relative to current local time.
 */
export function getLiveSlotBadge(
  slotDate: string,
  startTime: string,
  endTime: string,
  now: Date = new Date(),
  todayIsoStr: string,
): 'now' | 'next' | null {
  if (slotDate !== todayIsoStr) return null;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const startMin = timeToMinutes(startTime);
  const endMin = timeToMinutes(endTime);
  if (nowMin >= startMin && nowMin < endMin) return 'now';
  if (startMin > nowMin && startMin - nowMin <= 120) return 'next';
  return null;
}

export const SUBJECT_STARTER_PACKS: Array<{
  id: string;
  label: string;
  subjects: Array<{ name: string; code: string; category: 'lecture' | 'lab' | 'tutorial' | 'elective'; defaultUnits?: number }>;
}> = [
  {
    id: 'cs',
    label: 'CS / Software Eng',
    subjects: [
      { name: 'Data Structures', code: 'CS201', category: 'lecture' },
      { name: 'Operating Systems', code: 'CS204', category: 'lecture' },
      { name: 'Database Systems', code: 'CS206', category: 'lecture' },
      { name: 'Computer Networks', code: 'CS208', category: 'lecture' },
      { name: 'Algorithms Lab', code: 'CS209L', category: 'lab', defaultUnits: 2 },
    ],
  },
  {
    id: 'ece',
    label: 'ECE / Electrical',
    subjects: [
      { name: 'Signals & Systems', code: 'EC201', category: 'lecture' },
      { name: 'Analog Circuits', code: 'EC203', category: 'lecture' },
      { name: 'Digital Logic', code: 'EC205', category: 'lecture' },
      { name: 'Control Systems', code: 'EC207', category: 'lecture' },
      { name: 'Circuits Lab', code: 'EC209L', category: 'lab', defaultUnits: 2 },
    ],
  },
  {
    id: 'biz',
    label: 'Commerce / BBA',
    subjects: [
      { name: 'Financial Accounting', code: 'BM101', category: 'lecture' },
      { name: 'Microeconomics', code: 'BM103', category: 'lecture' },
      { name: 'Business Statistics', code: 'BM105', category: 'tutorial' },
      { name: 'Marketing Management', code: 'BM107', category: 'lecture' },
      { name: 'Corporate Law', code: 'BM109', category: 'elective' },
    ],
  },
  {
    id: 'sci',
    label: 'Sciences / Pre-Med',
    subjects: [
      { name: 'Organic Chemistry', code: 'CH201', category: 'lecture' },
      { name: 'Cell Biology', code: 'BI202', category: 'lecture' },
      { name: 'Linear Algebra', code: 'MA201', category: 'tutorial' },
      { name: 'Physics Mechanics', code: 'PH203', category: 'lecture' },
      { name: 'Chemistry Lab', code: 'CH205L', category: 'lab', defaultUnits: 2 },
    ],
  },
];
