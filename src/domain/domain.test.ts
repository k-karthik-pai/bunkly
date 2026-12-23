import { describe, expect, it } from 'vitest';
import { appReducer } from './actions';
import { csvCell, exportAttendanceCsv, exportBackupJson, parseBackupJson } from './backup';
import { addDays, formatTime, getMonthGrid, getWeekDates, isValidIsoDate } from './dates';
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
  resolveDayClasses,
  summarizeDay,
} from './schedule';
import { createEmptyState } from './storage';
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
    expect(parseBackupJson(JSON.stringify({ app: 'bunkline', version: 99, state: {} })).ok).toBe(false);
    expect(parseBackupJson(JSON.stringify({ app: 'bunkline', version: 1, state: { version: 1, semesters: [] } })).ok).toBe(false);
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
