import {
  addDays,
  diffDays,
  getDayOfWeek,
  timeToMinutes,
  WEEKDAY_SHORT,
} from './dates';
import type {
  AppState,
  AttendanceEntry,
  DayOfWeek,
  DutyLeavePolicy,
  ResolvedDayClass,
  Semester,
  TimetableSlot,
} from './types';

export function scheduledEntryKey(semesterId: string, date: string, slotId: string): string {
  return `sched:${semesterId}:${date}:${slotId}`;
}

export function getActiveSemester(state: AppState): Semester {
  return (
    state.semesters.find((s) => s.id === state.activeSemesterId) ??
    state.semesters[0]!
  );
}

export function isSlotActiveOnDate(
  slot: TimetableSlot,
  date: string,
  overrideWeekday?: DayOfWeek,
): boolean {
  const effectiveDow = overrideWeekday ?? getDayOfWeek(date);
  if (slot.dayOfWeek !== effectiveDow) return false;
  if (slot.effectiveFrom && date < slot.effectiveFrom) return false;
  if (slot.effectiveUntil && date > slot.effectiveUntil) return false;
  return true;
}

/**
 * Resolves the exact list of classes shown on a given date:
 * - recurring timetable slots active on that weekday (respecting make-up day overrides)
 * - overlaid with saved attendance entries (marks, cancellations, substitutions)
 * - plus any extra classes logged for that date
 * - in Auto-Present mode, unmarked non-holiday scheduled slots on/before refToday implicitly count as Present
 * Sorted chronologically by start time, then subject name.
 */
export function resolveDayClasses(
  state: AppState,
  semesterId: string,
  date: string,
  refToday?: string,
): ResolvedDayClass[] {
  const results: ResolvedDayClass[] = [];
  const semester = state.semesters.find((s) => s.id === semesterId);
  const overrideWeekday = semester?.dayOverrides?.[date];
  const isHoliday = Boolean(semester?.holidays[date]);
  const autoPresentEnabled =
    state.settings.trackingMode === 'auto_present' && !isHoliday && Boolean(refToday && date <= refToday);

  const slots = Object.values(state.slots).filter((s) => s.semesterId === semesterId);
  const semesterEntries = Object.values(state.entries).filter(
    (e) => e.semesterId === semesterId && e.date === date,
  );
  const entryBySlot = new Map<string, AttendanceEntry>();
  const extraEntries: AttendanceEntry[] = [];

  for (const entry of semesterEntries) {
    if (entry.kind === 'scheduled' && entry.slotId) {
      entryBySlot.set(entry.slotId, entry);
    } else if (entry.kind === 'extra') {
      extraEntries.push(entry);
    }
  }

  for (const slot of slots) {
    if (!isSlotActiveOnDate(slot, date, overrideWeekday)) continue;
    const entry = entryBySlot.get(slot.id);
    entryBySlot.delete(slot.id);
    const originalSubject = state.subjects[slot.subjectId];
    const effectiveSubjectId = entry?.subjectId ?? slot.subjectId;
    const effectiveSubject = state.subjects[effectiveSubjectId];
    if (!effectiveSubject) continue;
    // Skip archived subjects on unmarked scheduled slots, and skip days before subject startDate unless already logged
    if (!entry) {
      if (originalSubject?.archived) continue;
      if (originalSubject && date < originalSubject.startDate) continue;
    }

    const rawStatus = entry?.status ?? 'unmarked';
    const isAutoPresent = autoPresentEnabled && rawStatus === 'unmarked';

    results.push({
      key: scheduledEntryKey(semesterId, date, slot.id),
      kind: 'scheduled',
      date,
      slotId: slot.id,
      entryId: entry?.id,
      subjectId: effectiveSubjectId,
      originalSubjectId: slot.subjectId,
      isSubstituted: Boolean(entry && entry.subjectId !== slot.subjectId),
      startTime: entry?.startTime ?? slot.startTime,
      endTime: entry?.endTime ?? slot.endTime,
      room: entry?.room ?? slot.room ?? effectiveSubject.defaultRoom,
      units: entry?.units ?? slot.units,
      status: isAutoPresent ? 'present' : rawStatus,
      leaveKind: entry?.leaveKind,
      isAutoPresent,
      followedWeekday: overrideWeekday,
      note: entry?.note,
    });
  }

  // Any historical scheduled entries whose slot was later edited/deleted still show up accurately
  for (const entry of entryBySlot.values()) {
    const subj = state.subjects[entry.subjectId];
    if (!subj) continue;
    results.push({
      key: entry.id,
      kind: 'scheduled',
      date,
      slotId: entry.slotId,
      entryId: entry.id,
      subjectId: entry.subjectId,
      originalSubjectId: entry.substitutedFromSubjectId ?? entry.subjectId,
      isSubstituted: Boolean(
        entry.substitutedFromSubjectId && entry.substitutedFromSubjectId !== entry.subjectId,
      ),
      startTime: entry.startTime ?? '09:00',
      endTime: entry.endTime ?? '10:00',
      room: entry.room ?? subj.defaultRoom,
      units: entry.units,
      status: entry.status,
      leaveKind: entry.leaveKind,
      note: entry.note,
    });
  }

  for (const entry of extraEntries) {
    const subj = state.subjects[entry.subjectId];
    if (!subj) continue;
    results.push({
      key: entry.id,
      kind: 'extra',
      date,
      entryId: entry.id,
      subjectId: entry.subjectId,
      originalSubjectId: entry.subjectId,
      isSubstituted: false,
      startTime: entry.startTime ?? '17:00',
      endTime: entry.endTime ?? '18:00',
      room: entry.room ?? subj.defaultRoom,
      units: entry.units,
      status: entry.status,
      leaveKind: entry.leaveKind,
      note: entry.note,
    });
  }

  results.sort((a, b) => {
    const diff = timeToMinutes(a.startTime) - timeToMinutes(b.startTime);
    if (diff !== 0) return diff;
    const nameA = state.subjects[a.subjectId]?.name ?? '';
    const nameB = state.subjects[b.subjectId]?.name ?? '';
    return nameA.localeCompare(nameB);
  });

  return results;
}

