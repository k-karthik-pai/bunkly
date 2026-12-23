# Bunkly privacy

Bunkly works without a Kovlen account. The app has no advertising SDK, no analytics or telemetry service, no subscription wall, and no developer-run backend server.

## What stays on your device

- Semesters, subjects, timetables, mid-semester baseline counts, attendance marks, substitutions, extra classes, holidays, notes, and appearance preferences are stored locally on your device (`localStorage` inside your browser or app sandbox).
- Android builds omit the `INTERNET` permission. The web/PWA build precaches its local font, icon, script, and stylesheet assets via a Service Worker and makes zero external runtime requests.
- iOS includes `ios/App/App/PrivacyInfo.xcprivacy` declaring `NSPrivacyTracking = false` and `NSPrivacyCollectedDataTypes = []` (see [docs/RELEASE.md](docs/RELEASE.md) to verify target inclusion in Xcode before App Store upload).
- Backups are created only when you tap **Export JSON backup** or **Export CSV**. On iOS and Android, files are passed to your operating system's share sheet; on the web, they are downloaded locally.

## Your controls

- Delete an individual subject, extra class, timetable slot, or semester directly inside the app.
- Use **Settings → Clear all data** to erase every local record on the device and return to first-run setup.
- Clearing site data in your browser or uninstalling the native app removes local app storage (check your OS backup settings separately if device backup is enabled).

For a privacy or security concern, see [SECURITY.md](SECURITY.md).
