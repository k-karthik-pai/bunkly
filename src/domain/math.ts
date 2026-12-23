import type {
  AttendanceEntry,
  AttendanceStats,
  AttendanceTier,
  DutyLeavePolicy,
  Subject,
} from './types';

const BP_SCALE = 10_000;

export function clampTargetPercent(value: number): number {
  if (!Number.isFinite(value)) return 75;
  return Math.min(100, Math.max(0, Math.round(value * 100) / 100));
}

export function targetToBasisPoints(targetPercent: number): number {
  return Math.round(clampTargetPercent(targetPercent) * 100);
}

/**
 * Computes exact attendance stats using integer cross-multiplication
 * in basis points (1% = 100 bp, 100% = 10,000 bp) to eliminate floating-point drift.
 */
export function computeStatsFromCounts(params: {
  attended: number;
  held: number;
  targetPercent: number;
  presentUnits?: number;
  absentUnits?: number;
  cancelledUnits?: number;
  dutyUnits?: number;
  medicalUnits?: number;
}): AttendanceStats {
  const targetPercent = clampTargetPercent(params.targetPercent);
  const bp = targetToBasisPoints(targetPercent);
  const held = Math.max(0, Math.round(params.held));
  const attended = Math.min(held, Math.max(0, Math.round(params.attended)));
  const presentUnits = params.presentUnits ?? attended;
  const absentUnits = params.absentUnits ?? held - attended;
  const cancelledUnits = params.cancelledUnits ?? 0;
  const dutyUnits = params.dutyUnits ?? 0;
  const medicalUnits = params.medicalUnits ?? 0;

  if (held === 0) {
    return {
      attended,
      held,
      presentUnits,
      absentUnits,
      cancelledUnits,
      dutyUnits,
      medicalUnits,
      targetPercent,
      percent: null,
      tier: 'empty',
      safeBunks: 0,
      neededToRecover: 0,
      unreachable: false,
      marginPoints: null,
    };
  }

  const percent = (attended / held) * 100;
  const marginPoints = percent - targetPercent;
  const lhs = attended * BP_SCALE;
  const rhs = bp * held;

  let safeBunks: number | null = 0;
  let neededToRecover: number | null = 0;
  let unreachable = false;
  let tier: AttendanceTier;

  if (bp === 0) {
    safeBunks = null; // infinite safe bunks at 0% target
    tier = 'safe';
  } else if (lhs >= rhs) {
    safeBunks = Math.floor((lhs - rhs) / bp);
    // Caution when sitting within 3 percentage points or <= 1 safe bunk left
    const cautionRhs = Math.min(BP_SCALE, bp + 300) * held;
    tier = safeBunks <= 1 || (bp < BP_SCALE && lhs < cautionRhs) ? 'caution' : 'safe';
  } else {
    tier = 'below';
    if (bp >= BP_SCALE) {
      unreachable = true;
      neededToRecover = null;
    } else {
      const num = rhs - lhs;
      const den = BP_SCALE - bp;
      neededToRecover = Math.floor((num + den - 1) / den);
    }
  }

  return {
    attended,
    held,
    presentUnits,
    absentUnits,
    cancelledUnits,
    dutyUnits,
    medicalUnits,
    targetPercent,
    percent,
    tier,
    safeBunks,
    neededToRecover,
    unreachable,
    marginPoints,
  };
}

export function tallyEntries(
  entries: Iterable<AttendanceEntry>,
  dutyPolicy: DutyLeavePolicy,
): {
  attended: number;
  held: number;
  presentUnits: number;
  absentUnits: number;
  cancelledUnits: number;
  dutyUnits: number;
  medicalUnits: number;
} {
  let presentUnits = 0;
  let absentUnits = 0;
  let cancelledUnits = 0;
  let dutyUnits = 0;
  let medicalUnits = 0;

  for (const entry of entries) {
    const u = Math.max(1, Math.round(entry.units || 1));
    switch (entry.status) {
      case 'present':
        presentUnits += u;
        break;
      case 'absent':
        absentUnits += u;
        break;
      case 'cancelled':
        cancelledUnits += u;
        break;
      case 'duty':
        if (entry.leaveKind === 'medical') medicalUnits += u;
        else dutyUnits += u;
        break;
      case 'unmarked':
        break;
    }
  }

  const countsDuty = dutyPolicy === 'count_as_present';
  const leaveUnits = dutyUnits + medicalUnits;
  const attended = presentUnits + (countsDuty ? leaveUnits : 0);
  const held = presentUnits + absentUnits + (countsDuty ? leaveUnits : 0);

  return { attended, held, presentUnits, absentUnits, cancelledUnits, dutyUnits, medicalUnits };
}

