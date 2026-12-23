import { isValidIsoDate, isValidTime } from './dates';
import { clampTargetPercent } from './math';
import type {
  AccentPalette,
  AppSettings,
  AppState,
  AttendanceEntry,
  DayOfWeek,
  DutyLeavePolicy,
  EntryStatus,
  LeaveKind,
  PlannerItem,
  PlannerItemKind,
  Semester,
  Subject,
  SubjectCategory,
  SubjectColorId,
  ThemeMode,
  TimetableSlot,
} from './types';

export interface BackupPayload {
  app: 'bunkly';
  version: 1;
  exportedAt: string;
  state: AppState;
}

export interface BackupSummary {
  semesters: number;
  subjects: number;
  slots: number;
  entries: number;
}

const VALID_THEMES = new Set<ThemeMode>(['system', 'light', 'dark']);
const VALID_ACCENTS = new Set<AccentPalette>(['slate', 'pine', 'terracotta', 'cobalt', 'plum']);
const VALID_DUTY = new Set<DutyLeavePolicy>(['count_as_present', 'exclude']);
const VALID_CATEGORIES = new Set<SubjectCategory>(['lecture', 'lab', 'tutorial', 'elective']);
const VALID_COLORS = new Set<SubjectColorId>([
  'indigo',
  'emerald',
  'amber',
  'rose',
  'sky',
  'violet',
  'teal',
  'orange',
]);
const VALID_STATUSES = new Set<EntryStatus>(['present', 'absent', 'cancelled', 'duty', 'unmarked']);

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function asString(val: unknown, fallback = ''): string {
  return typeof val === 'string' ? val : fallback;
}

function asFiniteInt(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.min(max, Math.max(min, Math.round(val)));
}

export function sanitizeSettings(raw: unknown): AppSettings {
  const obj = isRecord(raw) ? raw : {};
  const theme = VALID_THEMES.has(obj.theme as ThemeMode) ? (obj.theme as ThemeMode) : 'system';
  const accent = VALID_ACCENTS.has(obj.accent as AccentPalette) ? (obj.accent as AccentPalette) : 'slate';
  const dutyPolicy = VALID_DUTY.has(obj.dutyPolicy as DutyLeavePolicy)
    ? (obj.dutyPolicy as DutyLeavePolicy)
    : 'count_as_present';
  return {
    theme,
    accent,
    dutyPolicy,
    trackingMode: obj.trackingMode === 'auto_present' ? 'auto_present' : 'manual',
    showSunday: typeof obj.showSunday === 'boolean' ? obj.showSunday : false,
    timeFormat: obj.timeFormat === '24h' ? '24h' : '12h',
    haptics: typeof obj.haptics === 'boolean' ? obj.haptics : true,
    defaultTargetPercent:
      typeof obj.defaultTargetPercent === 'number'
        ? clampTargetPercent(obj.defaultTargetPercent)
        : 75,
  };
}

