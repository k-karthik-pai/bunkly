import { describe, expect, it } from 'vitest';
import { appReducer } from './actions';
import { csvCell, exportAttendanceCsv, exportBackupJson, parseBackupJson } from './backup';
import { addDays, formatTime, getMonthGrid, getWeekDates, isValidIsoDate } from './dates';
import { computeSubjectForecast, getLiveSlotBadge, simulateLeaveRange } from './forecast';
import { exportTimetableIcs } from './ics';
import {
  computeOverallStats,
  computeStatsFromCounts,
  computeSubjectStats,
  formatPercent,
  formatStatusSummary,
  projectWhatIf,
  tallyEntries,
} from './math';
import { createSampleState } from './sampleData';
import {
  computeInsights,
  detectTimetableConflicts,
  findUnmarkedBacklog,
  getEffectiveEntries,
  resolveDayClasses,
  summarizeDay,
} from './schedule';
import { createEmptyState } from './storage';
import { decodeTimetableShareCode, encodeTimetableShareCode } from './timetableShare';
import type { AttendanceEntry, TimetableSlot } from './types';

describe('attendance math (exact basis points)', () => {
  it('handles zero held classes cleanly', () => {
    const s = computeStatsFromCounts({ attended: 0, held: 0, targetPercent: 75 });
    expect(s.percent).toBeNull();
    expect(s.tier).toBe('empty');
    expect(s.safeBunks).toBe(0);
    expect(s.neededToRecover).toBe(0);
    expect(formatPercent(s.percent)).toBe('—');
    expect(formatStatusSummary(s)).toBe('No classes yet');
  });

  it('computes safe bunks identically to brute-force across hundreds of cases', () => {
    const targets = [50, 60, 65, 70, 75, 75.5, 80, 85, 90, 95, 100];
    for (const target of targets) {
      const bp = Math.round(target * 100);
      for (let h = 1; h <= 40; h++) {
        for (let a = 0; a <= h; a++) {
          const s = computeStatsFromCounts({ attended: a, held: h, targetPercent: target });
          if (a * 10000 >= bp * h) {
            expect(s.tier === 'safe' || s.tier === 'caution').toBe(true);
            const b = s.safeBunks!;
            // b must satisfy target, b+1 must violate target
            expect(a * 10000 >= bp * (h + b)).toBe(true);
            expect(a * 10000 < bp * (h + b + 1)).toBe(true);
          } else {
            expect(s.tier).toBe('below');
            if (bp === 10000) {
              expect(s.unreachable).toBe(true);
              expect(s.neededToRecover).toBeNull();
            } else {
              const m = s.neededToRecover!;
              expect(m).toBeGreaterThanOrEqual(1);
              expect((a + m) * 10000 >= bp * (h + m)).toBe(true);
              expect((a + m - 1) * 10000 < bp * (h + m - 1)).toBe(true);
            }
          }
        }
      }
    }
  });

  it('handles 0% target cleanly without division by zero', () => {
    const s = computeStatsFromCounts({ attended: 0, held: 10, targetPercent: 0 });
    expect(s.tier).toBe('safe');
    expect(s.safeBunks).toBeNull();
    expect(formatStatusSummary(s)).toBe('No minimum target');
  });

  it('handles duty leave policies and multi-unit labs', () => {
    const entries: AttendanceEntry[] = [
      { id: '1', semesterId: 's', date: '2026-12-01', kind: 'scheduled', subjectId: 'x', units: 2, status: 'present', updatedAt: '' },
      { id: '2', semesterId: 's', date: '2026-12-02', kind: 'scheduled', subjectId: 'x', units: 2, status: 'absent', updatedAt: '' },
      { id: '3', semesterId: 's', date: '2026-12-03', kind: 'scheduled', subjectId: 'x', units: 1, status: 'cancelled', updatedAt: '' },
      { id: '4', semesterId: 's', date: '2026-12-04', kind: 'scheduled', subjectId: 'x', units: 1, status: 'duty', updatedAt: '' },
    ];
    const counted = tallyEntries(entries, 'count_as_present');
    expect(counted.attended).toBe(3);
    expect(counted.held).toBe(5);
    expect(counted.cancelledUnits).toBe(1);

    const excluded = tallyEntries(entries, 'exclude');
    expect(excluded.attended).toBe(2);
    expect(excluded.held).toBe(4);
  });

  it('projects what-if scenarios accurately', () => {
    const base = computeStatsFromCounts({ attended: 14, held: 20, targetPercent: 75 });
    expect(base.neededToRecover).toBe(4);
    const after4 = projectWhatIf(base, 4, 0);
    expect(after4.percent).toBe(75);
    expect(after4.safeBunks).toBe(0);
    expect(after4.tier).toBe('caution');
  });
});

