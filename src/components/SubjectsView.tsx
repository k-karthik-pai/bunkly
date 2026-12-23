import { useMemo, useState } from 'react';
import { BookOpen, CalendarRange, Copy, Plus, Printer, Search, Sparkles } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { buildTextSummary } from '../domain/backup';
import { formatRelativeDay, formatShortDate, formatTime, todayIso } from '../domain/dates';
import { computeSubjectForecast, SUBJECT_STARTER_PACKS } from '../domain/forecast';
import {
  computeOverallStats,
  computeSubjectStats,
  formatPercent,
  formatStatusSummary,
} from '../domain/math';
import { getEffectiveEntries } from '../domain/schedule';
import { getSubjectColor, SUBJECT_COLORS } from '../domain/theme';
import type { Subject } from '../domain/types';
import { shareOrCopyText } from '../services/native';
import { LeavePlannerSheet } from './LeavePlannerSheet';
import { AttendanceRing, ThresholdBar } from './ProgressBar';
import { SubjectDetailSheet } from './SubjectDetailSheet';
import { SubjectFormSheet } from './SubjectFormSheet';
import { Button, Card, inputCls, selectCls, TierBadge } from './ui';

type FilterKind = 'active' | 'below' | 'caution' | 'safe' | 'archived';
type SortKind = 'risk' | 'lowest' | 'highest' | 'name' | 'held';

