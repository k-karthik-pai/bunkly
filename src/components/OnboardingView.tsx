import { useState } from 'react';
import { ArrowRight, CalendarCheck2, ShieldCheck, SlidersHorizontal, Sparkles } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { addDays, todayIso } from '../domain/dates';
import { LogoMark } from './Logo';
import { Button, Card, Field, inputCls } from './ui';

const TARGET_PRESETS = [65, 75, 80, 85];

export function OnboardingView({ onFinish }: { onFinish: () => void }) {
  const { dispatch } = useStore();
  const [step, setStep] = useState<'welcome' | 'setup'>('welcome');
  const [semesterName, setSemesterName] = useState('Spring 2026');
  const [target, setTarget] = useState(75);
  const [startDate, setStartDate] = useState(() => addDays(todayIso(), -14));
  const [endDate, setEndDate] = useState(() => addDays(todayIso(), 105));

  const startFresh = () => {
    dispatch(
      {
        type: 'COMPLETE_ONBOARDING_BLANK',
        semesterName: semesterName.trim() || 'Semester 1',
        targetPercent: target,
        startDate,
        endDate: endDate < startDate ? startDate : endDate,
      },
      'Semester ready — add your subjects',
    );
    onFinish();
  };

  const loadSample = () => {
    dispatch({ type: 'LOAD_SAMPLE' }, 'Loaded sample semester');
    onFinish();
  };

  return (
    <div className="min-h-dvh flex items-center justify-center px-5 py-10 bg-[var(--bg)] safe-pt safe-pb">
      <div className="w-full max-w-md space-y-6">
        <div className="flex items-center gap-3">
          <LogoMark size={40} />
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[var(--text)]">Bunkline</h1>
            <p className="text-xs text-[var(--text-secondary)]">By Kovlen · Free, offline, zero ads</p>
          </div>
        </div>

        {step === 'welcome' ? (
          <Card className="p-6 space-y-6">
            <div className="space-y-2.5">
              <h2 className="text-2xl font-bold tracking-tight leading-tight text-[var(--text)]">
                Know your attendance margin before you skip.
              </h2>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                Track daily classes from your timetable, handle cancelled, extra, and swapped lectures, and see exact safe bunks for every subject.
              </p>
            </div>

            <div className="space-y-3 pt-1">
              <div className="flex items-start gap-3">
                <div className="h-8 w-8 rounded-lg bg-[var(--accent-soft)] text-[var(--accent-text)] flex items-center justify-center shrink-0">
                  <CalendarCheck2 className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-medium text-[var(--text)]">Real-life college schedules</p>
                  <p className="text-xs text-[var(--text-secondary)]">Extra classes, cancelled lectures, substitutions, lab weights, and duty leave.</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="h-8 w-8 rounded-lg bg-[var(--accent-soft)] text-[var(--accent-text)] flex items-center justify-center shrink-0">
                  <SlidersHorizontal className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-medium text-[var(--text)]">Mid-semester friendly</p>
                  <p className="text-xs text-[var(--text-secondary)]">Start any day by entering existing counts per subject with exact integer math.</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="h-8 w-8 rounded-lg bg-[var(--accent-soft)] text-[var(--accent-text)] flex items-center justify-center shrink-0">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-medium text-[var(--text)]">Private on your device</p>
                  <p className="text-xs text-[var(--text-secondary)]">No accounts, no cloud tracking, no internet required. Export JSON or CSV anytime.</p>
                </div>
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              <Button variant="primary" size="lg" className="w-full" onClick={() => setStep('setup')}>
                Set up my semester
                <ArrowRight className="h-4 w-4" />
              </Button>
              <Button variant="secondary" size="lg" className="w-full" onClick={loadSample}>
                <Sparkles className="h-4 w-4" />
                Explore with sample semester
              </Button>
            </div>
          </Card>
        ) : (
          <Card className="p-6 space-y-5">
            <div className="space-y-1">
              <h2 className="text-lg font-bold tracking-tight text-[var(--text)]">Create your semester</h2>
              <p className="text-xs text-[var(--text-secondary)]">You can change all of this later or add more semesters.</p>
            </div>

            <div className="space-y-4">
              <Field label="Semester name">
                <input
                  className={inputCls}
                  value={semesterName}
                  onChange={(e) => setSemesterName(e.target.value)}
                  placeholder="e.g., Sem 4 · Spring 2026"
                  maxLength={60}
                />
              </Field>

              <Field label="Minimum attendance target" hint="Can be overridden per subject (e.g. 85% for labs).">
                <div className="grid grid-cols-4 gap-2 mb-2">
                  {TARGET_PRESETS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setTarget(p)}
                      className={`h-9 rounded-xl border text-xs font-semibold tabular-nums cursor-pointer transition-colors ${
                        target === p
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                          : 'bg-[var(--bg)] text-[var(--text)] border-[var(--border)] hover:bg-[var(--surface-hover)]'
                      }`}
                    >
                      {p}%
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={0.5}
                  className={`${inputCls} tabular-nums`}
                  value={target}
                  onChange={(e) => setTarget(Math.min(100, Math.max(0, Number(e.target.value) || 0)))}
                />
              </Field>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Start date">
                  <input
                    type="date"
                    className={inputCls}
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </Field>
                <Field label="End date">
                  <input
                    type="date"
                    className={inputCls}
                    value={endDate}
                    min={startDate}
                    onChange={(e) => setEndDate(e.target.value)}
                  />
                </Field>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <Button variant="ghost" onClick={() => setStep('welcome')}>
                Back
              </Button>
              <Button variant="primary" size="lg" className="flex-1" onClick={startFresh}>
                Continue to subjects
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </Card>
        )}

        <p className="text-center text-[11px] text-[var(--text-muted)]">
          Works on iOS, Android, and desktop · Apache 2.0 open source
        </p>
      </div>
    </div>
  );
}
