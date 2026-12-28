# Releasing Bunkly

Bunkly uses the [MIT License](../LICENSE). The web and native apps share one codebase. Keep the existing native identifiers in [Capacitor](../capacitor.config.ts), Android and Xcode consistent when preparing updates.

1. **Web / PWA** — Serve the built `dist/` directory over HTTPS. The optional [Pages workflow](../.github/workflows/pages.yml) builds for the `/bunkly/` path and requires GitHub Actions and Pages to be enabled.
2. **Android** — built with Capacitor + Gradle (`android/`).
3. **iOS** — built with Capacitor + Swift Package Manager + Xcode (`ios/`).

## Before every release

```sh
npm ci
npm run typecheck
npm run lint
npm run test
npm run build
npm run check:free
node tools/qa_browser.mjs
```

Update `version` in `package.json`, `versionName` / `versionCode` in `android/app/build.gradle`, and `MARKETING_VERSION` / `CURRENT_PROJECT_VERSION` in `ios/App/App.xcodeproj/project.pbxproj`.

## Android (Google Play)

1. Sync the production web bundle:
   ```sh
   npm run build && npx cap sync android
   ```
2. Sign `android/app/build/outputs/bundle/release/app-release.aab` using your Play upload keystore (never commit keystores or passwords).
3. Confirm in Play Console Data Safety that Bunkly collects and shares no user data and uses no ads.

## iOS (Apple App Store)

1. On macOS with Xcode installed:
   ```sh
   npm run build && npx cap sync ios
   open ios/App/App.xcodeproj
   ```
2. In Xcode, select your Apple Developer Team under **Signing & Capabilities**, add `ios/App/App/PrivacyInfo.xcprivacy` to the `App` target if not yet linked, and confirm **App Privacy** declares no data collected and no tracking.
3. Choose **Product → Archive** and upload via App Store Connect.

## Optional GitHub Actions artifacts

When Actions is enabled, successful runs produce these files.

- **Android build & checks**: uploads `app-debug.apk` and unsigned `app-release.aab`.
- **iOS build & simulator screenshot**: uploads a launch screenshot, simulator app bundle, and unsigned device `.app` bundle.
