import { useRef, useState } from 'react';
import {
  Check,
  Download,
  FileSpreadsheet,
  Monitor,
  Moon,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { exportAttendanceCsv, exportBackupJson, parseBackupJson } from '../domain/backup';
import { addDays, todayIso } from '../domain/dates';
import { ACCENT_PALETTES } from '../domain/theme';
import type { DutyLeavePolicy, ThemeMode } from '../domain/types';
import { exportTextFile } from '../services/native';
import { Button, Card, ConfirmDialog, Field, inputCls, Sheet } from './ui';

export function SettingsView() {
  const { state, activeSemester, dispatch, notify } = useStore();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [newSemOpen, setNewSemOpen] = useState(false);
  const [semName, setSemName] = useState('');
  const [semTarget, setSemTarget] = useState(75);
  const [semStart, setSemStart] = useState(() => addDays(todayIso(), -7));
  const [semEnd, setSemEnd] = useState(() => addDays(todayIso(), 110));

  const [pendingImport, setPendingImport] = useState<{
    state: typeof state;
    summary: { semesters: number; subjects: number; slots: number; entries: number };
  } | null>(null);
  const [importError, setImportError] = useState('');

  const [confirmResetSem, setConfirmResetSem] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [confirmDeleteSem, setConfirmDeleteSem] = useState(false);

  const handleExportJson = async () => {
    const json = exportBackupJson(state);
    const filename = `bunkline-backup-${todayIso()}.json`;
    await exportTextFile(filename, json, 'application/json');
    notify('Backup exported', 'success');
  };

  const handleExportCsv = async () => {
    const csv = exportAttendanceCsv(state, activeSemester.id);
    const safeName = activeSemester.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const filename = `bunkline-${safeName || 'attendance'}-${todayIso()}.csv`;
    await exportTextFile(filename, csv, 'text/csv;charset=utf-8');
    notify('CSV exported', 'success');
  };

  const handlePickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError('');
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setImportError('File is too large (max 10 MB).');
      return;
    }
    const text = await file.text();
    const res = parseBackupJson(text);
    if (!res.ok) {
      setImportError(res.error);
      return;
    }
    setPendingImport({ state: res.state, summary: res.summary });
  };

  const themeOptions: Array<{ id: ThemeMode; label: string; icon: typeof Sun }> = [
    { id: 'system', label: 'System', icon: Monitor },
    { id: 'light', label: 'Light', icon: Sun },
    { id: 'dark', label: 'Dark', icon: Moon },
  ];

  return (
    <div className="space-y-5 max-w-2xl">
      <div>
        <p className="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">Preferences</p>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text)] mt-0.5">Settings</h1>
      </div>

      {/* Appearance */}
      <Card className="p-5 space-y-5">
        <div className="space-y-2.5">
          <h2 className="text-sm font-semibold text-[var(--text)]">Appearance</h2>
          <div className="grid grid-cols-3 gap-2">
            {themeOptions.map((opt) => {
              const Icon = opt.icon;
              const active = state.settings.theme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => dispatch({ type: 'UPDATE_SETTINGS', patch: { theme: opt.id } })}
                  className={`h-10 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                    active
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                      : 'bg-[var(--bg)] text-[var(--text)] border-[var(--border)] hover:bg-[var(--surface-hover)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2.5">
          <h3 className="text-xs font-medium text-[var(--text-secondary)]">Theme palette & surface tint</h3>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {ACCENT_PALETTES.map((pal) => {
              const active = state.settings.accent === pal.id;
              return (
                <button
                  key={pal.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => dispatch({ type: 'UPDATE_SETTINGS', patch: { accent: pal.id } })}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2 ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border)] bg-[var(--bg)] hover:bg-[var(--surface-hover)]'
                  }`}
                >
                  <span
                    className="h-5 w-5 rounded-full flex items-center justify-center text-white shrink-0"
                    style={{ backgroundColor: pal.preview }}
                  >
                    {active && <Check className="h-3 w-3" />}
                  </span>
                  <span className="text-xs font-semibold text-[var(--text)] truncate">{pal.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </Card>

      {/* Semester & Attendance Rules */}
      <Card className="p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[var(--text)]">Semesters & rules</h2>
          <Button variant="secondary" size="sm" onClick={() => setNewSemOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            New semester
          </Button>
        </div>

        <div className="space-y-2">
          {state.semesters.map((sem) => {
            const active = sem.id === activeSemester.id;
            return (
              <button
                key={sem.id}
                type="button"
                onClick={() => dispatch({ type: 'SET_ACTIVE_SEMESTER', semesterId: sem.id }, `Switched to ${sem.name}`)}
                className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-left cursor-pointer transition-colors ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border)] bg-[var(--bg)] hover:bg-[var(--surface-hover)]'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--text)] truncate">{sem.name}</p>
                  <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                    {sem.startDate} to {sem.endDate} · Target {sem.defaultTargetPercent}%
                  </p>
                </div>
                {active && (
                  <span className="text-[11px] font-semibold text-[var(--accent-text)] shrink-0">Active</span>
                )}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[var(--border)]">
          <Field label="Default target % (active semester)">
            <input
              type="number"
              min={0}
              max={100}
              step={0.5}
              className={`${inputCls} tabular-nums`}
              value={activeSemester.defaultTargetPercent}
              onChange={(e) =>
                dispatch({
                  type: 'UPDATE_SEMESTER',
                  semesterId: activeSemester.id,
                  patch: { defaultTargetPercent: Math.min(100, Math.max(0, Number(e.target.value) || 0)) },
                })
              }
            />
          </Field>
          <Field label="Duty / medical leave policy">
            <select
              className={inputCls}
              value={state.settings.dutyPolicy}
              onChange={(e) =>
                dispatch({
                  type: 'UPDATE_SETTINGS',
                  patch: { dutyPolicy: e.target.value as DutyLeavePolicy },
                })
              }
            >
              <option value="count_as_present">Count as attended</option>
              <option value="exclude">Exclude from held total</option>
            </select>
          </Field>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
          <label className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs font-medium text-[var(--text)] cursor-pointer">
            <span>Show Sunday</span>
            <input
              type="checkbox"
              checked={state.settings.showSunday}
              onChange={(e) => dispatch({ type: 'UPDATE_SETTINGS', patch: { showSunday: e.target.checked } })}
              className="accent-[var(--accent)] h-4 w-4"
            />
          </label>
          <label className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs font-medium text-[var(--text)] cursor-pointer">
            <span>24-hour clock</span>
            <input
              type="checkbox"
              checked={state.settings.timeFormat === '24h'}
              onChange={(e) =>
                dispatch({
                  type: 'UPDATE_SETTINGS',
                  patch: { timeFormat: e.target.checked ? '24h' : '12h' },
                })
              }
              className="accent-[var(--accent)] h-4 w-4"
            />
          </label>
          <label className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs font-medium text-[var(--text)] cursor-pointer">
            <span>Tap haptics</span>
            <input
              type="checkbox"
              checked={state.settings.haptics}
              onChange={(e) => dispatch({ type: 'UPDATE_SETTINGS', patch: { haptics: e.target.checked } })}
              className="accent-[var(--accent)] h-4 w-4"
            />
          </label>
        </div>

        {state.semesters.length > 1 && (
          <div className="pt-1">
            <Button variant="ghost" size="sm" onClick={() => setConfirmDeleteSem(true)}>
              <Trash2 className="h-3.5 w-3.5" />
              Delete active semester
            </Button>
          </div>
        )}
      </Card>

      {/* Data Backup & Reset */}
      <Card className="p-5 space-y-4">
        <div className="space-y-0.5">
          <h2 className="text-sm font-semibold text-[var(--text)]">Backup & data portability</h2>
          <p className="text-xs text-[var(--text-secondary)]">
            All data lives locally on this device. Export a JSON snapshot anytime to move between phones.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => void handleExportJson()}>
            <Download className="h-3.5 w-3.5" />
            Export JSON backup
          </Button>
          <Button variant="secondary" size="sm" onClick={() => fileRef.current?.click()}>
            <Upload className="h-3.5 w-3.5" />
            Import JSON
          </Button>
          <Button variant="secondary" size="sm" onClick={() => void handleExportCsv()}>
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Export CSV
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => void handlePickFile(e)}
          />
        </div>

        {importError && <p className="text-xs font-medium text-[var(--below)]">{importError}</p>}

        <div className="flex flex-wrap gap-2 pt-3 border-t border-[var(--border)]">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => dispatch({ type: 'LOAD_SAMPLE' }, 'Loaded sample semester')}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Load sample semester
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setConfirmResetSem(true)}>
            <RotateCcw className="h-3.5 w-3.5" />
            Reset semester marks
          </Button>
          <Button variant="danger" size="sm" onClick={() => setConfirmClearAll(true)}>
            <Trash2 className="h-3.5 w-3.5" />
            Clear all data
          </Button>
        </div>
      </Card>

      {/* Privacy & Open Source */}
      <Card className="p-5 flex items-start gap-3">
        <div className="h-9 w-9 rounded-xl bg-[var(--safe-soft)] text-[var(--safe)] flex items-center justify-center shrink-0">
          <ShieldCheck className="h-4.5 w-4.5" />
        </div>
        <div className="space-y-1 text-xs text-[var(--text-secondary)] leading-relaxed">
          <p className="text-sm font-semibold text-[var(--text)]">Bunkline by Kovlen</p>
          <p>
            Free, ad-free, open source under Apache 2.0. Zero accounts, zero analytics, zero cloud servers. Available on iOS, Android, and as an installable web app.
          </p>
        </div>
      </Card>

      {/* New Semester Sheet */}
      <Sheet open={newSemOpen} onClose={() => setNewSemOpen(false)} title="Create new semester" maxWidth="max-w-sm">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!semName.trim()) return;
            dispatch(
              {
                type: 'CREATE_SEMESTER',
                name: semName,
                startDate: semStart,
                endDate: semEnd,
                defaultTargetPercent: semTarget,
              },
              `Created ${semName.trim()}`,
            );
            setSemName('');
            setNewSemOpen(false);
          }}
        >
          <Field label="Semester name">
            <input
              className={inputCls}
              value={semName}
              onChange={(e) => setSemName(e.target.value)}
              placeholder="e.g., Sem 5 · Fall 2026"
              required
              autoFocus
            />
          </Field>
          <Field label="Default attendance target %">
            <input
              type="number"
              min={0}
              max={100}
              step={0.5}
              className={`${inputCls} tabular-nums`}
              value={semTarget}
              onChange={(e) => setSemTarget(Math.min(100, Math.max(0, Number(e.target.value) || 0)))}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Start date">
              <input type="date" className={inputCls} value={semStart} onChange={(e) => setSemStart(e.target.value)} />
            </Field>
            <Field label="End date">
              <input type="date" className={inputCls} value={semEnd} min={semStart} onChange={(e) => setSemEnd(e.target.value)} />
            </Field>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setNewSemOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Create
            </Button>
          </div>
        </form>
      </Sheet>

      <ConfirmDialog
        open={Boolean(pendingImport)}
        title="Restore backup?"
        description={
          pendingImport
            ? `Replaces current device data with ${pendingImport.summary.semesters} semester(s), ${pendingImport.summary.subjects} subjects, ${pendingImport.summary.slots} timetable slots, and ${pendingImport.summary.entries} logged records.`
            : ''
        }
        confirmLabel="Restore backup"
        onConfirm={() => {
          if (pendingImport) {
            dispatch({ type: 'REPLACE_STATE', state: pendingImport.state }, 'Backup restored');
          }
        }}
        onCancel={() => setPendingImport(null)}
      />

      <ConfirmDialog
        open={confirmResetSem}
        title="Reset attendance for active semester?"
        description={`Clears all logged marks and subject baselines in "${activeSemester.name}". Your subjects and timetable stay intact.`}
        confirmLabel="Reset marks"
        danger
        onConfirm={() =>
          dispatch({ type: 'RESET_SEMESTER_ENTRIES', semesterId: activeSemester.id }, 'Semester attendance reset')
        }
        onCancel={() => setConfirmResetSem(false)}
      />

      <ConfirmDialog
        open={confirmDeleteSem}
        title={`Delete ${activeSemester.name}?`}
        description="Permanently deletes this semester, its subjects, timetable, and logged records."
        confirmLabel="Delete semester"
        danger
        onConfirm={() =>
          dispatch({ type: 'DELETE_SEMESTER', semesterId: activeSemester.id }, 'Semester deleted')
        }
        onCancel={() => setConfirmDeleteSem(false)}
      />

      <ConfirmDialog
        open={confirmClearAll}
        title="Clear all Bunkline data?"
        description="Removes every semester, subject, timetable slot, and attendance record on this device and returns to setup."
        confirmLabel="Clear everything"
        danger
        onConfirm={() => dispatch({ type: 'CLEAR_ALL_DATA' })}
        onCancel={() => setConfirmClearAll(false)}
      />
    </div>
  );
}
