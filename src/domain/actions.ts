import { addDays, createId, todayIso } from './dates';
import { clampTargetPercent } from './math';
import { createSampleState } from './sampleData';
import { scheduledEntryKey } from './schedule';
import { createBlankCompletedState, createEmptyState } from './storage';
import type {
  AppSettings,
  AppState,
  AttendanceEntry,
  AttendanceStatus,
  DayOfWeek,
  EntryStatus,
  Semester,
  Subject,
  SubjectCategory,
  SubjectColorId,
  TimetableSlot,
} from './types';

export type AppAction =
  | { type: 'LOAD_SAMPLE'; refToday?: string }
  | { type: 'COMPLETE_ONBOARDING_BLANK'; semesterName: string; targetPercent: number; startDate?: string; endDate?: string }
  | { type: 'REPLACE_STATE'; state: AppState }
  | { type: 'CLEAR_ALL_DATA' }
  | { type: 'UPDATE_SETTINGS'; patch: Partial<AppSettings> }
  | { type: 'CREATE_SEMESTER'; name: string; startDate: string; endDate: string; defaultTargetPercent: number }
  | { type: 'UPDATE_SEMESTER'; semesterId: string; patch: Partial<Pick<Semester, 'name' | 'startDate' | 'endDate' | 'defaultTargetPercent' | 'archived'>> }
  | { type: 'SET_ACTIVE_SEMESTER'; semesterId: string }
  | { type: 'DELETE_SEMESTER'; semesterId: string }
  | { type: 'TOGGLE_HOLIDAY'; semesterId: string; date: string; label?: string }
  | {
      type: 'UPSERT_SUBJECT';
      subject: {
        id?: string;
        semesterId: string;
        name: string;
        code: string;
        category: SubjectCategory;
        color: SubjectColorId;
        instructor?: string;
        defaultRoom?: string;
        targetPercent?: number;
        initialAttended: number;
        initialHeld: number;
        startDate: string;
        defaultUnits: number;
      };
    }
  | { type: 'ARCHIVE_SUBJECT'; subjectId: string; archived: boolean }
  | { type: 'DELETE_SUBJECT'; subjectId: string }
  | { type: 'RESET_SUBJECT_ATTENDANCE'; subjectId: string }
  | {
      type: 'UPSERT_SLOT';
      slot: {
        id?: string;
        semesterId: string;
        subjectId: string;
        dayOfWeek: DayOfWeek;
        startTime: string;
        endTime: string;
        room?: string;
        units: number;
        effectiveFrom?: string;
        effectiveUntil?: string;
      };
    }
  | { type: 'DELETE_SLOT'; slotId: string }
  | { type: 'COPY_DAY_SLOTS'; semesterId: string; fromDay: DayOfWeek; toDays: DayOfWeek[] }
  | {
      type: 'MARK_SCHEDULED';
      semesterId: string;
      date: string;
      slotId: string;
      subjectId: string;
      originalSubjectId: string;
      startTime: string;
      endTime: string;
      room?: string;
      units: number;
      status: EntryStatus;
      note?: string;
    }
  | {
      type: 'SUBSTITUTE_SCHEDULED';
      semesterId: string;
      date: string;
      slotId: string;
      originalSubjectId: string;
      newSubjectId: string;
      startTime: string;
      endTime: string;
      room?: string;
      units: number;
      status?: EntryStatus;
      note?: string;
    }
  | {
      type: 'SWAP_TWO_SLOTS';
      semesterId: string;
      date: string;
      slotA: { slotId: string; currentSubjectId: string; originalSubjectId: string; startTime: string; endTime: string; room?: string; units: number; status: EntryStatus };
      slotB: { slotId: string; currentSubjectId: string; originalSubjectId: string; startTime: string; endTime: string; room?: string; units: number; status: EntryStatus };
    }
  | { type: 'REVERT_SUBSTITUTION'; semesterId: string; date: string; slotId: string }
  | {
      type: 'ADD_EXTRA_CLASS';
      semesterId: string;
      date: string;
      subjectId: string;
      startTime: string;
      endTime: string;
      room?: string;
      units: number;
      status: EntryStatus;
      note?: string;
    }
  | {
      type: 'UPDATE_EXTRA_CLASS';
      entryId: string;
      patch: Partial<Pick<AttendanceEntry, 'subjectId' | 'startTime' | 'endTime' | 'room' | 'units' | 'status' | 'note'>>;
    }
  | { type: 'DELETE_EXTRA_CLASS'; entryId: string }
  | {
      type: 'BULK_MARK_DAY';
      semesterId: string;
      date: string;
      status: AttendanceStatus | 'unmarked';
      items: Array<{
        kind: 'scheduled' | 'extra';
        slotId?: string;
        entryId?: string;
        subjectId: string;
        originalSubjectId: string;
        startTime: string;
        endTime: string;
        room?: string;
        units: number;
      }>;
    }
  | { type: 'RESET_DAY'; semesterId: string; date: string }
  | { type: 'RESET_SEMESTER_ENTRIES'; semesterId: string };

