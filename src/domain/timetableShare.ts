import { isValidTime } from './dates';
import type {
  AppState,
  DayOfWeek,
  Semester,
  SubjectCategory,
  SubjectColorId,
} from './types';

export interface SharedTimetableSubject {
  ref: string;
  name: string;
  code: string;
  category: SubjectCategory;
  color: SubjectColorId;
  room?: string;
  units: number;
}

export interface SharedTimetableSlot {
  ref: string;
  dayOfWeek: DayOfWeek;
  startTime: string;
  endTime: string;
  room?: string;
  units: number;
}

export interface SharedTimetablePayload {
  v: 1;
  name: string;
  target: number;
  subjects: SharedTimetableSubject[];
  slots: SharedTimetableSlot[];
}

const PREFIX = 'BUNKLY1:';
const VALID_CATS = new Set<SubjectCategory>(['lecture', 'lab', 'tutorial', 'elective']);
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

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(encoded: string): string {
  const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/**
 * Encodes ONLY the semester's subjects and weekly timetable (never personal attendance marks)
 * into a compact share code classmates can paste directly over WhatsApp, Discord, or email.
 */
export function encodeTimetableShareCode(state: AppState, semester: Semester): string {
  const subjects = Object.values(state.subjects).filter(
    (s) => s.semesterId === semester.id && !s.archived,
  );
  const refById = new Map<string, string>();
  const sharedSubjects: SharedTimetableSubject[] = subjects.map((s, idx) => {
    const ref = `s${idx}`;
    refById.set(s.id, ref);
    return {
      ref,
      name: s.name,
      code: s.code,
      category: s.category,
      color: s.color,
      ...(s.defaultRoom ? { room: s.defaultRoom } : {}),
      units: s.defaultUnits,
    };
  });

  const sharedSlots: SharedTimetableSlot[] = [];
  for (const slot of Object.values(state.slots)) {
    if (slot.semesterId !== semester.id) continue;
    const ref = refById.get(slot.subjectId);
    if (!ref) continue;
    sharedSlots.push({
      ref,
      dayOfWeek: slot.dayOfWeek,
      startTime: slot.startTime,
      endTime: slot.endTime,
      ...(slot.room ? { room: slot.room } : {}),
      units: slot.units,
    });
  }

  const payload: SharedTimetablePayload = {
    v: 1,
    name: semester.name,
    target: semester.defaultTargetPercent,
    subjects: sharedSubjects,
    slots: sharedSlots,
  };

  return `${PREFIX}${toBase64Url(JSON.stringify(payload))}`;
}

export function decodeTimetableShareCode(
  rawInput: string,
): { ok: true; payload: SharedTimetablePayload } | { ok: false; error: string } {
  const trimmed = rawInput.trim();
  if (!trimmed.startsWith(PREFIX)) {
    return { ok: false, error: 'Share code must start with BUNKLY1:.' };
  }
  let parsed: unknown;
  try {
    const json = fromBase64Url(trimmed.slice(PREFIX.length).replace(/\s+/g, ''));
    parsed = JSON.parse(json);
  } catch {
    return { ok: false, error: 'Could not decode that share code. Check that the entire code was copied.' };
  }
  if (typeof parsed !== 'object' || parsed === null) {
    return { ok: false, error: 'Invalid share code format.' };
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.v !== 1 || !Array.isArray(obj.subjects) || !Array.isArray(obj.slots)) {
    return { ok: false, error: 'Unsupported or incomplete Bunkly timetable share code.' };
  }
  if (obj.subjects.length === 0) {
    return { ok: false, error: 'That share code contains no subjects.' };
  }

  const subjects: SharedTimetableSubject[] = [];
  const validRefs = new Set<string>();
  for (const s of obj.subjects) {
    if (typeof s !== 'object' || s === null) return { ok: false, error: 'Invalid subject entry in share code.' };
    const r = s as Record<string, unknown>;
    const ref = typeof r.ref === 'string' ? r.ref.trim() : '';
    const name = typeof r.name === 'string' ? r.name.trim().slice(0, 80) : '';
    if (!ref || !name || validRefs.has(ref)) continue;
    validRefs.add(ref);
    subjects.push({
      ref,
      name,
      code: typeof r.code === 'string' ? r.code.trim().slice(0, 20).toUpperCase() : '',
      category: VALID_CATS.has(r.category as SubjectCategory) ? (r.category as SubjectCategory) : 'lecture',
      color: VALID_COLORS.has(r.color as SubjectColorId) ? (r.color as SubjectColorId) : 'indigo',
      room: typeof r.room === 'string' && r.room.trim() ? r.room.trim().slice(0, 40) : undefined,
      units: typeof r.units === 'number' && Number.isFinite(r.units) ? Math.min(8, Math.max(1, Math.round(r.units))) : 1,
    });
  }

  const slots: SharedTimetableSlot[] = [];
  for (const sl of obj.slots) {
    if (typeof sl !== 'object' || sl === null) continue;
    const r = sl as Record<string, unknown>;
    const ref = typeof r.ref === 'string' ? r.ref.trim() : '';
    const dow = typeof r.dayOfWeek === 'number' ? Math.round(r.dayOfWeek) : -1;
    const startTime = typeof r.startTime === 'string' ? r.startTime : '';
    const endTime = typeof r.endTime === 'string' ? r.endTime : '';
    if (!validRefs.has(ref) || dow < 0 || dow > 6 || !isValidTime(startTime) || !isValidTime(endTime)) continue;
    slots.push({
      ref,
      dayOfWeek: dow as DayOfWeek,
      startTime,
      endTime,
      room: typeof r.room === 'string' && r.room.trim() ? r.room.trim().slice(0, 40) : undefined,
      units: typeof r.units === 'number' && Number.isFinite(r.units) ? Math.min(8, Math.max(1, Math.round(r.units))) : 1,
    });
  }

  const target =
    typeof obj.target === 'number' && Number.isFinite(obj.target)
      ? Math.min(100, Math.max(0, obj.target))
      : 75;

  return {
    ok: true,
    payload: {
      v: 1,
      name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim().slice(0, 80) : 'Imported Semester',
      target,
      subjects,
      slots,
    },
  };
}
