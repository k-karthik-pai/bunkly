# Bunkly

**Kovlen’s free, ad-free college attendance tracker and safe-bunk planner for iOS, Android, and the web.** See which classes are scheduled today, log attendance in one tap, handle cancelled, extra, and swapped lectures, and know your exact attendance margin before skipping a class.

Open-source · iOS 16+ · Android 8+ · Offline-first PWA · [Apache 2.0](LICENSE)

Every feature works without ads, subscriptions, sign-in, or an internet connection. Read the [feature map and limitations](docs/FEATURES.md) and [privacy policy](PRIVACY.md).

<p>
  <img src="docs/screenshots/mobile-today.png" width="22%" alt="Mobile today schedule">
  <img src="docs/screenshots/mobile-subjects.png" width="22%" alt="Mobile subjects and safe bunks">
  <img src="docs/screenshots/desktop-timetable.png" width="52%" alt="Desktop weekly timetable">
</p>

<p>
  <img src="docs/screenshots/desktop-subjects-dark.png" width="49%" alt="Dark Pine theme subjects overview">
  <img src="docs/screenshots/desktop-leave-planner.png" width="49%" alt="Trip and leave attendance impact planner">
</p>

<p>
  <img src="docs/screenshots/desktop-calendar.png" width="98%" alt="Monthly attendance calendar, exams, and insights">
</p>

## Highlights

- **Timetable-driven `Today` view:** Only shows classes scheduled for the selected date, with a week strip, **Live now / Up next** tags, unmarked `P→ / A→` previews, a **Catch-up queue** for missed days, bulk **All present / All cancelled**, and one-tap **Present / Absent / Cancelled / Duty** (plus **Medical leave** tags).
- **Real college schedule chaos:** Extra makeup classes, cancelled lectures, **substitutions & slot swaps**, **make-up day overrides** (*"Saturday follows Monday"*), and optional **Auto-present (predictive) mode**.
- **Trip & leave planner:** Pick any day or multi-day break to preview exact **before → after** attendance impact across every affected subject, then apply **Holiday**, **Duty leave**, or **Absent** in one tap.
- **Exact safe-bunk math & semester forecast:** Integer cross-multiplication in basis points (`10,000 bp = 100%`) prevents floating-point rounding drift. Supports **multi-hour lab weights**, custom **per-subject target %**, **mid-semester baselines**, **What-if simulator**, **remaining-semester salvageability forecast**, and quick-add **starter packs**.
- **Share timetables & export calendars:** Share compact `BUNKLY1:` timetable codes with classmates (no personal marks included), export **RFC 5545 `.ics`** schedules for Apple/Google/Outlook reminders, print **PDF-ready attendance reports**, or export validated **JSON** and formula-safe **CSV** backups.
- **Exams, insights & customization:** Built-in **exams & deadlines** tracker, monthly subject & overall calendars, streaks, 6-week trends, System / Light / Dark modes, five tinted palettes (Graphite, Pine, Cobalt, Clay, Plum), multiple semesters, **Holidays & breaks** manager, 30-step undo (`Ctrl+Z` / `Cmd+Z`), and keyboard shortcuts (`←` / `→`, `T`).

## Install or build

### Web / PWA (iOS Safari, Android Chrome, desktop)

Run locally:

```sh
npm ci
npm run dev
```

Or build the offline production bundle (fonts, icons, and assets precached locally via Workbox):

```sh
npm run typecheck
npm run lint
npm run test
npm run build
npm run check:free
```

Once built or served over HTTPS (for example via GitHub Pages at [kovlen.github.io/bunkly](https://kovlen.github.io/bunkly/)), choose **Share → Add to Home Screen** on iPhone/iPad or **Install app** in Chrome on Android/desktop.

### Android (native Capacitor app)

Requires JDK 21+ and Android SDK Platform 37. From the repository root:

```sh
npm ci
npm run build
npx cap sync android
cd android
./gradlew testDebugUnitTest lintDebug assembleDebug bundleRelease
```

On Windows PowerShell, run `.\gradlew.bat` instead of `./gradlew`. The debug APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`. Release bundles (`app-release.aab`) require your own upload signing key. Android builds omit the `INTERNET` permission.

### iOS (native Capacitor app)

Requires macOS with Xcode. From the repository root:

```sh
npm ci
npm run build
npx cap sync ios
open ios/App/App.xcodeproj
```

Select the `App` scheme and an iPhone simulator to run, or choose a signing team for physical hardware. The **iOS build & simulator screenshot** GitHub Actions workflow also builds both a simulator bundle and an unsigned device release bundle on macOS.

## Project guide

- [Feature map and limitations](docs/FEATURES.md)
- [Release guide (Web, Android, iOS)](docs/RELEASE.md)
- [Privacy policy](PRIVACY.md)
- [Contributing](CONTRIBUTING.md) and [security reporting](SECURITY.md)
- [Apache 2.0 license](LICENSE) and [third-party notices](NOTICE)

Built with React, TypeScript, Tailwind CSS, Vite, Capacitor (`com.kovlen.bunkly`), and local Fontsource variable fonts. Zero external runtime network requests.