/**
 * Returns all attendance entries including implicit Auto-Present entries for past/today
 * unmarked scheduled slots when trackingMode === 'auto_present'.
 * Keeps Today, Subjects, Calendar, Insights, and Forecast 100% consistent.
 */
export function getEffectiveEntries(
  state: AppState,
  semester: Semester,
  refToday: string,
): AttendanceEntry[] {
  const base = Object.values(state.entries);
  if (state.settings.trackingMode !== 'auto_present') return base;

  const end = semester.endDate < refToday ? semester.endDate : refToday;
  if (semester.startDate > end) return base;
  const days = Math.min(240, diffDays(semester.startDate, end));
  const virtuals: AttendanceEntry[] = [];

  for (let i = 0; i <= days; i++) {
    const date = addDays(semester.startDate, i);
    if (semester.holidays[date]) continue;
    const classes = resolveDayClasses(state, semester.id, date, refToday);
    for (const c of classes) {
      if (c.isAutoPresent) {
        virtuals.push({
          id: `auto:${c.key}`,
          semesterId: semester.id,
          date,
          kind: 'scheduled',
          slotId: c.slotId,
          subjectId: c.subjectId,
          startTime: c.startTime,
          endTime: c.endTime,
          room: c.room,
          units: c.units,
          status: 'present',
          updatedAt: '',
        });
      }
    }
  }

  return virtuals.length > 0 ? [...base, ...virtuals] : base;
}

export interface UnmarkedBacklog {
  totalSlots: number;
  dates: string[];
}

/**
 * Finds earlier days in the active semester (up to yesterday, capped at 90 days back)
 * that are not marked as holidays and have at least one unmarked scheduled class.
 */
