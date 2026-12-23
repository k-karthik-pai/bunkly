import { useMemo, useState } from 'react';
import { BookOpen, Copy, Plus, Search } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { buildTextSummary } from '../domain/backup';
import {
  computeOverallStats,
  computeSubjectStats,
  formatPercent,
  formatStatusSummary,
} from '../domain/math';
import { getSubjectColor } from '../domain/theme';
import type { Subject } from '../domain/types';
import { shareOrCopyText } from '../services/native';
import { AttendanceRing, ThresholdBar } from './ProgressBar';
import { SubjectDetailSheet } from './SubjectDetailSheet';
import { SubjectFormSheet } from './SubjectFormSheet';
import { Button, Card, inputCls, TierBadge } from './ui';

type FilterKind = 'active' | 'below' | 'caution' | 'safe' | 'archived';

export function SubjectsView({ onOpenDate }: { onOpenDate: (iso: string) => void }) {
  const { state, activeSemester, notify } = useStore();
  const [filter, setFilter] = useState<FilterKind>('active');
  const [query, setQuery] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Subject | null>(null);
  const [inspectId, setInspectId] = useState<string | null>(null);

  const semesterSubjects = useMemo(
    () =>
      Object.values(state.subjects)
        .filter((s) => s.semesterId === activeSemester.id)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [state.subjects, activeSemester.id],
  );
  const allEntries = useMemo(() => Object.values(state.entries), [state.entries]);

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
      semesterSubjects.map((subject) => ({
        subject,
        stats: computeSubjectStats(
          subject,
          allEntries,
          activeSemester.defaultTargetPercent,
          state.settings.dutyPolicy,
        ),
      })),
    [semesterSubjects, allEntries, activeSemester.defaultTargetPercent, state.settings.dutyPolicy],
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
        // Put below-target subjects first so risks stand out immediately
        const order = { below: 0, caution: 1, safe: 2, empty: 3 };
        const diff = order[a.stats.tier] - order[b.stats.tier];
        if (diff !== 0) return diff;
        return a.subject.name.localeCompare(b.subject.name);
      });
  }, [rows, filter, query]);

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

  const filterChips: Array<{ id: FilterKind; label: string; count: number }> = [
    { id: 'active', label: 'All', count: counts.active },
    { id: 'below', label: 'Below', count: counts.below },
    { id: 'caution', label: 'Borderline', count: counts.caution },
    { id: 'safe', label: 'Safe', count: counts.safe },
    ...(counts.archived > 0 ? [{ id: 'archived' as FilterKind, label: 'Archived', count: counts.archived }] : []),
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
            {activeSemester.name}
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text)] mt-0.5">Subjects</h1>
        </div>
        <div className="flex items-center gap-2">
          {activeSubjects.length > 0 && (
            <Button variant="secondary" size="sm" onClick={() => void handleCopySummary()}>
              <Copy className="h-3.5 w-3.5" />
              Share summary
            </Button>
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

      {/* Overall Summary Hero */}
      <Card className="p-5">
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
            </div>
          </div>
        </div>
      </Card>

      {/* Filter Pills + Search */}
      {semesterSubjects.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
          {semesterSubjects.length >= 4 && (
            <div className="relative sm:w-52">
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
      )}

      {/* Subject Grid */}
      {filteredRows.length === 0 ? (
        <Card className="p-8 text-center space-y-3">
          <div className="h-11 w-11 rounded-2xl bg-[var(--bg-subtle)] text-[var(--text-muted)] flex items-center justify-center mx-auto">
            <BookOpen className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-[var(--text)]">
              {semesterSubjects.length === 0 ? 'No subjects added yet' : 'No matching subjects'}
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              {semesterSubjects.length === 0
                ? 'Add your courses with optional mid-semester attendance counts to start tracking immediately.'
                : 'Try changing the filter or search query.'}
            </p>
          </div>
          {semesterSubjects.length === 0 && (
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
          )}
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {filteredRows.map(({ subject, stats }) => {
            const colorMeta = getSubjectColor(subject.color);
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
                    <span className="text-[var(--text-secondary)] tabular-nums">
                      {stats.attended}/{stats.held} classes
                      {subject.targetPercent !== undefined && ` · ${stats.targetPercent}% goal`}
                    </span>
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
    </div>
  );
}
