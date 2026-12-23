import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  CalendarDays,
  CheckSquare,
  Moon,
  RotateCcw,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import { useStore } from './context/StoreContext';
import { addDays, todayIso } from './domain/dates';
import { computeOverallStats, formatPercent, formatStatusSummary } from './domain/math';
import { getEffectiveEntries } from './domain/schedule';
import type { NavTab } from './domain/types';
import { CalendarView } from './components/CalendarView';
import { LogoMark } from './components/Logo';
import { OnboardingView } from './components/OnboardingView';
import { SettingsView } from './components/SettingsView';
import { SubjectsView } from './components/SubjectsView';
import { TimetableView } from './components/TimetableView';
import { TodayView } from './components/TodayView';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof CheckSquare }> = [
  { id: 'today', label: 'Today', icon: CheckSquare },
  { id: 'subjects', label: 'Subjects', icon: BookOpen },
  { id: 'timetable', label: 'Timetable', icon: CalendarClock },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function App() {
  const {
    state,
    activeSemester,
    dispatch,
    undo,
    canUndo,
    toast,
    dismissToast,
    isDark,
    storageError,
    dismissStorageError,
  } = useStore();

  const [tab, setTab] = useState<NavTab>('today');
  const [selectedDate, setSelectedDate] = useState<string>(() => todayIso());

  const activeSubjects = useMemo(
    () => Object.values(state.subjects).filter((s) => s.semesterId === activeSemester.id && !s.archived),
    [state.subjects, activeSemester.id],
  );
  const overall = useMemo(
    () =>
      computeOverallStats(
        activeSubjects,
        getEffectiveEntries(state, activeSemester, todayIso()),
        activeSemester.id,
        activeSemester.defaultTargetPercent,
        state.settings.dutyPolicy,
      ),
    [activeSubjects, state, activeSemester],
  );

  // Keyboard shortcuts for fast desktop logging
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (tab === 'today') {
        if (e.key === 'ArrowLeft') setSelectedDate((d) => addDays(d, -1));
        if (e.key === 'ArrowRight') setSelectedDate((d) => addDays(d, 1));
        if (e.key.toLowerCase() === 't') setSelectedDate(todayIso());
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tab]);

  const openDateInToday = (iso: string) => {
    setSelectedDate(iso);
    setTab('today');
  };

  if (!state.onboardingComplete) {
    return (
      <>
        {storageError && (
          <div className="fixed top-3 left-1/2 -translate-x-1/2 z-50 max-w-md w-[calc(100%-24px)] flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--caution-soft)] border border-[var(--caution-border)] text-xs text-[var(--caution)] shadow-md">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span className="flex-1">{storageError}</span>
            <button type="button" onClick={dismissStorageError} aria-label="Dismiss warning" className="cursor-pointer">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        <OnboardingView onFinish={() => setTab('today')} />
      </>
    );
  }

  return (
    <div className="min-h-dvh flex flex-col md:flex-row bg-[var(--bg)] text-[var(--text)]">
      {/* Desktop Sidebar Rail */}
      <aside className="hidden md:flex md:flex-col md:w-60 lg:w-64 shrink-0 border-r border-[var(--border)] bg-[var(--surface)] md:sticky md:top-0 md:h-dvh px-3.5 py-5 safe-pt no-print">
        <div className="flex items-center justify-between px-2 mb-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <LogoMark size={30} />
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-tight text-[var(--text)] leading-tight">Bunkly</div>
              <div className="text-[11px] text-[var(--text-muted)] truncate">{activeSemester.name}</div>
            </div>
          </div>
          <button
            type="button"
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            onClick={() => dispatch({ type: 'UPDATE_SETTINGS', patch: { theme: isDark ? 'light' : 'dark' } })}
            className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)] cursor-pointer shrink-0"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>

        <nav aria-label="Main navigation" className="space-y-1 flex-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setTab(item.id)}
                className={`w-full h-10 px-3 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] font-semibold'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Quick overall readout */}
        <div className="mt-4 p-3.5 rounded-2xl bg-[var(--bg)] border border-[var(--border)] space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
            <span>Overall</span>
            <span className="tabular-nums">Goal {overall.targetPercent}%</span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span
              className={`text-xl font-bold tabular-nums ${
                overall.tier === 'below'
                  ? 'text-[var(--below)]'
                  : overall.tier === 'caution'
                    ? 'text-[var(--caution)]'
                    : overall.tier === 'safe'
                      ? 'text-[var(--safe)]'
                      : 'text-[var(--text)]'
              }`}
            >
              {formatPercent(overall.percent, 1)}
            </span>
            <span className="text-[11px] font-medium text-[var(--text-secondary)] truncate">
              {formatStatusSummary(overall)}
            </span>
          </div>
          {canUndo && (
            <button
              type="button"
              onClick={undo}
              className="mt-2 w-full h-8 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text)] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              Undo last action
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Compact Header */}
      <header className="md:hidden sticky top-0 z-30 flex items-center justify-between px-4 h-14 bg-[var(--bg)]/90 backdrop-blur-md border-b border-[var(--border)] safe-pt no-print">
        <div className="flex items-center gap-2 min-w-0">
          <LogoMark size={26} />
          <span className="text-sm font-bold tracking-tight text-[var(--text)]">Bunkly</span>
          <span className="text-[11px] font-semibold tabular-nums px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent-text)]">
            {formatPercent(overall.percent, 0)}
          </span>
        </div>
        <div className="flex items-center gap-1">
          {canUndo && (
            <button
              type="button"
              aria-label="Undo last action"
              onClick={undo}
              className="h-9 w-9 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            onClick={() => dispatch({ type: 'UPDATE_SETTINGS', patch: { theme: isDark ? 'light' : 'dark' } })}
            className="h-9 w-9 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] cursor-pointer"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Main Content Canvas */}
      <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 pt-5 pb-28 md:pb-10 md:pt-7">
        <div className={`${tab === 'timetable' ? 'max-w-7xl' : 'max-w-5xl'} mx-auto space-y-4`}>
          {storageError && (
            <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-[var(--caution-soft)] border border-[var(--caution-border)] text-xs text-[var(--caution)]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span className="flex-1">{storageError}</span>
              <button type="button" onClick={dismissStorageError} aria-label="Dismiss warning" className="cursor-pointer">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {tab === 'today' && (
            <TodayView
              selectedDate={selectedDate}
              onSelectDate={setSelectedDate}
              onGoToSubjects={() => setTab('subjects')}
              onGoToTimetable={() => setTab('timetable')}
            />
          )}
          {tab === 'subjects' && <SubjectsView onOpenDate={openDateInToday} />}
          {tab === 'timetable' && <TimetableView onGoToSubjects={() => setTab('subjects')} />}
          {tab === 'calendar' && <CalendarView onOpenDate={openDateInToday} />}
          {tab === 'settings' && <SettingsView />}
        </div>
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Primary navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[var(--surface)]/95 backdrop-blur-md border-t border-[var(--border)] safe-pb no-print"
      >
        <div className="grid grid-cols-5 h-16">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setTab(item.id)}
                className={`flex flex-col items-center justify-center gap-1 text-[10px] font-medium cursor-pointer transition-colors ${
                  active ? 'text-[var(--accent-text)] font-semibold' : 'text-[var(--text-muted)]'
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? 'stroke-[2.2]' : 'stroke-[1.75]'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Undo / Status Toast */}
      {toast && (
        <div className="fixed inset-x-0 bottom-20 md:bottom-6 z-40 flex justify-center px-4 pointer-events-none no-print">
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-auto animate-modal-in flex items-center gap-3 px-4 py-2.5 rounded-full bg-[var(--text)] text-[var(--surface)] text-xs font-medium shadow-[var(--shadow-lg)] max-w-full"
          >
            <span className="truncate">{toast.text}</span>
            {toast.canUndo && (
              <button
                type="button"
                onClick={undo}
                className="font-bold underline underline-offset-2 cursor-pointer shrink-0"
              >
                Undo
              </button>
            )}
            <button
              type="button"
              onClick={dismissToast}
              aria-label="Dismiss notification"
              className="opacity-70 hover:opacity-100 cursor-pointer shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
export default App;
