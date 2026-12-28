# Contributing to Bunkly

Keep Bunkly free, usable offline and free of ads. Changes should preserve local data and work without an account.

## Local setup

Use Node.js 24 and Python 3.10 or later.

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

Contributions are licensed under the [MIT License](LICENSE).