export function validateAppState(raw: unknown): { ok: true; state: AppState; summary: BackupSummary } | { ok: false; error: string } {
  if (!isRecord(raw)) {
    return { ok: false, error: 'Backup data must be a JSON object.' };
  }
  if (raw.version !== 1) {
    return { ok: false, error: `Unsupported backup version: ${String(raw.version ?? 'missing')}.` };
  }
  if (!Array.isArray(raw.semesters) || raw.semesters.length === 0) {
    return { ok: false, error: 'Backup must include at least one semester.' };
  }

  const semesters: Semester[] = [];
  const semesterIds = new Set<string>();
  for (const item of raw.semesters) {
    if (!isRecord(item)) return { ok: false, error: 'Invalid semester record in backup.' };
    const id = asString(item.id).trim();
    const name = asString(item.name).trim();
    const startDate = asString(item.startDate);
    const endDate = asString(item.endDate);
    if (!id || !name || !isValidIsoDate(startDate) || !isValidIsoDate(endDate)) {
      return { ok: false, error: 'A semester in the backup is missing a valid name, ID, or date range.' };
    }
    if (semesterIds.has(id)) continue;
    semesterIds.add(id);

    const holidays: Record<string, string> = {};
    if (isRecord(item.holidays)) {
      for (const [d, label] of Object.entries(item.holidays)) {
        if (isValidIsoDate(d) && typeof label === 'string') {
          holidays[d] = label.slice(0, 80);
        }
      }
    }

    const dayOverrides: Record<string, DayOfWeek> = {};
    if (isRecord(item.dayOverrides)) {
      for (const [d, wd] of Object.entries(item.dayOverrides)) {
        if (isValidIsoDate(d) && typeof wd === 'number' && wd >= 0 && wd <= 6) {
          dayOverrides[d] = Math.round(wd) as DayOfWeek;
        }
      }
    }

    semesters.push({
      id,
      name: name.slice(0, 80),
      startDate,
      endDate: endDate < startDate ? startDate : endDate,
      defaultTargetPercent:
        typeof item.defaultTargetPercent === 'number'
          ? clampTargetPercent(item.defaultTargetPercent)
          : 75,
      holidays,
      dayOverrides,
      archived: Boolean(item.archived),
      createdAt: asString(item.createdAt, new Date().toISOString()),
    });
  }

  const subjects: Record<string, Subject> = {};
  if (isRecord(raw.subjects)) {
    for (const [key, item] of Object.entries(raw.subjects)) {
      if (!isRecord(item)) return { ok: false, error: `Invalid subject entry (${key}).` };
      const id = asString(item.id, key).trim();
      const semesterId = asString(item.semesterId).trim();
      const name = asString(item.name).trim();
      const startDate = asString(item.startDate);
      if (!id || !name || !semesterIds.has(semesterId) || !isValidIsoDate(startDate)) {
        return { ok: false, error: `Subject "${name || key}" has invalid metadata or semester reference.` };
      }
      const initialHeld = asFiniteInt(item.initialHeld, 0, 10_000, 0);
      const initialAttended = asFiniteInt(item.initialAttended, 0, initialHeld, 0);
      const category = VALID_CATEGORIES.has(item.category as SubjectCategory)
        ? (item.category as SubjectCategory)
        : 'lecture';
      const color = VALID_COLORS.has(item.color as SubjectColorId)
        ? (item.color as SubjectColorId)
        : 'indigo';
      subjects[id] = {
        id,
        semesterId,
        name: name.slice(0, 80),
        code: asString(item.code).trim().slice(0, 20),
        category,
        color,
        instructor: asString(item.instructor).trim().slice(0, 80) || undefined,
        defaultRoom: asString(item.defaultRoom).trim().slice(0, 40) || undefined,
        targetPercent:
          typeof item.targetPercent === 'number' ? clampTargetPercent(item.targetPercent) : undefined,
        initialAttended,
        initialHeld,
        startDate,
        defaultUnits: asFiniteInt(item.defaultUnits, 1, 8, 1),
        archived: Boolean(item.archived),
        createdAt: asString(item.createdAt, new Date().toISOString()),
      };
    }
  }

  const slots: Record<string, TimetableSlot> = {};
  if (isRecord(raw.slots)) {
    for (const [key, item] of Object.entries(raw.slots)) {
      if (!isRecord(item)) return { ok: false, error: `Invalid timetable slot (${key}).` };
      const id = asString(item.id, key).trim();
      const semesterId = asString(item.semesterId).trim();
      const subjectId = asString(item.subjectId).trim();
      const startTime = asString(item.startTime);
      const endTime = asString(item.endTime);
      const dow = asFiniteInt(item.dayOfWeek, 0, 6, -1);
      if (
        !id ||
        !semesterIds.has(semesterId) ||
        !subjects[subjectId] ||
        dow < 0 ||
        !isValidTime(startTime) ||
        !isValidTime(endTime)
      ) {
        return { ok: false, error: `Timetable slot "${key}" has invalid fields.` };
      }
      slots[id] = {
        id,
        semesterId,
        subjectId,
        dayOfWeek: dow as DayOfWeek,
        startTime,
        endTime,
        room: asString(item.room).trim().slice(0, 40) || undefined,
        units: asFiniteInt(item.units, 1, 8, 1),
        effectiveFrom: isValidIsoDate(asString(item.effectiveFrom)) ? asString(item.effectiveFrom) : undefined,
        effectiveUntil: isValidIsoDate(asString(item.effectiveUntil)) ? asString(item.effectiveUntil) : undefined,
      };
    }
  }

  const entries: Record<string, AttendanceEntry> = {};
  if (isRecord(raw.entries)) {
    for (const [key, item] of Object.entries(raw.entries)) {
      if (!isRecord(item)) return { ok: false, error: `Invalid attendance entry (${key}).` };
      const id = asString(item.id, key).trim();
      const semesterId = asString(item.semesterId).trim();
      const date = asString(item.date);
      const subjectId = asString(item.subjectId).trim();
      const status = item.status as EntryStatus;
      const kind = item.kind === 'extra' ? 'extra' : 'scheduled';
      if (
        !id ||
        !semesterIds.has(semesterId) ||
        !isValidIsoDate(date) ||
        !subjects[subjectId] ||
        !VALID_STATUSES.has(status)
      ) {
        return { ok: false, error: `Attendance entry "${key}" has invalid fields.` };
      }
      const subFrom = asString(item.substitutedFromSubjectId).trim();
      entries[key] = {
        id,
        semesterId,
        date,
        kind,
        slotId: asString(item.slotId).trim() || undefined,
        subjectId,
        substitutedFromSubjectId: subFrom && subjects[subFrom] ? subFrom : undefined,
        startTime: isValidTime(asString(item.startTime)) ? asString(item.startTime) : undefined,
        endTime: isValidTime(asString(item.endTime)) ? asString(item.endTime) : undefined,
        room: asString(item.room).trim().slice(0, 40) || undefined,
        units: asFiniteInt(item.units, 1, 8, 1),
        status,
        leaveKind: status === 'duty' && (item.leaveKind === 'medical' || item.leaveKind === 'duty') ? (item.leaveKind as LeaveKind) : undefined,
        note: asString(item.note).trim().slice(0, 240) || undefined,
        updatedAt: asString(item.updatedAt, new Date().toISOString()),
      };
    }
  }

  const tasks: Record<string, PlannerItem> = {};
  const validTaskKinds = new Set<PlannerItemKind>(['exam', 'assignment', 'quiz']);
  if (isRecord(raw.tasks)) {
    for (const [key, item] of Object.entries(raw.tasks)) {
      if (!isRecord(item)) continue;
      const id = asString(item.id, key).trim();
      const semesterId = asString(item.semesterId).trim();
      const title = asString(item.title).trim();
      const dueDate = asString(item.dueDate);
      if (!id || !semesterIds.has(semesterId) || !title || !isValidIsoDate(dueDate)) continue;
      const subId = asString(item.subjectId).trim();
      tasks[id] = {
        id,
        semesterId,
        subjectId: subId && subjects[subId] ? subId : undefined,
        kind: validTaskKinds.has(item.kind as PlannerItemKind) ? (item.kind as PlannerItemKind) : 'assignment',
        title: title.slice(0, 100),
        dueDate,
        note: asString(item.note).trim().slice(0, 200) || undefined,
        completed: Boolean(item.completed),
        createdAt: asString(item.createdAt, new Date().toISOString()),
      };
    }
  }

  const activeSemesterId = semesterIds.has(asString(raw.activeSemesterId))
    ? asString(raw.activeSemesterId)
    : semesters[0]!.id;

  const state: AppState = {
    version: 1,
    onboardingComplete: typeof raw.onboardingComplete === 'boolean' ? raw.onboardingComplete : true,
    isSampleData: Boolean(raw.isSampleData),
    activeSemesterId,
    semesters,
    subjects,
    slots,
    entries,
    tasks,
    settings: sanitizeSettings(raw.settings),
  };

  return {
    ok: true,
    state,
    summary: {
      semesters: semesters.length,
      subjects: Object.keys(subjects).length,
      slots: Object.keys(slots).length,
      entries: Object.keys(entries).length,
    },
  };
}