describe('date helpers', () => {
  it('validates real calendar dates and Monday-first grids', () => {
    expect(isValidIsoDate('2026-02-28')).toBe(true);
    expect(isValidIsoDate('2026-02-29')).toBe(false);
    expect(isValidIsoDate('2024-02-29')).toBe(true);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    const week = getWeekDates('2026-12-23'); // Wednesday
    expect(week[0]).toBe('2026-12-21'); // Monday
    expect(week[6]).toBe('2026-12-27'); // Sunday
    const grid = getMonthGrid(2026, 11);
    expect(grid.length % 7).toBe(0);
    expect(grid.filter((c) => c.inMonth).length).toBe(31);
    expect(formatTime('00:05', '12h')).toBe('12:05 AM');
    expect(formatTime('13:30', '12h')).toBe('1:30 PM');
    expect(formatTime('13:30', '24h')).toBe('13:30');
  });
});

describe('timetable resolver, substitutions, swaps, and backlog', () => {
  it('resolves scheduled classes, extra classes, substitutions, and swaps', () => {
    const refToday = '2026-12-23'; // Wednesday
    let state = createEmptyState(new Date('2026-12-23T12:00:00'));
    state = appReducer(state, {
      type: 'COMPLETE_ONBOARDING_BLANK',
      semesterName: 'Test Sem',
      targetPercent: 75,
      startDate: '2026-12-14',
      endDate: '2027-03-01',
    });
    const semId = state.activeSemesterId;
    state = appReducer(state, {
      type: 'UPSERT_SUBJECT',
      subject: {
        id: 's_a',
        semesterId: semId,
        name: 'OS',
        code: 'CS1',
        category: 'lecture',
        color: 'indigo',
        initialAttended: 0,
        initialHeld: 0,
        startDate: '2026-12-14',
        defaultUnits: 1,
      },
    });
    state = appReducer(state, {
      type: 'UPSERT_SUBJECT',
      subject: {
        id: 's_b',
        semesterId: semId,
        name: 'DBMS',
        code: 'CS2',
        category: 'lecture',
        color: 'amber',
        initialAttended: 0,
        initialHeld: 0,
        startDate: '2026-12-14',
        defaultUnits: 1,
      },
    });
    state = appReducer(state, {
      type: 'UPSERT_SLOT',
      slot: { id: 'sl1', semesterId: semId, subjectId: 's_a', dayOfWeek: 3, startTime: '09:00', endTime: '10:00', units: 1 },
    });
    state = appReducer(state, {
      type: 'UPSERT_SLOT',
      slot: { id: 'sl2', semesterId: semId, subjectId: 's_b', dayOfWeek: 3, startTime: '10:00', endTime: '11:00', units: 1 },
    });

    // Substitute slot 1 with DBMS and mark present
    state = appReducer(state, {
      type: 'SUBSTITUTE_SCHEDULED',
      semesterId: semId,
      date: refToday,
      slotId: 'sl1',
      originalSubjectId: 's_a',
      newSubjectId: 's_b',
      startTime: '09:00',
      endTime: '10:00',
      units: 1,
      status: 'present',
    });

    // Add extra OS class
    state = appReducer(state, {
      type: 'ADD_EXTRA_CLASS',
      semesterId: semId,
      date: refToday,
      subjectId: 's_a',
      startTime: '15:00',
      endTime: '16:00',
      units: 1,
      status: 'absent',
    });

    const day = resolveDayClasses(state, semId, refToday);
    expect(day.length).toBe(3);
    expect(day[0]!.subjectId).toBe('s_b');
    expect(day[0]!.isSubstituted).toBe(true);
    expect(day[0]!.originalSubjectId).toBe('s_a');
    expect(day[2]!.kind).toBe('extra');

    const dbmsStats = computeSubjectStats(state.subjects.s_b!, Object.values(state.entries), 75, 'count_as_present');
    expect(dbmsStats.attended).toBe(1);
    expect(dbmsStats.held).toBe(1);

    const osStats = computeSubjectStats(state.subjects.s_a!, Object.values(state.entries), 75, 'count_as_present');
    expect(osStats.attended).toBe(0);
    expect(osStats.held).toBe(1);

    // Swap slot 1 and slot 2
    state = appReducer(state, {
      type: 'SWAP_TWO_SLOTS',
      semesterId: semId,
      date: refToday,
      slotA: { slotId: 'sl1', currentSubjectId: 's_a', originalSubjectId: 's_a', startTime: '09:00', endTime: '10:00', units: 1, status: 'present' },
      slotB: { slotId: 'sl2', currentSubjectId: 's_b', originalSubjectId: 's_b', startTime: '10:00', endTime: '11:00', units: 1, status: 'absent' },
    });
    const afterSwap = resolveDayClasses(state, semId, refToday);
    expect(afterSwap[0]!.subjectId).toBe('s_b');
    expect(afterSwap[1]!.subjectId).toBe('s_a');

    // Backlog skips holidays
    const sem = state.semesters[0]!;
    const backlogBefore = findUnmarkedBacklog(state, sem, refToday);
    expect(backlogBefore.dates).toContain('2026-12-16'); // previous Wednesday
    state = appReducer(state, { type: 'TOGGLE_HOLIDAY', semesterId: semId, date: '2026-12-16' });
    const backlogAfter = findUnmarkedBacklog(state, state.semesters[0]!, refToday);
    expect(backlogAfter.dates).not.toContain('2026-12-16');
  });

  it('detects overlapping timetable slots', () => {
    const slots: TimetableSlot[] = [
      { id: '1', semesterId: 's', subjectId: 'a', dayOfWeek: 1, startTime: '09:00', endTime: '10:30', units: 1 },
      { id: '2', semesterId: 's', subjectId: 'b', dayOfWeek: 1, startTime: '10:00', endTime: '11:00', units: 1 },
      { id: '3', semesterId: 's', subjectId: 'c', dayOfWeek: 1, startTime: '11:00', endTime: '12:00', units: 1 },
    ];
    const conflicts = detectTimetableConflicts(slots);
    expect(conflicts.length).toBe(1);
    expect(conflicts[0]!.slotAId).toBe('1');
    expect(conflicts[0]!.slotBId).toBe('2');
  });
});

