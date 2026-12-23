# Bunkline feature map & design notes

## Core features

- **Daily attendance (`Today`)**: Displays only classes scheduled for the selected date, with a horizontal week strip, jump-to-date picker, unmarked-day backlog indicator, holiday toggle, one-tap **Present / Absent / Cancelled / Duty** toggles, bulk **All present / All cancelled / Reset day**, and optional notes.
- **Real-world schedule handling**:
  - **Extra classes**: Log makeup or extra sessions on any date with custom time, room, unit weight, status, and note.
  - **Cancelled classes**: Excluded from total held classes while preserving date history.
  - **Substitutions & swaps**: Replace a scheduled slot's subject for a single date or swap two scheduled slots on the same day with full audit badge (`For CS206`).
- **Subjects & safe-bunk math (`Subjects`)**:
  - Exact integer cross-multiplication in **basis points** (`1% = 100 bp`, `100% = 10,000 bp`) eliminates floating-point rounding drift around boundaries like `75.00%`.
  - Handles multi-unit classes (e.g., 2-hour or 3-hour labs), custom per-subject target percentages, and **mid-semester baselines** (initial attended/held counts).
  - Handles edge cases honestly: `0/0` (`No classes yet`), `0%` target (`No minimum target`), and `100%` target with an existing absence (`100% unreachable`).
  - Per-subject **What-if simulator** ("Attend next +X / Skip next +Y") and **subject-specific monthly calendar**.
  - Filter by `All`, `Below`, `Borderline`, `Safe`, and `Archived`, search by name/code/instructor, and copy/share a formatted text summary.
- **Weekly timetable (`Timetable`)**:
  - Responsive layout: day-tab switcher on mobile, side-by-side weekly columns on desktop.
  - Overlapping time-slot conflict detection.
  - One-tap **Copy day schedule** to duplicate recurring lectures across weekdays.
- **Calendar & insights (`Calendar`)**:
  - Full monthly calendar across all subjects or filtered to a single subject.
  - Day summary preview and quick jump to edit any date.
  - Current/best clean-attendance streak, most consistent weekday, and a 6-week attended vs. absent breakdown.
- **Settings & portability (`Settings`)**:
  - System / Light / Dark modes plus five high-contrast palettes with subtle surface tinting (Graphite, Pine, Cobalt, Clay, Plum).
  - Multiple semesters with independent subjects, timetables, targets, and holidays.
  - Duty/medical leave policy (`Count as attended` or `Exclude from held total`).
  - Sunday toggle, 12h/24h clock, and haptic tap feedback.
  - Validated **JSON backup export/import** with pre-restore summary preview and **CSV export** with RFC 4180 quoting and spreadsheet formula-injection neutralization.
- **Undo & keyboard shortcuts**:
  - Up to 30 undoable actions via snackbar button, sidebar button, or `Ctrl+Z` / `Cmd+Z`.
  - Desktop shortcuts on `Today`: `←` / `→` switch day, `T` jumps to today.

## Current limitations

- **No push notifications or background lecture reminders** in this version (zero background permissions).
- **Local storage only**: Data does not auto-sync between devices; use **Export JSON backup** / **Import JSON** to transfer between phones.
- **iOS/Android store builds are unsigned**: CI produces installable Android debug APKs, unsigned Android release bundles, iOS Simulator builds, and unsigned iOS device bundles. Upload signing requires your own developer keys.
