import { useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Flame,
  Plus,
  Trash2,
  Trophy,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  addMonths,
  diffDays,
  formatMonthTitle,
  formatReadableDate,
  formatShortDate,
  getMonthGrid,
  todayIso,
  WEEKDAY_SHORT,
} from '../domain/dates';
import { computeSubjectStats, formatPercent } from '../domain/math';
import {
  computeInsights,
  getEffectiveEntries,
  resolveDayClasses,
  summarizeDay,
} from '../domain/schedule';
import { getSubjectColor } from '../domain/theme';
import type { PlannerItemKind } from '../domain/types';
import { Button, Card, Field, inputCls, selectCls, Sheet } from './ui';

export function CalendarView({ onOpenDate }: { onOpenDate: (iso: string) => void }) {
  const { state, activeSemester, dispatch } = useStore();
  const today = todayIso();
  const now = useMemo(() => new Date(), []);
  const [ym, setYm] = useState({ year: now.getFullYear(), monthIndex0: now.getMonth() });
  const [subjectFilter, setSubjectFilter] = useState<string>('');
  const [previewDate, setPreviewDate] = useState<string>(today);
  const [taskOpen, setTaskOpen] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskKind, setTaskKind] = useState<PlannerItemKind>('exam');
  const [taskDate, setTaskDate] = useState(today);
  const [taskSubjectId, setTaskSubjectId] = useState('');
  const [taskNote, setTaskNote] = useState('');

  const subjects = useMemo(
    () =>
      Object.values(state.subjects)
        .filter((s) => s.semesterId === activeSemester.id)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [state.subjects, activeSemester.id],
  );

  const effectiveEntries = useMemo(
    () => getEffectiveEntries(state, activeSemester, today),
    [state, activeSemester, today],
  );

  const grid = useMemo(() => getMonthGrid(ym.year, ym.monthIndex0), [ym]);

  const insights = useMemo(
    () => computeInsights(state, activeSemester, today, state.settings.dutyPolicy),
    [state, activeSemester, today],
  );

  const previewSummary = useMemo(
    () => summarizeDay(state, activeSemester, previewDate, subjectFilter || undefined, today),
    [state, activeSemester, previewDate, subjectFilter, today],
  );

  const previewClasses = useMemo(
    () =>
      resolveDayClasses(state, activeSemester.id, previewDate, today).filter(
        (c) => !subjectFilter || c.subjectId === subjectFilter,
      ),
    [state, activeSemester.id, previewDate, subjectFilter, today],
  );

  const tasks = useMemo(
    () =>
      Object.values(state.tasks ?? {})
        .filter((t) => t.semesterId === activeSemester.id && (!subjectFilter || t.subjectId === subjectFilter))
        .sort((a, b) => {
          if (a.completed !== b.completed) return a.completed ? 1 : -1;
          return a.dueDate.localeCompare(b.dueDate);
        }),
    [state.tasks, activeSemester.id, subjectFilter],
  );

  const taskDates = useMemo(() => {
    const set = new Set<string>();
    for (const t of tasks) if (!t.completed) set.add(t.dueDate);
    return set;
  }, [tasks]);

  const subjectBars = useMemo(
    () =>
      subjects
        .filter((s) => !s.archived)
        .map((subject) => ({
          subject,
          stats: computeSubjectStats(
            subject,
            effectiveEntries,
            activeSemester.defaultTargetPercent,
            state.settings.dutyPolicy,
          ),
        }))
        .sort((a, b) => (a.stats.percent ?? 101) - (b.stats.percent ?? 101)),
    [subjects, effectiveEntries, activeSemester.defaultTargetPercent, state.settings.dutyPolicy],
  );

  const maxWeeklyTotal = Math.max(1, ...insights.weeklyBars.map((b) => b.attended + b.absent));

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    dispatch(
      {
        type: 'UPSERT_TASK',
        task: {
          semesterId: activeSemester.id,
          subjectId: taskSubjectId || undefined,
          kind: taskKind,
          title: taskTitle,
          dueDate: taskDate,
          note: taskNote,
        },
      },
      `Added ${taskKind}: ${taskTitle.trim()}`,
    );
    setTaskTitle('');
    setTaskNote('');
    setTaskOpen(false);
  };

  const previewTasks = tasks.filter((t) => t.dueDate === previewDate);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
            {activeSemester.name}
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text)] mt-0.5">Calendar</h1>
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          {subjects.length > 0 && (
            <select
              aria-label="Filter calendar by subject"
              className={`${selectCls} h-9 text-xs flex-1 sm:w-52`}
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
            >
              <option value="">All subjects</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code ? `${s.code} · ` : ''}
                  {s.name}
                </option>
              ))}
            </select>
          )}
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setTaskDate(previewDate);
              setTaskSubjectId(subjectFilter || '');
              setTaskOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Exam / task
          </Button>
        </div>
      </div>

      {/* Month Grid Card */}
      <Card className="p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-[var(--text-secondary)]" />
            <h2 className="text-base font-semibold text-[var(--text)]">
              {formatMonthTitle(ym.year, ym.monthIndex0)}
            </h2>
          </div>
          <div className="flex items-center gap-1">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setYm({ year: now.getFullYear(), monthIndex0: now.getMonth() });
                setPreviewDate(today);
              }}
            >
              Today
            </Button>
            <Button
              size="icon"
              variant="ghost"
              aria-label="Previous month"
              onClick={() => setYm((c) => addMonths(c.year, c.monthIndex0, -1))}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              aria-label="Next month"
              onClick={() => setYm((c) => addMonths(c.year, c.monthIndex0, 1))}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1.5 text-center">
          {[1, 2, 3, 4, 5, 6, 0].map((d) => (
            <div key={d} className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)] py-1">
              {WEEKDAY_SHORT[d]}
            </div>
          ))}
          {grid.map((cell) => {
            const sum = summarizeDay(state, activeSemester, cell.iso, subjectFilter || undefined, today);
            const dayNum = Number(cell.iso.slice(8, 10));
            const isToday = cell.iso === today;
            const isPicked = cell.iso === previewDate;
            const hasTask = taskDates.has(cell.iso);

            const toneCls =
              sum.tone === 'all-present'
                ? 'bg-[var(--safe-soft)] text-[var(--safe)]'
                : sum.tone === 'all-absent'
                  ? 'bg-[var(--below-soft)] text-[var(--below)]'
                  : sum.tone === 'mixed'
                    ? 'bg-[var(--caution-soft)] text-[var(--caution)]'
                    : sum.tone === 'duty'
                      ? 'bg-[var(--duty-soft)] text-[var(--duty)]'
                      : sum.tone === 'cancelled'
                        ? 'bg-[var(--cancelled-soft)] text-[var(--cancelled)]'
                        : sum.tone === 'holiday'
                          ? 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                          : 'text-[var(--text)] hover:bg-[var(--surface-hover)]';

            return (
              <button
                key={cell.iso}
                type="button"
                onClick={() => setPreviewDate(cell.iso)}
                className={`h-11 sm:h-12 rounded-xl flex flex-col items-center justify-center gap-0.5 tabular-nums transition-all cursor-pointer relative ${
                  cell.inMonth ? toneCls : 'opacity-30 text-[var(--text-muted)]'
                } ${isPicked ? 'ring-2 ring-[var(--accent)] ring-offset-1 ring-offset-[var(--surface)] font-bold' : isToday ? 'ring-1 ring-[var(--border-strong)] font-semibold' : ''}`}
              >
                {cell.inMonth && hasTask && (
                  <span
                    className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-[var(--duty)]"
                    title="Exam or deadline"
                  />
                )}
                <span className="text-xs leading-none">{dayNum}</span>
                {cell.inMonth && (sum.totalLogged > 0 || sum.extra > 0) && (
                  <span className="text-[9px] font-semibold leading-none opacity-80">
                    {sum.present > 0 ? `${sum.present}P` : ''}
                    {sum.absent > 0 ? ` ${sum.absent}A` : ''}
                    {sum.present === 0 && sum.absent === 0 && sum.duty > 0 ? `${sum.duty}D` : ''}
                    {sum.present === 0 && sum.absent === 0 && sum.duty === 0 && sum.cancelled > 0 ? `${sum.cancelled}C` : ''}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-2 border-t border-[var(--border)] text-[11px] text-[var(--text-secondary)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded bg-[var(--safe-soft)] border border-[var(--safe-border)]" />
            All present
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded bg-[var(--caution-soft)] border border-[var(--caution-border)]" />
            Mixed
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded bg-[var(--below-soft)] border border-[var(--below-border)]" />
            Absent
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded bg-[var(--duty-soft)] border border-[var(--duty-border)]" />
            Duty / ML
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded bg-[var(--cancelled-soft)] border border-[var(--cancelled-border)]" />
            Cancelled
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded bg-[var(--bg-subtle)] border border-[var(--border-strong)]" />
            Holiday
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[var(--duty)]" />
            Exam / due
          </span>
        </div>
      </Card>

      {/* Selected Day Preview */}
      <Card className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <h3 className="text-sm font-semibold text-[var(--text)]">
            {formatReadableDate(previewDate, { includeYear: true })}
          </h3>
          {previewSummary.isHoliday ? (
            <p className="text-xs text-[var(--text-secondary)]">Holiday — {previewSummary.holidayLabel}</p>
          ) : previewClasses.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)]">No scheduled or logged classes for this filter.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {previewClasses.map((c) => {
                const s = state.subjects[c.subjectId];
                const badgeCls =
                  c.status === 'present'
                    ? 'bg-[var(--safe-soft)] text-[var(--safe)]'
                    : c.status === 'absent'
                      ? 'bg-[var(--below-soft)] text-[var(--below)]'
                      : c.status === 'duty'
                        ? 'bg-[var(--duty-soft)] text-[var(--duty)]'
                        : c.status === 'cancelled'
                          ? 'bg-[var(--cancelled-soft)] text-[var(--cancelled)] line-through'
                          : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]';
                return (
                  <span key={c.key} className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${badgeCls}`}>
                    {s?.code || s?.name} · {c.isAutoPresent ? 'auto P' : c.status}
                  </span>
                );
              })}
            </div>
          )}
          {previewTasks.length > 0 && (
            <p className="text-[11px] font-medium text-[var(--duty)]">
              Due: {previewTasks.map((t) => t.title).join(', ')}
            </p>
          )}
        </div>
        <Button variant="secondary" size="sm" onClick={() => onOpenDate(previewDate)}>
          Open day
        </Button>
      </Card>

      {/* Exams & Deadlines Planner */}
      <Card className="p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text)]">Exams & deadlines</h2>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Track mid-sems, quizzes, and assignments alongside your attendance calendar.
            </p>
          </div>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setTaskDate(previewDate);
              setTaskSubjectId(subjectFilter || '');
              setTaskOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Add
          </Button>
        </div>

        {tasks.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] py-2">No exams or assignments added yet.</p>
        ) : (
          <div className="space-y-2">
            {tasks.map((t) => {
              const subj = t.subjectId ? state.subjects[t.subjectId] : undefined;
              const daysLeft = diffDays(today, t.dueDate);
              const dueLabel =
                daysLeft === 0
                  ? 'Today'
                  : daysLeft === 1
                    ? 'Tomorrow'
                    : daysLeft > 1
                      ? `In ${daysLeft}d`
                      : `${Math.abs(daysLeft)}d ago`;
              const kindBadge =
                t.kind === 'exam'
                  ? 'bg-[var(--below-soft)] text-[var(--below)]'
                  : t.kind === 'quiz'
                    ? 'bg-[var(--caution-soft)] text-[var(--caution)]'
                    : 'bg-[var(--duty-soft)] text-[var(--duty)]';

              return (
                <div
                  key={t.id}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] ${
                    t.completed ? 'opacity-60' : ''
                  }`}
                >
                  <button
                    type="button"
                    aria-label={t.completed ? `Mark ${t.title} incomplete` : `Mark ${t.title} done`}
                    onClick={() => dispatch({ type: 'TOGGLE_TASK', taskId: t.id })}
                    className="text-[var(--accent-text)] cursor-pointer shrink-0"
                  >
                    {t.completed ? <CheckCircle2 className="h-4.5 w-4.5" /> : <Circle className="h-4.5 w-4.5 text-[var(--text-muted)]" />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded ${kindBadge}`}>
                        {t.kind}
                      </span>
                      <span className={`text-sm font-medium text-[var(--text)] truncate ${t.completed ? 'line-through' : ''}`}>
                        {t.title}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--text-muted)] tabular-nums mt-0.5">
                      {formatShortDate(t.dueDate)} · {dueLabel}
                      {subj ? ` · ${subj.name}` : ''}
                      {t.note ? ` · ${t.note}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete ${t.title}`}
                    onClick={() => dispatch({ type: 'DELETE_TASK', taskId: t.id }, `Deleted ${t.title}`)}
                    className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--below)] hover:bg-[var(--below-soft)] cursor-pointer shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Insights Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        <Card className="p-4 flex items-center gap-3.5">
          <div className="h-10 w-10 rounded-xl bg-[var(--safe-soft)] text-[var(--safe)] flex items-center justify-center shrink-0">
            <Flame className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[11px] font-medium text-[var(--text-muted)] uppercase tracking-wide">Current streak</p>
            <p className="text-xl font-bold text-[var(--text)] tabular-nums">
              {insights.currentStreakDays} {insights.currentStreakDays === 1 ? 'day' : 'days'}
            </p>
            <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">Best: {insights.bestStreakDays} days</p>
          </div>
        </Card>

        <Card className="p-4 flex items-center gap-3.5">
          <div className="h-10 w-10 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)] flex items-center justify-center shrink-0">
            <Trophy className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[11px] font-medium text-[var(--text-muted)] uppercase tracking-wide">Most consistent day</p>
            <p className="text-xl font-bold text-[var(--text)]">
              {insights.bestWeekday ? insights.bestWeekday.day : '—'}
            </p>
            <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
              {insights.bestWeekday
                ? `${formatPercent(insights.bestWeekday.percent, 0)} across ${insights.bestWeekday.held} units`
                : 'Log more classes'}
            </p>
          </div>
        </Card>

        {/* 6-week compact stacked bar chart */}
        <Card className="p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-medium text-[var(--text-muted)] uppercase tracking-wide">Last 6 weeks</p>
            <span className="text-[10px] text-[var(--text-muted)]">Attended / Absent</span>
          </div>
          <div className="grid grid-cols-6 gap-2 items-end h-16">
            {insights.weeklyBars.map((w) => {
              const total = w.attended + w.absent;
              const attH = Math.round((w.attended / maxWeeklyTotal) * 52);
              const absH = Math.round((w.absent / maxWeeklyTotal) * 52);
              return (
                <div
                  key={w.startIso}
                  className="flex flex-col items-center justify-end gap-1 h-full"
                  title={`${w.weekLabel}: ${w.attended} attended, ${w.absent} absent`}
                >
                  <div
                    className="w-full max-w-[22px] flex flex-col justify-end rounded-md overflow-hidden bg-[var(--bg-subtle)]"
                    style={{ height: Math.max(4, attH + absH) }}
                  >
                    {total > 0 && absH > 0 && <div style={{ height: absH, backgroundColor: 'var(--below)' }} />}
                    {total > 0 && attH > 0 && <div style={{ height: attH, backgroundColor: 'var(--safe)' }} />}
                  </div>
                  <span className="text-[9px] text-[var(--text-muted)] tabular-nums truncate w-full text-center">
                    {w.weekLabel.split(' ')[1]}
                  </span>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      {/* Subject Comparison Bars */}
      {subjectBars.length > 0 && (
        <Card className="p-4 sm:p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[var(--text)]">Subject comparison</h2>
          <div className="space-y-2.5">
            {subjectBars.map(({ subject, stats }) => {
              const cm = getSubjectColor(subject.color);
              const pct = stats.percent ?? 0;
              const barColor =
                stats.tier === 'below'
                  ? 'var(--below)'
                  : stats.tier === 'caution'
                    ? 'var(--caution)'
                    : stats.tier === 'safe'
                      ? 'var(--safe)'
                      : 'var(--border-strong)';
              return (
                <div key={subject.id} className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,2fr)_auto] items-center gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: cm.swatch }} />
                    <span className="text-xs font-medium text-[var(--text)] truncate">{subject.name}</span>
                  </div>
                  <div className="relative h-2.5 rounded-full bg-[var(--bg-subtle)]">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${Math.min(100, Math.max(0, pct))}%`, backgroundColor: barColor }}
                    />
                    <div
                      className="absolute top-[-2px] bottom-[-2px] w-[1.5px] bg-[var(--text)]/60"
                      style={{ left: `${stats.targetPercent}%` }}
                    />
                  </div>
                  <span className="text-xs font-semibold tabular-nums text-[var(--text)] w-12 text-right">
                    {formatPercent(stats.percent, 0)}
                  </span>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Add Exam / Deadline Sheet */}
      <Sheet open={taskOpen} onClose={() => setTaskOpen(false)} title="Add exam or deadline" maxWidth="max-w-sm">
        <form onSubmit={handleAddTask} className="space-y-4">
          <Field label="Title">
            <input
              className={inputCls}
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="e.g., Mid-Sem Exam, Lab 4 Report"
              required
              autoFocus
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Type">
              <select
                className={selectCls}
                value={taskKind}
                onChange={(e) => setTaskKind(e.target.value as PlannerItemKind)}
              >
                <option value="exam">Exam</option>
                <option value="assignment">Assignment</option>
                <option value="quiz">Quiz</option>
              </select>
            </Field>
            <Field label="Date">
              <input
                type="date"
                className={inputCls}
                value={taskDate}
                onChange={(e) => setTaskDate(e.target.value)}
                required
              />
            </Field>
          </div>
          <Field label="Subject (optional)">
            <select
              className={selectCls}
              value={taskSubjectId}
              onChange={(e) => setTaskSubjectId(e.target.value)}
            >
              <option value="">General</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code ? `${s.code} · ` : ''}
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Note (optional)">
            <input
              className={inputCls}
              value={taskNote}
              onChange={(e) => setTaskNote(e.target.value)}
              placeholder="Room, syllabus units, weightage"
              maxLength={120}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setTaskOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Add
            </Button>
          </div>
        </form>
      </Sheet>
    </div>
  );
}
