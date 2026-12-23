import { addDays, formatIsoDate, todayIso } from './dates';
import type { AppSettings, AppState, Semester } from './types';

export const STORAGE_KEY = 'bunkly:state:v1';

export function createDefaultSettings(): AppSettings {
  return {
    theme: 'system',
    accent: 'slate',
    dutyPolicy: 'count_as_present',
    trackingMode: 'manual',
    showSunday: false,
    timeFormat: '12h',
    haptics: true,
    defaultTargetPercent: 75,
  };
}

export function createDefaultSemester(name = 'My Semester', now: Date = new Date()): Semester {
  const today = formatIsoDate(now);
  return {
    id: 'sem_default',
    name,
    startDate: addDays(today, -30),
    endDate: addDays(today, 90),
    defaultTargetPercent: 75,
    holidays: {},
    dayOverrides: {},
    archived: false,
    createdAt: now.toISOString(),
  };
}

export function createEmptyState(now: Date = new Date()): AppState {
  const sem = createDefaultSemester('Semester 1', now);
  return {
    version: 1,
    onboardingComplete: false,
    isSampleData: false,
    activeSemesterId: sem.id,
    semesters: [sem],
    subjects: {},
    slots: {},
    entries: {},
    tasks: {},
    settings: createDefaultSettings(),
  };
}

export function createBlankCompletedState(params: {
  semesterName: string;
  targetPercent: number;
  startDate?: string;
  endDate?: string;
}): AppState {
  const today = todayIso();
  const sem: Semester = {
    id: 'sem_1',
    name: params.semesterName.trim() || 'Semester 1',
    startDate: params.startDate ?? addDays(today, -14),
    endDate: params.endDate ?? addDays(today, 110),
    defaultTargetPercent: params.targetPercent,
    holidays: {},
    archived: false,
    createdAt: new Date().toISOString(),
  };
  return {
    version: 1,
    onboardingComplete: true,
    isSampleData: false,
    activeSemesterId: sem.id,
    semesters: [sem],
    subjects: {},
    slots: {},
    entries: {},
    settings: {
      ...createDefaultSettings(),
      defaultTargetPercent: params.targetPercent,
    },
  };
}
