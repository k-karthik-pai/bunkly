import { useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Flame, Trophy } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  addMonths,
  formatMonthTitle,
  formatReadableDate,
  getMonthGrid,
  todayIso,
  WEEKDAY_SHORT,
} from '../domain/dates';
import { formatPercent } from '../domain/math';
import { computeInsights, resolveDayClasses, summarizeDay } from '../domain/schedule';
import { Button, Card, selectCls } from './ui';

export function CalendarView({ onOpenDate }: { onOpenDate: (iso: string) => void }) {
  const { state, activeSemester } = useStore();
  const today = todayIso();
  const now = useMemo(() => new Date(), []);
  const [ym, setYm] = useState({ year: now.getFullYear(), monthIndex0: now.getMonth() });
  const [subjectFilter, setSubjectFilter] = useState<string>('');
  const [previewDate, setPreviewDate] = useState<string>(today);

  const subjects = useMemo(
    () =>
      Object.values(state.subjects)
        .filter((s) => s.semesterId === activeSemester.id)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [state.subjects, activeSemester.id],
  );

  const grid = useMemo(() => getMonthGrid(ym.year, ym.monthIndex0), [ym]);

  const insights = useMemo(
    () => computeInsights(state, activeSemester, today, state.settings.dutyPolicy),
    [state, activeSemester, today],
  );

  const previewSummary = useMemo(
    () => summarizeDay(state, activeSemester, previewDate, subjectFilter || undefined),
    [state, activeSemester, previewDate, subjectFilter],
  );

  const previewClasses = useMemo(
    () =>
      resolveDayClasses(state, activeSemester.id, previewDate).filter(
        (c) => !subjectFilter || c.subjectId === subjectFilter,
      ),
    [state, activeSemester.id, previewDate, subjectFilter],
  );

  const maxWeeklyTotal = Math.max(1, ...insights.weeklyBars.map((b) => b.attended + b.absent));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
            {activeSemester.name}
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text)] mt-0.5">Calendar</h1>
        </div>
        {subjects.length > 0 && (
          <div className="w-full sm:w-56">
            <select
              aria-label="Filter calendar by subject"
              className={`${selectCls} h-9 text-xs`}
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
          </div>
        )}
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
            const sum = summarizeDay(state, activeSemester, cell.iso, subjectFilter || undefined);
            const dayNum = Number(cell.iso.slice(8, 10));
            const isToday = cell.iso === today;
            const isPicked = cell.iso === previewDate;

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
            Duty leave
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded bg-[var(--cancelled-soft)] border border-[var(--cancelled-border)]" />
            Cancelled
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded bg-[var(--bg-subtle)] border border-[var(--border-strong)]" />
            Holiday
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
                    {s?.code || s?.name} · {c.status}
                  </span>
                );
              })}
            </div>
          )}
        </div>
        <Button variant="secondary" size="sm" onClick={() => onOpenDate(previewDate)}>
          Open day
        </Button>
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
                  <div className="w-full max-w-[22px] flex flex-col justify-end rounded-md overflow-hidden bg-[var(--bg-subtle)]" style={{ height: Math.max(4, attH + absH) }}>
                    {total > 0 && absH > 0 && (
                      <div style={{ height: absH, backgroundColor: 'var(--below)' }} />
                    )}
                    {total > 0 && attH > 0 && (
                      <div style={{ height: attH, backgroundColor: 'var(--safe)' }} />
                    )}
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
    </div>
  );
}
