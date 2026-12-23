import { Ban, CalendarOff, CheckCheck, ExternalLink } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatReadableDate } from '../domain/dates';
import { resolveDayClasses } from '../domain/schedule';
import { Button, Sheet } from './ui';

export function CatchUpSheet({
  open,
  onClose,
  dates,
  onOpenDate,
}: {
  open: boolean;
  onClose: () => void;
  dates: string[];
  onOpenDate: (iso: string) => void;
}) {
  const { state, activeSemester, dispatch } = useStore();
  const ordered = [...dates].reverse(); // most recent first

  const markDay = (date: string, status: 'present' | 'cancelled') => {
    const classes = resolveDayClasses(state, activeSemester.id, date).filter((c) => c.status === 'unmarked');
    if (classes.length === 0) return;
    dispatch(
      {
        type: 'BULK_MARK_DAY',
        semesterId: activeSemester.id,
        date,
        status,
        items: classes.map((c) => ({
          kind: c.kind,
          slotId: c.slotId,
          entryId: c.entryId,
          subjectId: c.subjectId,
          originalSubjectId: c.originalSubjectId,
          startTime: c.startTime,
          endTime: c.endTime,
          room: c.room,
          units: c.units,
        })),
      },
      status === 'present' ? `Marked ${date} present` : `Marked ${date} cancelled`,
    );
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Catch up on unmarked days"
      subtitle="Clear missed days in one tap, or open a day to mark classes individually."
      maxWidth="max-w-lg"
    >
      {ordered.length === 0 ? (
        <p className="text-sm text-[var(--text-secondary)] py-4 text-center">You&apos;re all caught up!</p>
      ) : (
        <div className="space-y-2.5">
          {ordered.map((date) => {
            const unmarked = resolveDayClasses(state, activeSemester.id, date).filter(
              (c) => c.status === 'unmarked',
            );
            if (unmarked.length === 0) return null;
            return (
              <div
                key={date}
                className="p-3.5 rounded-2xl border border-[var(--border)] bg-[var(--bg)] space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[var(--text)]">
                      {formatReadableDate(date, { includeYear: true })}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                      {unmarked.length} unmarked ·{' '}
                      {unmarked
                        .map((c) => state.subjects[c.subjectId]?.code || state.subjects[c.subjectId]?.name)
                        .join(', ')}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      onClose();
                      onOpenDate(date);
                    }}
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open
                  </Button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Button size="sm" variant="primary" onClick={() => markDay(date, 'present')}>
                    <CheckCheck className="h-3.5 w-3.5" />
                    All present
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => markDay(date, 'cancelled')}>
                    <Ban className="h-3.5 w-3.5" />
                    All cancelled
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      dispatch(
                        { type: 'TOGGLE_HOLIDAY', semesterId: activeSemester.id, date, label: 'Holiday' },
                        `Marked ${date} as holiday`,
                      )
                    }
                  >
                    <CalendarOff className="h-3.5 w-3.5" />
                    Holiday
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Sheet>
  );
}