export function exportBackupJson(state: AppState): string {
  const payload: BackupPayload = {
    app: 'bunkly',
    version: 1,
    exportedAt: new Date().toISOString(),
    state,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseBackupJson(rawText: string): { ok: true; state: AppState; summary: BackupSummary } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'That file is not valid JSON.' };
  }
  if (!isRecord(parsed)) {
    return { ok: false, error: 'Expected a Bunkly backup JSON object.' };
  }
  // Support both wrapped `{ app: 'bunkly', state: ... }` and raw AppState objects
  const candidate = isRecord(parsed.state) ? parsed.state : parsed;
  if (parsed.app !== undefined && parsed.app !== 'bunkly') {
    return { ok: false, error: 'This JSON file does not appear to be a Bunkly backup.' };
  }
  return validateAppState(candidate);
}

/**
 * Neutralizes spreadsheet formula prefixes (=, +, -, @, tab, CR)
 * and applies RFC 4180 CSV quoting.
 */
export function csvCell(value: string | number | undefined | null): string {
  let text = value === undefined || value === null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) {
    text = `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function exportAttendanceCsv(state: AppState, semesterId: string): string {
  const header = [
    'Date',
    'Kind',
    'Subject Code',
    'Subject Name',
    'Substituted From',
    'Start Time',
    'End Time',
    'Room',
    'Units',
    'Status',
    'Note',
  ];

  const entries = Object.values(state.entries)
    .filter((e) => e.semesterId === semesterId && e.status !== 'unmarked')
    .sort((a, b) => a.date.localeCompare(b.date) || (a.startTime ?? '').localeCompare(b.startTime ?? ''));

  const lines = [header.map(csvCell).join(',')];
  for (const e of entries) {
    const subj = state.subjects[e.subjectId];
    const orig = e.substitutedFromSubjectId ? state.subjects[e.substitutedFromSubjectId] : undefined;
    lines.push(
      [
        e.date,
        e.kind,
        subj?.code ?? '',
        subj?.name ?? e.subjectId,
        orig?.name ?? '',
        e.startTime ?? '',
        e.endTime ?? '',
        e.room ?? '',
        e.units,
        e.status === 'duty' && e.leaveKind === 'medical' ? 'medical' : e.status,
        e.note ?? '',
      ]
        .map(csvCell)
        .join(','),
    );
  }
  return lines.join('\r\n');
}

export function buildTextSummary(
  semester: Semester,
  overallText: string,
  subjectLines: Array<{ code: string; name: string; attended: number; held: number; percentText: string; statusText: string }>,
): string {
  const lines = [
    `Bunkly — ${semester.name}`,
    `Overall: ${overallText}`,
    '',
    ...subjectLines.map(
      (s) =>
        `${s.code ? `${s.code} · ` : ''}${s.name}: ${s.attended}/${s.held} (${s.percentText}) — ${s.statusText}`,
    ),
  ];
  return lines.join('\n');
}