export function SubjectsView({ onOpenDate }: { onOpenDate: (iso: string) => void }) {
  const { state, activeSemester, dispatch, notify } = useStore();
  const [filter, setFilter] = useState<FilterKind>('active');
  const [sortBy, setSortBy] = useState<SortKind>('risk');
  const [query, setQuery] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Subject | null>(null);
  const [inspectId, setInspectId] = useState<string | null>(null);
  const [leaveOpen, setLeaveOpen] = useState(false);

  const today = todayIso();

  const semesterSubjects = useMemo(
    () =>
      Object.values(state.subjects)
        .filter((s) => s.semesterId === activeSemester.id)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [state.subjects, activeSemester.id],
  );
  const allEntries = useMemo(
    () => getEffectiveEntries(state, activeSemester, today),
    [state, activeSemester, today],
  );

  const activeSubjects = useMemo(
    () => semesterSubjects.filter((s) => !s.archived),
    [semesterSubjects],
  );

  const overall = useMemo(
    () =>
      computeOverallStats(
        activeSubjects,
        allEntries,
        activeSemester.id,
        activeSemester.defaultTargetPercent,
        state.settings.dutyPolicy,
      ),
    [activeSubjects, allEntries, activeSemester.id, activeSemester.defaultTargetPercent, state.settings.dutyPolicy],
  );

  const rows = useMemo(
    () =>
      semesterSubjects.map((subject) => {
        const stats = computeSubjectStats(
          subject,
          allEntries,
          activeSemester.defaultTargetPercent,
          state.settings.dutyPolicy,
        );
        const forecast = computeSubjectForecast(state, activeSemester, subject, stats, today);
        return { subject, stats, forecast };
      }),
    [semesterSubjects, allEntries, state, activeSemester, today],
  );

  const counts = useMemo(() => {
    const active = rows.filter((r) => !r.subject.archived);
    return {
      active: active.length,
      below: active.filter((r) => r.stats.tier === 'below').length,
      caution: active.filter((r) => r.stats.tier === 'caution').length,
      safe: active.filter((r) => r.stats.tier === 'safe').length,
      archived: rows.filter((r) => r.subject.archived).length,
    };
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows
      .filter(({ subject, stats }) => {
        if (filter === 'archived') return subject.archived;
        if (subject.archived) return false;
        if (filter === 'below' && stats.tier !== 'below') return false;
        if (filter === 'caution' && stats.tier !== 'caution') return false;
        if (filter === 'safe' && stats.tier !== 'safe') return false;
        if (q) {
          return (
            subject.name.toLowerCase().includes(q) ||
            subject.code.toLowerCase().includes(q) ||
            (subject.instructor ?? '').toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'name') return a.subject.name.localeCompare(b.subject.name);
        if (sortBy === 'lowest') return (a.stats.percent ?? 101) - (b.stats.percent ?? 101);
        if (sortBy === 'highest') return (b.stats.percent ?? -1) - (a.stats.percent ?? -1);
        if (sortBy === 'held') return b.stats.held - a.stats.held;
        // default 'risk'
        const order = { below: 0, caution: 1, safe: 2, empty: 3 };
        const diff = order[a.stats.tier] - order[b.stats.tier];
        if (diff !== 0) return diff;
        return a.subject.name.localeCompare(b.subject.name);
      });
  }, [rows, filter, query, sortBy]);

  const inspectedSubject = inspectId ? state.subjects[inspectId] ?? null : null;

  const handleCopySummary = async () => {
    const summary = buildTextSummary(
      activeSemester,
      `${overall.attended}/${overall.held} (${formatPercent(overall.percent, 1)}) · ${formatStatusSummary(overall)}`,
      rows
        .filter((r) => !r.subject.archived)
        .map(({ subject, stats }) => ({
          code: subject.code,
          name: subject.name,
          attended: stats.attended,
          held: stats.held,
          percentText: formatPercent(stats.percent, 1),
          statusText: formatStatusSummary(stats),
        })),
    );
    const res = await shareOrCopyText(`${activeSemester.name} Attendance`, summary);
    if (res === 'copied') notify('Copied attendance summary', 'success');
    else if (res === 'failed') notify('Could not copy summary', 'danger');
  };

  const handleLoadPack = (packId: string) => {
    const pack = SUBJECT_STARTER_PACKS.find((p) => p.id === packId);
    if (!pack) return;
    dispatch(
      {
        type: 'BATCH_ADD_SUBJECTS',
        semesterId: activeSemester.id,
        startDate: activeSemester.startDate,
        subjects: pack.subjects.map((s, idx) => ({
          ...s,
          color: SUBJECT_COLORS[idx % SUBJECT_COLORS.length]!.id,
        })),
      },
      `Added ${pack.subjects.length} ${pack.label} subjects`,
    );
  };

  const filterChips: Array<{ id: FilterKind; label: string; count: number }> = [
    { id: 'active', label: 'All', count: counts.active },
    { id: 'below', label: 'Below', count: counts.below },
    { id: 'caution', label: 'Borderline', count: counts.caution },
    { id: 'safe', label: 'Safe', count: counts.safe },
    ...(counts.archived > 0 ? [{ id: 'archived' as FilterKind, label: 'Archived', count: counts.archived }] : []),
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3 no-print">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
            {activeSemester.name}
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text)] mt-0.5">Subjects</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {activeSubjects.length > 0 && (
            <>
              <Button variant="secondary" size="sm" onClick={() => setLeaveOpen(true)}>
                <CalendarRange className="h-3.5 w-3.5" />
                Plan leave
              </Button>
              <Button variant="secondary" size="sm" onClick={() => window.print()}>
                <Printer className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Print / PDF</span>
              </Button>
              <Button variant="secondary" size="sm" onClick={() => void handleCopySummary()}>
                <Copy className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Share summary</span>
              </Button>
            </>
          )}
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Add subject
          </Button>
        </div>
      </div>

      {/* Formal Print Header (hidden on screen, shown when printing / saving PDF) */}
      <div className="print-only space-y-2 pb-4 border-b border-gray-300">
        <div className="flex items-baseline justify-between">
          <h1 className="text-xl font-bold text-black">Bunkly Attendance Report — {activeSemester.name}</h1>
          <span className="text-xs text-gray-600">Generated {today}</span>
        </div>
        <p className="text-sm text-gray-800">
          Overall: <strong>{overall.attended}/{overall.held}</strong> ({formatPercent(overall.percent, 1)}) · Target {overall.targetPercent}% · {formatStatusSummary(overall)}
        </p>
        <table className="w-full text-xs border-collapse mt-3">
          <thead>
            <tr className="border-b border-gray-400 text-left">
              <th className="py-1.5 pr-2">Subject</th>
              <th className="py-1.5 pr-2">Code</th>
              <th className="py-1.5 pr-2 text-right">Attended</th>
              <th className="py-1.5 pr-2 text-right">Held</th>
              <th className="py-1.5 pr-2 text-right">DL/ML</th>
              <th className="py-1.5 pr-2 text-right">Canc.</th>
              <th className="py-1.5 pr-2 text-right">%</th>
              <th className="py-1.5">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows
              .filter((r) => !r.subject.archived)
              .map(({ subject, stats }) => (
                <tr key={subject.id} className="border-b border-gray-200">
                  <td className="py-1.5 pr-2 font-medium">{subject.name}</td>
                  <td className="py-1.5 pr-2">{subject.code || '—'}</td>
                  <td className="py-1.5 pr-2 text-right">{stats.attended}</td>
                  <td className="py-1.5 pr-2 text-right">{stats.held}</td>
                  <td className="py-1.5 pr-2 text-right">{stats.dutyUnits}/{stats.medicalUnits}</td>
                  <td className="py-1.5 pr-2 text-right">{stats.cancelledUnits}</td>
                  <td className="py-1.5 pr-2 text-right font-semibold">{formatPercent(stats.percent, 1)}</td>
                  <td className="py-1.5">{formatStatusSummary(stats)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      {/* Overall Summary Hero */}
      <Card className="p-5 no-print">
        <div className="flex items-center gap-5">
          <AttendanceRing
            percent={overall.percent}
            targetPercent={overall.targetPercent}
            tier={overall.tier}
            size={92}
            strokeWidth={8}
          />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-[var(--text)]">Overall attendance</h2>
              <TierBadge tier={overall.tier} label={formatStatusSummary(overall)} />
            </div>
            <p className="text-sm text-[var(--text-secondary)] tabular-nums">
              <strong className="text-[var(--text)] font-semibold">{overall.attended}</strong> attended of{' '}
              <strong className="text-[var(--text)] font-semibold">{overall.held}</strong> held · Target{' '}
              {overall.targetPercent}%
            </p>
            <ThresholdBar percent={overall.percent} targetPercent={overall.targetPercent} tier={overall.tier} height={8} />
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--text-muted)] tabular-nums pt-0.5">
              <span>{counts.active} active subjects</span>
              {counts.below > 0 && (
                <span className="text-[var(--below)] font-medium">
                  {counts.below} below target
                </span>
              )}
              {overall.cancelledUnits > 0 && <span>{overall.cancelledUnits} cancelled</span>}
              {overall.dutyUnits > 0 && <span>{overall.dutyUnits} duty leave</span>}
              {overall.medicalUnits > 0 && <span>{overall.medicalUnits} medical leave</span>}
            </div>
          </div>
        </div>
      </Card>

      {/* Filter Pills + Sort + Search */}
      {semesterSubjects.length > 0 && (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {filterChips.map((chip) => {
              const active = filter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setFilter(chip.id)}
                  className={`h-8 px-3 rounded-full text-xs font-medium border flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                    active
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                      : 'bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)]'
                  }`}
                >
                  {chip.label}
                  <span
                    className={`tabular-nums text-[11px] ${
                      active ? 'text-[var(--accent-fg)]/80' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {chip.count}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-2">
            <select
              aria-label="Sort subjects"
              className={`${selectCls} h-8 text-xs w-32`}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKind)}
            >
              <option value="risk">Risk first</option>
              <option value="lowest">Lowest %</option>
              <option value="highest">Highest %</option>
              <option value="name">Name A–Z</option>
              <option value="held">Most held</option>
            </select>
            {semesterSubjects.length >= 4 && (
              <div className="relative flex-1 sm:w-48">
                <Search className="h-3.5 w-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  className={`${inputCls} h-8 pl-8 text-xs`}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search subjects…"
                  aria-label="Search subjects"
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Subject Grid */}
      {filteredRows.length === 0 ? (
        <Card className="p-8 text-center space-y-4 no-print">
          <div className="h-11 w-11 rounded-2xl bg-[var(--bg-subtle)] text-[var(--text-muted)] flex items-center justify-center mx-auto">
            <BookOpen className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-[var(--text)]">
              {semesterSubjects.length === 0 ? 'No subjects added yet' : 'No matching subjects'}
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              {semesterSubjects.length === 0
                ? 'Add courses manually (with mid-semester counts if needed) or start from a template pack.'
                : 'Try changing the filter or search query.'}
            </p>
          </div>
          {semesterSubjects.length === 0 && (
            <div className="space-y-3">
              <Button
                variant="primary"
                onClick={() => {
                  setEditing(null);
                  setFormOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                Add your first subject
              </Button>
              <div className="pt-2 space-y-2">
                <p className="text-[11px] font-medium text-[var(--text-muted)] flex items-center justify-center gap-1">
                  <Sparkles className="h-3 w-3" />
                  Quick-add starter pack
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {SUBJECT_STARTER_PACKS.map((pack) => (
                    <Button key={pack.id} variant="secondary" size="sm" onClick={() => handleLoadPack(pack.id)}>
                      {pack.label}
                    </Button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 no-print">
          {filteredRows.map(({ subject, stats, forecast }) => {
            const colorMeta = getSubjectColor(subject.color);
            const nextHint = forecast.nextClass
              ? `${formatRelativeDay(forecast.nextClass.date, today) ?? formatShortDate(forecast.nextClass.date)} ${formatTime(forecast.nextClass.startTime, state.settings.timeFormat)}`
              : null;

            return (
              <button
                key={subject.id}
                type="button"
                onClick={() => setInspectId(subject.id)}
                className="text-left group cursor-pointer focus-visible:rounded-2xl"
              >
                <Card className="p-4 h-full space-y-3.5 transition-all group-hover:border-[var(--border-strong)] group-hover:shadow-[var(--shadow-md)]">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex items-start gap-2.5">
                      <span
                        className="h-3 w-3 rounded-full mt-1.5 shrink-0"
                        style={{ backgroundColor: colorMeta.swatch }}
                      />
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-[var(--text)] truncate group-hover:text-[var(--accent-text)] transition-colors">
                          {subject.name}
                        </h3>
                        <p className="text-[11px] text-[var(--text-muted)] truncate">
                          {[subject.code, subject.category === 'lab' ? `Lab (${subject.defaultUnits}h)` : subject.category]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                    </div>
                    <span className="text-xl font-bold tracking-tight tabular-nums text-[var(--text)] shrink-0">
                      {formatPercent(stats.percent, 1)}
                    </span>
                  </div>

                  <ThresholdBar
                    percent={stats.percent}
                    targetPercent={stats.targetPercent}
                    tier={stats.tier}
                    height={7}
                  />

                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0 space-y-0.5">
                      <span className="block text-[var(--text-secondary)] tabular-nums truncate">
                        {stats.attended}/{stats.held} classes
                        {subject.targetPercent !== undefined && ` · ${stats.targetPercent}% goal`}
                      </span>
                      {nextHint && (
                        <span className="block text-[10px] text-[var(--text-muted)] truncate">
                          Next: {nextHint}
                        </span>
                      )}
                    </div>
                    <TierBadge tier={stats.tier} label={formatStatusSummary(stats)} />
                  </div>
                </Card>
              </button>
            );
          })}
        </div>
      )}

      <SubjectFormSheet
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        editing={editing}
      />

      <SubjectDetailSheet
        subject={inspectedSubject}
        onClose={() => setInspectId(null)}
        onEdit={(s) => {
          setInspectId(null);
          setEditing(s);
          setFormOpen(true);
        }}
        onOpenDate={onOpenDate}
      />

      <LeavePlannerSheet open={leaveOpen} onClose={() => setLeaveOpen(false)} />
    </div>
  );
}