export const UNDOABLE_ACTIONS = new Set<AppAction['type']>([
  'MARK_SCHEDULED',
  'SUBSTITUTE_SCHEDULED',
  'SWAP_TWO_SLOTS',
  'REVERT_SUBSTITUTION',
  'ADD_EXTRA_CLASS',
  'UPDATE_EXTRA_CLASS',
  'DELETE_EXTRA_CLASS',
  'BULK_MARK_DAY',
  'RESET_DAY',
  'DELETE_SUBJECT',
  'DELETE_SLOT',
  'RESET_SUBJECT_ATTENDANCE',
  'TOGGLE_HOLIDAY',
  'COPY_DAY_SLOTS',
]);

export function appReducer(state: AppState, action: AppAction): AppState {
  const nowIso = new Date().toISOString();

  switch (action.type) {
    case 'LOAD_SAMPLE': {
      const sample = createSampleState(action.refToday);
      // Preserve user's chosen theme/accent/timeFormat
      return {
        ...sample,
        settings: {
          ...sample.settings,
          theme: state.settings.theme,
          accent: state.settings.accent,
          timeFormat: state.settings.timeFormat,
          haptics: state.settings.haptics,
        },
      };
    }

    case 'COMPLETE_ONBOARDING_BLANK': {
      const fresh = createBlankCompletedState({
        semesterName: action.semesterName,
        targetPercent: clampTargetPercent(action.targetPercent),
        startDate: action.startDate,
        endDate: action.endDate,
      });
      return {
        ...fresh,
        settings: {
          ...fresh.settings,
          theme: state.settings.theme,
          accent: state.settings.accent,
          timeFormat: state.settings.timeFormat,
          haptics: state.settings.haptics,
        },
      };
    }

    case 'REPLACE_STATE':
      return action.state;

    case 'CLEAR_ALL_DATA': {
      const empty = createEmptyState();
      return {
        ...empty,
        settings: {
          ...empty.settings,
          theme: state.settings.theme,
          accent: state.settings.accent,
          timeFormat: state.settings.timeFormat,
          haptics: state.settings.haptics,
        },
      };
    }

    case 'UPDATE_SETTINGS':
      return {
        ...state,
        settings: {
          ...state.settings,
          ...action.patch,
          defaultTargetPercent:
            action.patch.defaultTargetPercent !== undefined
              ? clampTargetPercent(action.patch.defaultTargetPercent)
              : state.settings.defaultTargetPercent,
        },
      };

    case 'CREATE_SEMESTER': {
      const id = createId('sem');
      const sem: Semester = {
        id,
        name: action.name.trim() || 'New Semester',
        startDate: action.startDate,
        endDate: action.endDate < action.startDate ? action.startDate : action.endDate,
        defaultTargetPercent: clampTargetPercent(action.defaultTargetPercent),
        holidays: {},
        archived: false,
        createdAt: nowIso,
      };
      return {
        ...state,
        onboardingComplete: true,
        isSampleData: false,
        activeSemesterId: id,
        semesters: [...state.semesters, sem],
      };
    }

    case 'UPDATE_SEMESTER':
      return {
        ...state,
        semesters: state.semesters.map((s) =>
          s.id === action.semesterId
            ? {
                ...s,
                ...action.patch,
                defaultTargetPercent:
                  action.patch.defaultTargetPercent !== undefined
                    ? clampTargetPercent(action.patch.defaultTargetPercent)
                    : s.defaultTargetPercent,
              }
            : s,
        ),
      };

    case 'SET_ACTIVE_SEMESTER':
      if (!state.semesters.some((s) => s.id === action.semesterId)) return state;
      return { ...state, activeSemesterId: action.semesterId };

    case 'DELETE_SEMESTER': {
      if (state.semesters.length <= 1) return state;
      const semesters = state.semesters.filter((s) => s.id !== action.semesterId);
      const subjects = Object.fromEntries(
        Object.entries(state.subjects).filter(([, s]) => s.semesterId !== action.semesterId),
      );
      const slots = Object.fromEntries(
        Object.entries(state.slots).filter(([, s]) => s.semesterId !== action.semesterId),
      );
      const entries = Object.fromEntries(
        Object.entries(state.entries).filter(([, e]) => e.semesterId !== action.semesterId),
      );
      const activeSemesterId =
        state.activeSemesterId === action.semesterId ? semesters[0]!.id : state.activeSemesterId;
      return { ...state, semesters, subjects, slots, entries, activeSemesterId };
    }

    case 'TOGGLE_HOLIDAY':
      return {
        ...state,
        semesters: state.semesters.map((s) => {
          if (s.id !== action.semesterId) return s;
          const next = { ...s.holidays };
          if (next[action.date]) {
            delete next[action.date];
          } else {
            next[action.date] = action.label?.trim() || 'Holiday';
          }
          return { ...s, holidays: next };
        }),
      };

    case 'UPSERT_SUBJECT': {
      const id = action.subject.id ?? createId('sub');
      const existing = state.subjects[id];
      const initialHeld = Math.max(0, Math.round(action.subject.initialHeld));
      const initialAttended = Math.min(initialHeld, Math.max(0, Math.round(action.subject.initialAttended)));
      const subj: Subject = {
        id,
        semesterId: action.subject.semesterId,
        name: action.subject.name.trim(),
        code: action.subject.code.trim().toUpperCase(),
        category: action.subject.category,
        color: action.subject.color,
        instructor: action.subject.instructor?.trim() || undefined,
        defaultRoom: action.subject.defaultRoom?.trim() || undefined,
        targetPercent:
          action.subject.targetPercent !== undefined
            ? clampTargetPercent(action.subject.targetPercent)
            : undefined,
        initialAttended,
        initialHeld,
        startDate: action.subject.startDate || addDays(todayIso(), -14),
        defaultUnits: Math.max(1, Math.min(8, Math.round(action.subject.defaultUnits || 1))),
        archived: existing?.archived ?? false,
        createdAt: existing?.createdAt ?? nowIso,
      };
      return {
        ...state,
        onboardingComplete: true,
        isSampleData: false,
        subjects: { ...state.subjects, [id]: subj },
      };
    }

    case 'ARCHIVE_SUBJECT': {
      const existing = state.subjects[action.subjectId];
      if (!existing) return state;
      return {
        ...state,
        subjects: {
          ...state.subjects,
          [action.subjectId]: { ...existing, archived: action.archived },
        },
      };
    }

    case 'DELETE_SUBJECT': {
      if (!state.subjects[action.subjectId]) return state;
      const subjects = { ...state.subjects };
      delete subjects[action.subjectId];
      const slots = Object.fromEntries(
        Object.entries(state.slots).filter(([, s]) => s.subjectId !== action.subjectId),
      );
      const entries = Object.fromEntries(
        Object.entries(state.entries).filter(([, e]) => e.subjectId !== action.subjectId),
      );
      return { ...state, subjects, slots, entries };
    }

    case 'RESET_SUBJECT_ATTENDANCE': {
      const subj = state.subjects[action.subjectId];
      if (!subj) return state;
      const entries = Object.fromEntries(
        Object.entries(state.entries).filter(([, e]) => e.subjectId !== action.subjectId),
      );
      return {
        ...state,
        subjects: {
          ...state.subjects,
          [action.subjectId]: { ...subj, initialAttended: 0, initialHeld: 0 },
        },
        entries,
      };
    }

    case 'UPSERT_SLOT': {
      const id = action.slot.id ?? createId('sl');
      const slot: TimetableSlot = {
        id,
        semesterId: action.slot.semesterId,
        subjectId: action.slot.subjectId,
        dayOfWeek: action.slot.dayOfWeek,
        startTime: action.slot.startTime,
        endTime: action.slot.endTime,
        room: action.slot.room?.trim() || undefined,
        units: Math.max(1, Math.min(8, Math.round(action.slot.units || 1))),
        effectiveFrom: action.slot.effectiveFrom || undefined,
        effectiveUntil: action.slot.effectiveUntil || undefined,
      };
      return {
        ...state,
        slots: { ...state.slots, [id]: slot },
      };
    }

    case 'DELETE_SLOT': {
      if (!state.slots[action.slotId]) return state;
      const slots = { ...state.slots };
      delete slots[action.slotId];
      return { ...state, slots };
    }

    case 'COPY_DAY_SLOTS': {
      const sourceSlots = Object.values(state.slots).filter(
        (s) => s.semesterId === action.semesterId && s.dayOfWeek === action.fromDay,
      );
      if (sourceSlots.length === 0 || action.toDays.length === 0) return state;
      const nextSlots = { ...state.slots };
      for (const targetDay of action.toDays) {
        if (targetDay === action.fromDay) continue;
        // Replace target day's slots with clones of source day
        for (const [k, s] of Object.entries(nextSlots)) {
          if (s.semesterId === action.semesterId && s.dayOfWeek === targetDay) {
            delete nextSlots[k];
          }
        }
        for (const src of sourceSlots) {
          const newId = createId('sl');
          nextSlots[newId] = { ...src, id: newId, dayOfWeek: targetDay };
        }
      }
      return { ...state, slots: nextSlots };
    }

    case 'MARK_SCHEDULED': {
      const key = scheduledEntryKey(action.semesterId, action.date, action.slotId);
      const existing = state.entries[key];
      const isSub = action.subjectId !== action.originalSubjectId;

      if (action.status === 'unmarked' && !isSub && !action.note && !existing?.note) {
        if (!existing) return state;
        const nextEntries = { ...state.entries };
        delete nextEntries[key];
        return { ...state, entries: nextEntries };
      }

      const entry: AttendanceEntry = {
        id: key,
        semesterId: action.semesterId,
        date: action.date,
        kind: 'scheduled',
        slotId: action.slotId,
        subjectId: action.subjectId,
        substitutedFromSubjectId: isSub ? action.originalSubjectId : undefined,
        startTime: action.startTime,
        endTime: action.endTime,
        room: action.room,
        units: Math.max(1, Math.round(action.units || 1)),
        status: action.status,
        note: action.note !== undefined ? action.note.trim() || undefined : existing?.note,
        updatedAt: nowIso,
      };
      return { ...state, entries: { ...state.entries, [key]: entry } };
    }

    case 'SUBSTITUTE_SCHEDULED': {
      const key = scheduledEntryKey(action.semesterId, action.date, action.slotId);
      const existing = state.entries[key];
      const isSub = action.newSubjectId !== action.originalSubjectId;
      const entry: AttendanceEntry = {
        id: key,
        semesterId: action.semesterId,
        date: action.date,
        kind: 'scheduled',
        slotId: action.slotId,
        subjectId: action.newSubjectId,
        substitutedFromSubjectId: isSub ? action.originalSubjectId : undefined,
        startTime: action.startTime,
        endTime: action.endTime,
        room: action.room,
        units: Math.max(1, Math.round(action.units || 1)),
        status: action.status ?? existing?.status ?? 'unmarked',
        note: action.note !== undefined ? action.note.trim() || undefined : existing?.note,
        updatedAt: nowIso,
      };
      return { ...state, entries: { ...state.entries, [key]: entry } };
    }

    case 'SWAP_TWO_SLOTS': {
      const keyA = scheduledEntryKey(action.semesterId, action.date, action.slotA.slotId);
      const keyB = scheduledEntryKey(action.semesterId, action.date, action.slotB.slotId);
      const nextEntries = { ...state.entries };

      nextEntries[keyA] = {
        id: keyA,
        semesterId: action.semesterId,
        date: action.date,
        kind: 'scheduled',
        slotId: action.slotA.slotId,
        subjectId: action.slotB.currentSubjectId,
        substitutedFromSubjectId:
          action.slotB.currentSubjectId !== action.slotA.originalSubjectId
            ? action.slotA.originalSubjectId
            : undefined,
        startTime: action.slotA.startTime,
        endTime: action.slotA.endTime,
        room: action.slotA.room,
        units: action.slotA.units,
        status: action.slotA.status,
        note: 'Swapped slot',
        updatedAt: nowIso,
      };

      nextEntries[keyB] = {
        id: keyB,
        semesterId: action.semesterId,
        date: action.date,
        kind: 'scheduled',
        slotId: action.slotB.slotId,
        subjectId: action.slotA.currentSubjectId,
        substitutedFromSubjectId:
          action.slotA.currentSubjectId !== action.slotB.originalSubjectId
            ? action.slotB.originalSubjectId
            : undefined,
        startTime: action.slotB.startTime,
        endTime: action.slotB.endTime,
        room: action.slotB.room,
        units: action.slotB.units,
        status: action.slotB.status,
        note: 'Swapped slot',
        updatedAt: nowIso,
      };

      return { ...state, entries: nextEntries };
    }

    case 'REVERT_SUBSTITUTION': {
      const key = scheduledEntryKey(action.semesterId, action.date, action.slotId);
      if (!state.entries[key]) return state;
      const nextEntries = { ...state.entries };
      delete nextEntries[key];
      return { ...state, entries: nextEntries };
    }

    case 'ADD_EXTRA_CLASS': {
      const id = createId('extra');
      const entry: AttendanceEntry = {
        id,
        semesterId: action.semesterId,
        date: action.date,
        kind: 'extra',
        subjectId: action.subjectId,
        startTime: action.startTime,
        endTime: action.endTime,
        room: action.room?.trim() || undefined,
        units: Math.max(1, Math.min(8, Math.round(action.units || 1))),
        status: action.status,
        note: action.note?.trim() || undefined,
        updatedAt: nowIso,
      };
      return { ...state, entries: { ...state.entries, [id]: entry } };
    }

    case 'UPDATE_EXTRA_CLASS': {
      const existing = state.entries[action.entryId];
      if (!existing) return state;
      return {
        ...state,
        entries: {
          ...state.entries,
          [action.entryId]: {
            ...existing,
            ...action.patch,
            note:
              action.patch.note !== undefined
                ? action.patch.note.trim() || undefined
                : existing.note,
            updatedAt: nowIso,
          },
        },
      };
    }

    case 'DELETE_EXTRA_CLASS': {
      if (!state.entries[action.entryId]) return state;
      const nextEntries = { ...state.entries };
      delete nextEntries[action.entryId];
      return { ...state, entries: nextEntries };
    }

    case 'BULK_MARK_DAY': {
      const nextEntries = { ...state.entries };
      for (const item of action.items) {
        if (item.kind === 'scheduled' && item.slotId) {
          const key = scheduledEntryKey(action.semesterId, action.date, item.slotId);
          const existing = nextEntries[key];
          if (action.status === 'unmarked' && item.subjectId === item.originalSubjectId && !existing?.note) {
            delete nextEntries[key];
          } else {
            nextEntries[key] = {
              id: key,
              semesterId: action.semesterId,
              date: action.date,
              kind: 'scheduled',
              slotId: item.slotId,
              subjectId: item.subjectId,
              substitutedFromSubjectId:
                item.subjectId !== item.originalSubjectId ? item.originalSubjectId : undefined,
              startTime: item.startTime,
              endTime: item.endTime,
              room: item.room,
              units: item.units,
              status: action.status,
              note: existing?.note,
              updatedAt: nowIso,
            };
          }
        } else if (item.kind === 'extra' && item.entryId && nextEntries[item.entryId]) {
          nextEntries[item.entryId] = {
            ...nextEntries[item.entryId]!,
            status: action.status,
            updatedAt: nowIso,
          };
        }
      }
      return { ...state, entries: nextEntries };
    }

    case 'RESET_DAY': {
      const nextEntries = Object.fromEntries(
        Object.entries(state.entries).filter(
          ([, e]) => !(e.semesterId === action.semesterId && e.date === action.date),
        ),
      );
      return { ...state, entries: nextEntries };
    }

    case 'RESET_SEMESTER_ENTRIES': {
      const nextEntries = Object.fromEntries(
        Object.entries(state.entries).filter(([, e]) => e.semesterId !== action.semesterId),
      );
      const nextSubjects = Object.fromEntries(
        Object.entries(state.subjects).map(([id, s]) =>
          s.semesterId === action.semesterId
            ? [id, { ...s, initialAttended: 0, initialHeld: 0 }]
            : [id, s],
        ),
      );
      return { ...state, entries: nextEntries, subjects: nextSubjects };
    }
  }
}