export function findUnmarkedBacklog(
  state: AppState,
  semester: Semester,
  todayIso: string,
): UnmarkedBacklog {
  if (state.settings.trackingMode === 'auto_present') {
    return { totalSlots: 0, dates: [] };
  }
  const yesterday = addDays(todayIso, -1);
  if (yesterday < semester.startDate) return { totalSlots: 0, dates: [] };
  const capStart = addDays(todayIso, -90);
  const start = semester.startDate > capStart ? semester.startDate : capStart;
  const end = semester.endDate < yesterday ? semester.endDate : yesterday;
  if (start > end) return { totalSlots: 0, dates: [] };

  const days = diffDays(start, end);
  const dates: string[] = [];
  let totalSlots = 0;

  for (let i = 0; i <= days; i++) {
    const d = addDays(start, i);
    if (semester.holidays[d]) continue;
    const classes = resolveDayClasses(state, semester.id, d);
    const unmarked = classes.filter((c) => c.status === 'unmarked').length;
    if (unmarked > 0) {
      dates.push(d);
      totalSlots += unmarked;
    }
  }

  return { totalSlots, dates };
}

export interface SlotConflict {
  slotAId: string;
  slotBId: string;
  dayOfWeek: DayOfWeek;
}

export function detectTimetableConflicts(slots: TimetableSlot[]): SlotConflict[] {
  const byDay = new Map<DayOfWeek, TimetableSlot[]>();
  for (const s of slots) {
    const list = byDay.get(s.dayOfWeek) ?? [];
    list.push(s);
    byDay.set(s.dayOfWeek, list);
  }
  const conflicts: SlotConflict[] = [];
  for (const [day, list] of byDay.entries()) {
    const sorted = [...list].sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
    for (let i = 0; i < sorted.length; i++) {
      const a = sorted[i]!;
      const aStart = timeToMinutes(a.startTime);
      const aEnd = timeToMinutes(a.endTime);
      for (let j = i + 1; j < sorted.length; j++) {
        const b = sorted[j]!;
        const bStart = timeToMinutes(b.startTime);
        if (bStart < aEnd && aStart < timeToMinutes(b.endTime)) {
          conflicts.push({ slotAId: a.id, slotBId: b.id, dayOfWeek: day });
        }
      }
    }
  }
  return conflicts;
}

export interface DaySummary {
  date: string;
  isHoliday: boolean;
  holidayLabel?: string;
  present: number;
  absent: number;
  cancelled: number;
  duty: number;
  unmarked: number;
  extra: number;
  totalLogged: number;
  tone: 'empty' | 'holiday' | 'all-present' | 'mixed' | 'all-absent' | 'cancelled' | 'duty';
}

export function summarizeDay(
  state: AppState,
  semester: Semester,
  date: string,
  subjectIdFilter?: string,
  refToday?: string,
): DaySummary {
  const holidayLabel = semester.holidays[date];
  const isHoliday = Boolean(holidayLabel);
  const classes = resolveDayClasses(state, semester.id, date, refToday).filter(
    (c) => !subjectIdFilter || c.subjectId === subjectIdFilter,
  );

  let present = 0;
  let absent = 0;
  let cancelled = 0;
  let duty = 0;
  let unmarked = 0;
  let extra = 0;

  for (const c of classes) {
    if (c.kind === 'extra') extra++;
    switch (c.status) {
      case 'present':
        present++;
        break;
      case 'absent':
        absent++;
        break;
      case 'cancelled':
        cancelled++;
        break;
      case 'duty':
        duty++;
        break;
      case 'unmarked':
        unmarked++;
        break;
    }
  }

  const totalLogged = present + absent + cancelled + duty;
  let tone: DaySummary['tone'] = 'empty';
  if (isHoliday && totalLogged === 0) tone = 'holiday';
  else if (present > 0 && absent === 0) tone = 'all-present';
  else if (absent > 0 && present === 0 && duty === 0) tone = 'all-absent';
  else if (present > 0 && absent > 0) tone = 'mixed';
  else if (duty > 0 && absent === 0) tone = 'duty';
  else if (cancelled > 0) tone = 'cancelled';
  else if (isHoliday) tone = 'holiday';

  return {
    date,
    isHoliday,
    holidayLabel,
    present,
    absent,
    cancelled,
    duty,
    unmarked,
    extra,
    totalLogged,
    tone,
  };
}

