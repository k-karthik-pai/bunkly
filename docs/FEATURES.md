# Bunkly feature map & design notes

Bunkly brings together the core workflows students rely on across BunkWell, BunkMate, RollCall, Cmpus, and Classly — while remaining free, ad-free, offline-first, and account-free.

## Core features

- **Daily attendance (`Today`)**:
  - Timetable-driven daily class list with a horizontal week strip, jump-to-date picker, **Live now / Up next** status chips, and unmarked `P→ / A→` impact previews.
  - One-tap **Present / Absent / Cancelled / Duty**, with optional **Medical Leave (ML)** vs. **Duty Leave (DL)** tagging inside the slot editor.
  - Bulk **All present / All cancelled / Reset day**, holiday toggle, and a **Catch-up queue** for clearing unmarked earlier days in one tap.
  - **Real-world schedule handling:** add **extra makeup classes**, **substitute** a professor's slot, **swap** two classes on the same day, or set a **make-up day weekday override** (e.g., *"Saturday follows Monday's schedule"*).
  - **Optional Auto-Present mode** (predictive tracking): assumes non-holiday scheduled classes up to today are Present until you log a skip, cancellation, or leave.
  - Subtle reminder bar when an uncompleted exam, quiz, or assignment is due within 3 days.
- **Trip & leave planner**:
  - Pick any single day or date range (e.g., Tomorrow, Next 3 days, Next 5 days, custom range) and preview exact **before → after** attendance impact across every affected subject using your real timetable.
  - One-tap **Holiday**, **Duty leave**, or **Mark absent** across the range with full undo.
- **Subjects & safe-bunk math (`Subjects`)**:
  - Exact integer cross-multiplication in **basis points** (`1% = 100 bp`, `100% = 10,000 bp`) eliminates floating-point rounding drift around thresholds like `75.00%`.
  - Supports **multi-unit lab weights** (showing both unit margin and full lab session count), custom per-subject target %, **mid-semester baselines**, and quick-add **starter packs** (CS, ECE, Commerce, Sciences).
  - **Semester forecast**: projects remaining scheduled classes through semester end (excluding holidays), reporting max possible %, minimum units needed to finish at target, and whether recovery is still mathematically possible.
  - **What-if simulator** (*Attend next +X / Skip next +Y*) and **subject-specific monthly calendar**.
  - Filter (`All`, `Below`, `Borderline`, `Safe`, `Archived`), sort (`Risk first`, `Lowest %`, `Highest %`, `Name A–Z`, `Most held`), search, **next class hint**, shareable text summary, and **Print / PDF formal report** (`@media print`).
- **Weekly timetable & sharing (`Timetable`)**:
  - Day-tab switcher on mobile, side-by-side weekly columns on desktop, overlapping time-slot conflict detection, and one-tap **Copy day schedule**.
  - **Offline timetable share codes (`BUNKLY1:`):** share subjects and weekly slots with classmates (personal attendance marks are never included) and import as a new semester or merge into the active semester.
  - **RFC 5545 `.ics` calendar export** (with `RRULE` weekly recurrence and holiday `EXDATE`s) for Apple Calendar, Google Calendar, and Outlook reminders.
- **Calendar, exams & insights (`Calendar`)**:
  - Full monthly calendar (all subjects or filtered to one subject) with day preview, holiday labels, and exam/deadline dots.
  - **Exams & deadlines tracker** (mid-sems, quizzes, assignments linked to subjects with countdowns and completion toggles).
  - Current/best clean-attendance streak, most consistent weekday, 6-week attended vs. absent stacked bars, and **subject comparison** bar list.
- **Settings & portability (`Settings`)**:
  - System / Light / Dark modes plus five high-contrast palettes with subtle surface tinting (Graphite, Pine, Cobalt, Clay, Plum).
  - Multiple semesters (create, switch, **edit name/dates/target**, delete) and a **Holidays & breaks** range manager.
  - Duty/medical leave policy (`Count as attended` or `Exclude from held total`), Sunday toggle, 12h/24h clock, haptic feedback, and local storage usage indicator.
  - Validated **JSON backup export/import** with pre-restore preview, **CSV export** with RFC 4180 quoting and spreadsheet formula-injection neutralization, and a React **ErrorBoundary** with raw backup download recovery.
- **Undo & keyboard shortcuts**:
  - Up to 30 undoable actions via snackbar button, sidebar button, or `Ctrl+Z` / `Cmd+Z`.
  - Desktop shortcuts on `Today`: `←` / `→` switch day, `T` jumps to today.

## Current limitations

- **No push notifications or background lecture reminders** inside the app itself (export `.ics` to Apple/Google Calendar for native OS alerts without granting background permissions).
- **Local storage only**: Data does not auto-sync between devices; use **Export JSON backup / Import JSON** to move across devices, or `BUNKLY1:` codes to share a timetable with classmates.
- **iOS/Android store builds are unsigned**: Upload signing requires your own developer keys.