describe('sample semester, insights, backup & CSV security', () => {
  it('generates a valid sample state that round-trips through JSON backup', () => {
    const sample = createSampleState('2026-12-23');
    const overall = computeOverallStats(
      Object.values(sample.subjects),
      Object.values(sample.entries),
      sample.activeSemesterId,
      sample.semesters[0]!.defaultTargetPercent,
      sample.settings.dutyPolicy,
    );
    expect(overall.held).toBeGreaterThan(20);

    const insights = computeInsights(sample, sample.semesters[0]!, '2026-12-23', sample.settings.dutyPolicy);
    expect(insights.weeklyBars.length).toBe(6);

    const sum = summarizeDay(sample, sample.semesters[0]!, addDays('2026-12-23', -14));
    expect(sum.isHoliday).toBe(true);

    const json = exportBackupJson(sample);
    const parsed = parseBackupJson(json);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.summary.subjects).toBe(6);
      expect(parsed.state.activeSemesterId).toBe(sample.activeSemesterId);
    }
  });

  it('rejects malformed or wrong-app backups cleanly', () => {
    expect(parseBackupJson('not json').ok).toBe(false);
    expect(parseBackupJson(JSON.stringify({ app: 'other', version: 1 })).ok).toBe(false);
    expect(parseBackupJson(JSON.stringify({ app: 'bunkly', version: 99, state: {} })).ok).toBe(false);
    expect(parseBackupJson(JSON.stringify({ app: 'bunkly', version: 1, state: { version: 1, semesters: [] } })).ok).toBe(false);
  });

  it('escapes quotes and neutralizes CSV formula injection', () => {
    expect(csvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(csvCell('+1234')).toBe("'+1234");
    expect(csvCell('@cmd')).toBe("'@cmd");
    expect(csvCell('Hello, "world"')).toBe('"Hello, ""world"""');

    const sample = createSampleState('2026-12-23');
    sample.subjects.sub_dsa!.name = '=cmd|calc!A0';
    const csv = exportAttendanceCsv(sample, sample.activeSemesterId);
    expect(csv).toContain("'=cmd|calc!A0");
  });
});

