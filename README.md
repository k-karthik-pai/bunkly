# Bunkly

**Bunkly is a free, offline attendance tracker for iOS, Android and the web.** Log a lecture with one tap, reschedule a class or see how a day off would affect each subject’s attendance percentage.

Open-source · iOS 16+ · Android 8+ · Offline-first PWA · [MIT License](LICENSE) · Maintained by [K Karthik Pai](https://github.com/k-karthik-pai)

After the first load, Bunkly works offline without ads, subscriptions or sign-in. Your data stays on your device. [Back it up](PRIVACY.md) before switching devices or clearing browser data. See the [feature guide](docs/FEATURES.md) for details.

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

- **Today** shows your timetable, the current and next classes, and a queue for missed entries. Mark classes individually or in bulk.
- **Schedule changes** cover cancelled lectures, substitutions, extra classes, swapped slots and days that follow a different timetable.
- **Leave planner** previews the effect of a trip on each subject. Set targets, account for weighted labs and see whether you can reach your goal by semester end.
- **Sharing and backups** include timetable codes without personal marks, calendar exports, printable reports, JSON backups and CSV exports.
- **Semester tools** include exams, deadlines, holiday ranges, monthly calendars, attendance trends and undo for the last 30 actions.

## Install or build

### Web / PWA (iOS Safari, Android Chrome, desktop)

Use Node.js 24 and run these commands from the repository root.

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

To install the PWA, serve the built `dist/` directory over HTTPS and open the site. Choose **Share → Add to Home Screen** on iPhone or iPad, or **Install app** in Chrome on Android or desktop. See the [release guide](docs/RELEASE.md) for hosting.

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

Select the `App` scheme and an iPhone simulator to run, or choose a signing team for physical hardware. With GitHub Actions enabled, the [iOS workflow](.github/workflows/ios.yml) builds both a simulator bundle and an unsigned device release bundle on macOS.

## Project guide

- [Feature map and limitations](docs/FEATURES.md)
- [Release guide (Web, Android, iOS)](docs/RELEASE.md)
- [Privacy policy](PRIVACY.md)
- [Contributing](CONTRIBUTING.md) and [security reporting](SECURITY.md)
- [MIT License](LICENSE) and [third-party notices](NOTICE)

Bunkly uses React, TypeScript, Tailwind CSS, Vite and Capacitor. Fonts and icons are bundled with the app.