export interface InsightsSummary {
  currentStreakDays: number;
  bestStreakDays: number;
  bestWeekday: { day: string; percent: number; held: number } | null;
  weeklyBars: Array<{ weekLabel: string; startIso: string; attended: number; absent: number; percent: number | null }>;
}

export function computeInsights(
  state: AppState,
  semester: Semester,
  todayIso: string,
  dutyPolicy: DutyLeavePolicy,
): InsightsSummary {
  const entries = getEffectiveEntries(state, semester, todayIso).filter(
    (e) => e.semesterId === semester.id && e.status !== 'unmarked' && state.subjects[e.subjectId],
  );
  const countDuty = dutyPolicy === 'count_as_present';

  // Group held counts by day for streak calculation
  const dayStats = new Map<string, { attended: number; absent: number }>();
  const weekdayTotals = Array.from({ length: 7 }, () => ({ attended: 0, held: 0 }));

  for (const e of entries) {
    const u = Math.max(1, Math.round(e.units || 1));
    const isAtt = e.status === 'present' || (countDuty && e.status === 'duty');
    const isAbs = e.status === 'absent';
    if (!isAtt && !isAbs) continue;

    const existing = dayStats.get(e.date) ?? { attended: 0, absent: 0 };
    if (isAtt) existing.attended += u;
    if (isAbs) existing.absent += u;
    dayStats.set(e.date, existing);

    const dow = getDayOfWeek(e.date);
    weekdayTotals[dow]!.held += u;
    if (isAtt) weekdayTotals[dow]!.attended += u;
  }

  const orderedDates = [...dayStats.keys()].sort();
  let bestStreak = 0;
  let running = 0;
  for (const d of orderedDates) {
    const st = dayStats.get(d)!;
    if (st.absent === 0 && st.attended > 0) {
      running++;
      if (running > bestStreak) bestStreak = running;
    } else if (st.absent > 0) {
      running = 0;
    }
  }

  let currentStreak = 0;
  const pastOrToday = orderedDates.filter((d) => d <= todayIso).reverse();
  for (const d of pastOrToday) {
    const st = dayStats.get(d)!;
    if (st.absent === 0 && st.attended > 0) {
      currentStreak++;
    } else if (st.absent > 0) {
      break;
    }
  }

  let bestWeekday: InsightsSummary['bestWeekday'] = null;
  for (let i = 0; i < 7; i++) {
    const wt = weekdayTotals[i]!;
    if (wt.held < 2) continue;
    const pct = (wt.attended / wt.held) * 100;
    if (!bestWeekday || pct > bestWeekday.percent || (pct === bestWeekday.percent && wt.held > bestWeekday.held)) {
      bestWeekday = { day: WEEKDAY_SHORT[i]!, percent: pct, held: wt.held };
    }
  }

  // Last 6 weeks ending with today's week
  const dowToday = getDayOfWeek(todayIso);
  const mondayOffset = dowToday === 0 ? -6 : 1 - dowToday;
  const currentMonday = addDays(todayIso, mondayOffset);

  const weeklyBars: InsightsSummary['weeklyBars'] = [];
  for (let w = 5; w >= 0; w--) {
    const startIso = addDays(currentMonday, -7 * w);
    const endIso = addDays(startIso, 6);
    let attended = 0;
    let absent = 0;
    for (const [d, st] of dayStats.entries()) {
      if (d >= startIso && d <= endIso) {
        attended += st.attended;
        absent += st.absent;
      }
    }
    const held = attended + absent;
    const dt = startIso.split('-').map(Number);
    const label = new Date(dt[0]!, dt[1]! - 1, dt[2]!, 12).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
    weeklyBars.push({
      weekLabel: label,
      startIso,
      attended,
      absent,
      percent: held > 0 ? (attended / held) * 100 : null,
    });
  }

  return {
    currentStreakDays: currentStreak,
    bestStreakDays: bestStreak,
    bestWeekday,
    weeklyBars,
  };
}