describe('v0.2 power features: forecast, leave planner, make-up day, auto-present, share code, ICS, tasks, medical leave', () => {
  it('computes semester forecast & salvageability accurately', () => {
    const sample = createSampleState('2026-12-23');
    const sem = sample.semesters[0]!;
    const math = sample.subjects.sub_math!;
    const stats = computeSubjectStats(math, Object.values(sample.entries), sem.defaultTargetPercent, 'count_as_present');
    const forecast = computeSubjectForecast(sample, sem, math, stats, '2026-12-23');
    expect(forecast.hasRemaining).toBe(true);
    expect(forecast.remainingUnits).toBeGreaterThan(0);
    if (forecast.salvageable && forecast.minAttendNeeded !== null) {
      const finalHeld = stats.held + forecast.remainingUnits;
      expect((stats.attended + forecast.minAttendNeeded) / finalHeld).toBeGreaterThanOrEqual(0.75 - 1e-9);
    }
  });

  it('simulates and applies a leave range cleanly and detects live badge', () => {
    const sample = createSampleState('2026-12-23');
    const sem = sample.semesters[0]!;
    const plan = simulateLeaveRange(sample, sem, '2026-12-24', '2026-12-26');
    expect(plan.totalUnits).toBeGreaterThan(0);
    expect(plan.overallAfter.held).toBe(plan.overallBefore.held + plan.totalUnits);
    expect(plan.overallAfter.attended).toBe(plan.overallBefore.attended);

    const updated = appReducer(sample, {
      type: 'APPLY_LEAVE_RANGE',
      semesterId: sem.id,
      status: 'duty',
      note: 'College fest',
      items: plan.items,
    });
    expect(Object.keys(updated.entries).length).toBeGreaterThan(Object.keys(sample.entries).length);

    expect(getLiveSlotBadge('2026-12-23', '09:00', '10:00', new Date('2026-12-23T09:30:00'), '2026-12-23')).toBe('now');
    expect(getLiveSlotBadge('2026-12-23', '11:00', '12:00', new Date('2026-12-23T09:30:00'), '2026-12-23')).toBe('next');
    expect(getLiveSlotBadge('2026-12-24', '09:00', '10:00', new Date('2026-12-23T09:30:00'), '2026-12-23')).toBeNull();
  });

  it('supports make-up weekday overrides (Saturday follows Monday)', () => {
    const sample = createSampleState('2026-12-23');
    const semId = sample.activeSemesterId;
    // Saturday 2026-12-26 normally has 2 slots; Monday has 4 slots
    expect(resolveDayClasses(sample, semId, '2026-12-26').length).toBe(2);
    const next = appReducer(sample, {
      type: 'SET_DAY_OVERRIDE',
      semesterId: semId,
      date: '2026-12-26',
      weekday: 1,
    });
    const satAsMon = resolveDayClasses(next, semId, '2026-12-26');
    expect(satAsMon.length).toBe(4);
    expect(satAsMon[0]!.followedWeekday).toBe(1);
  });

  it('supports predictive auto-present tracking mode consistently', () => {
    const sample = createSampleState('2026-12-23');
    const sem = sample.semesters[0]!;
    const auto = appReducer(sample, {
      type: 'UPDATE_SETTINGS',
      patch: { trackingMode: 'auto_present' },
    });
    const todayClasses = resolveDayClasses(auto, sem.id, '2026-12-23', '2026-12-23');
    expect(todayClasses.every((c) => c.status === 'present' && c.isAutoPresent)).toBe(true);
    const eff = getEffectiveEntries(auto, sem, '2026-12-23');
    expect(eff.length).toBe(Object.keys(auto.entries).length + todayClasses.length);
    expect(findUnmarkedBacklog(auto, sem, '2026-12-23').totalSlots).toBe(0);
  });

  it('encodes & decodes BUNKLY1 timetable share codes without leaking personal attendance marks', () => {
    const sample = createSampleState('2026-12-23');
    const sem = sample.semesters[0]!;
    const code = encodeTimetableShareCode(sample, sem);
    expect(code.startsWith('BUNKLY1:')).toBe(true);
    const decoded = decodeTimetableShareCode(code);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.payload.subjects.length).toBe(6);
      expect(decoded.payload.slots.length).toBeGreaterThan(15);
      const imported = appReducer(createEmptyState(), {
        type: 'IMPORT_TIMETABLE_SHARE',
        semesterId: 'sem_default',
        payload: decoded.payload,
        mode: 'new_semester',
      });
      expect(Object.keys(imported.entries).length).toBe(0); // zero personal history leaked!
      expect(Object.keys(imported.subjects).length).toBe(6);
    }
    expect(decodeTimetableShareCode('INVALID').ok).toBe(false);
  });

  it('exports valid RFC 5545 .ics calendar file with holiday EXDATEs', () => {
    const sample = createSampleState('2026-12-23');
    const sem = sample.semesters[0]!;
    const ics = exportTimetableIcs(sample, sem, new Date('2026-12-23T12:00:00Z'));
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('PRODID:-//Bunkly//Timetable//EN');
    expect(ics).toContain('BEGIN:VEVENT');
    expect(ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=');
    expect(ics).toContain('EXDATE:');
    expect(ics).toContain('END:VCALENDAR');
  });

  it('tracks medical leave separately from duty leave and cleans dangling substitution refs on subject delete', () => {
    const sample = createSampleState('2026-12-23');
    const semId = sample.activeSemesterId;
    const withMed = appReducer(sample, {
      type: 'ADD_EXTRA_CLASS',
      semesterId: semId,
      date: '2026-12-23',
      subjectId: 'sub_dsa',
      startTime: '17:00',
      endTime: '18:00',
      units: 1,
      status: 'duty',
      leaveKind: 'medical',
      note: 'Doctor note',
    });
    const dsaStats = computeSubjectStats(withMed.subjects.sub_dsa!, Object.values(withMed.entries), 75, 'count_as_present');
    expect(dsaStats.medicalUnits).toBe(1);

    const afterDelete = appReducer(withMed, { type: 'DELETE_SUBJECT', subjectId: 'sub_dbms' });
    const dangling = Object.values(afterDelete.entries).filter((e) => e.substitutedFromSubjectId === 'sub_dbms');
    expect(dangling.length).toBe(0);
  });

  it('persists planner exams/assignments cleanly through JSON backup', () => {
    let sample = createSampleState('2026-12-23');
    sample = appReducer(sample, {
      type: 'UPSERT_TASK',
      task: { semesterId: sample.activeSemesterId, subjectId: 'sub_os', kind: 'exam', title: 'OS Finals', dueDate: '2027-01-15' },
    });
    const roundtrip = parseBackupJson(exportBackupJson(sample));
    expect(roundtrip.ok).toBe(true);
    if (roundtrip.ok) {
      expect(Object.values(roundtrip.state.tasks ?? {}).some((t) => t.title === 'OS Finals')).toBe(true);
    }
  });
});
