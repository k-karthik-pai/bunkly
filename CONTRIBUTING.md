# Contributing to Bunkline

Bunkline is built by Kovlen to stay free, ad-free, offline-first, and honest. Every contribution should keep those guarantees intact.

## Local setup

Requires Node.js 20+ (tested on Node 24) and Python 3.10+.

```sh
npm ci
npm run dev
```

## Checks before opening a PR

```sh
npm run typecheck
npm run lint
npm run test
npm run build
npm run check:free
```

If you change UI layout or interactive flows, run the Playwright verification script against the built bundle (requires local Chrome or Edge):

```sh
node tools/qa_browser.mjs
```

## Native builds (iOS and Android)

Sync the compiled web bundle into Capacitor whenever `src/` or `public/` changes:

```sh
npm run build
npx cap sync
```

- **Android:** Open `android/` in Android Studio or run `./gradlew assembleDebug testDebugUnitTest lintDebug` with JDK 21+ and the Android SDK configured in `android/variables.gradle`.
- **iOS:** On macOS with Xcode installed, run `npx cap sync ios` and open `ios/App/App.xcodeproj`.

## License

Contributions are licensed under the [Apache License 2.0](LICENSE).