export function computeSubjectStats(
  subject: Subject,
  allEntries: Iterable<AttendanceEntry>,
  semesterDefaultTarget: number,
  dutyPolicy: DutyLeavePolicy,
): AttendanceStats {
  const subjectEntries: AttendanceEntry[] = [];
  for (const entry of allEntries) {
    if (entry.semesterId === subject.semesterId && entry.subjectId === subject.id) {
      subjectEntries.push(entry);
    }
  }
  const tally = tallyEntries(subjectEntries, dutyPolicy);
  const initialHeld = Math.max(0, Math.round(subject.initialHeld));
  const initialAttended = Math.min(initialHeld, Math.max(0, Math.round(subject.initialAttended)));

  return computeStatsFromCounts({
    attended: initialAttended + tally.attended,
    held: initialHeld + tally.held,
    targetPercent: subject.targetPercent ?? semesterDefaultTarget,
    presentUnits: tally.presentUnits,
    absentUnits: tally.absentUnits,
    cancelledUnits: tally.cancelledUnits,
    dutyUnits: tally.dutyUnits,
    medicalUnits: tally.medicalUnits,
  });
}

export function computeOverallStats(
  subjects: Subject[],
  allEntries: Iterable<AttendanceEntry>,
  semesterId: string,
  semesterDefaultTarget: number,
  dutyPolicy: DutyLeavePolicy,
): AttendanceStats {
  const activeIds = new Set(subjects.filter((s) => s.semesterId === semesterId).map((s) => s.id));
  let initialAttended = 0;
  let initialHeld = 0;
  for (const subject of subjects) {
    if (subject.semesterId !== semesterId) continue;
    const ih = Math.max(0, Math.round(subject.initialHeld));
    const ia = Math.min(ih, Math.max(0, Math.round(subject.initialAttended)));
    initialHeld += ih;
    initialAttended += ia;
  }

  const relevant: AttendanceEntry[] = [];
  for (const entry of allEntries) {
    if (entry.semesterId === semesterId && activeIds.has(entry.subjectId)) {
      relevant.push(entry);
    }
  }

  const tally = tallyEntries(relevant, dutyPolicy);
  return computeStatsFromCounts({
    attended: initialAttended + tally.attended,
    held: initialHeld + tally.held,
    targetPercent: semesterDefaultTarget,
    presentUnits: tally.presentUnits,
    absentUnits: tally.absentUnits,
    cancelledUnits: tally.cancelledUnits,
    dutyUnits: tally.dutyUnits,
    medicalUnits: tally.medicalUnits,
  });
}

export function projectWhatIf(
  stats: AttendanceStats,
  addAttend: number,
  addBunk: number,
): AttendanceStats {
  const attend = Math.max(0, Math.round(addAttend));
  const bunk = Math.max(0, Math.round(addBunk));
  return computeStatsFromCounts({
    attended: stats.attended + attend,
    held: stats.held + attend + bunk,
    targetPercent: stats.targetPercent,
    presentUnits: stats.presentUnits + attend,
    absentUnits: stats.absentUnits + bunk,
    cancelledUnits: stats.cancelledUnits,
    dutyUnits: stats.dutyUnits,
    medicalUnits: stats.medicalUnits,
  });
}

export function formatPercent(percent: number | null, decimals = 1): string {
  if (percent === null) return '—';
  // Show clean integer when exact (e.g., 75% instead of 75.0%), otherwise fixed decimals
  const rounded = Number(percent.toFixed(decimals));
  return `${Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(decimals)}%`;
}

export function formatStatusSummary(stats: AttendanceStats): string {
  if (stats.tier === 'empty') return 'No classes yet';
  if (stats.targetPercent === 0) return 'No minimum target';
  if (stats.unreachable) return '100% unreachable';
  if (stats.tier === 'below' && stats.neededToRecover !== null) {
    return `Attend next ${stats.neededToRecover}`;
  }
  if (stats.safeBunks === null) return 'Safe to skip';
  if (stats.safeBunks === 0) return 'Cannot skip next';
  return stats.safeBunks === 1 ? 'Can skip 1' : `Can skip ${stats.safeBunks}`;
}
