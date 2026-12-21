# Phone app (developer notes)

This folder holds Marinara Engine's phone app (issue #11270), built with Capacitor. For now it is an Android app that connects to an Engine running on another machine, a desktop or a server, and shows the client that Engine serves. The app runs no Engine of its own. An Engine that runs on the phone and an iPhone build come later, in this same project. Nothing here ships to users yet: the **Mobile App** workflow builds a debug APK for testing.

This is not the Termux wrapper in `android/` (app id `com.marinara.engine`), which starts the Engine inside Termux. This app's id is `net.marinaraengine.app`, and Android treats the two as separate apps.

`mobile/` is a separate pnpm project with its own `pnpm-lock.yaml`, outside the root workspace. A root `pnpm install` (the start scripts, Docker, Termux, the Windows installer) never downloads Capacitor.

## Install

From the repository root:

```bash
pnpm --dir mobile install
```

This installs Capacitor 9.2.0 and the check tools with the same supply-chain settings as the root workspace (see `pnpm-workspace.yaml` here). No install script runs.

## Build an APK

You need JDK 21 or newer, the Android SDK with the `android-37.0` platform, and, the first time only, a `gradle` command on the `PATH` (any recent version).

```bash
pnpm --dir mobile build   # copy the connect screen into the Android project (cap sync)
pnpm --dir mobile apk     # cap sync, then a debug APK
```

`apk` finds the SDK through `ANDROID_HOME`, `ANDROID_SDK_ROOT` or Android Studio's default folder. It prints where the APK is: `mobile/android/app/build/outputs/apk/debug/app-debug.apk`. Install it with `adb install -r <apk>`. The APK is signed with your computer's debug key, which is fine for testing and not for a store.

The repository keeps the Gradle wrapper the way `android/` does: only `android/gradle/wrapper/gradle-wrapper.properties` is committed, with the Gradle version and the distribution's checksum. The first `apk` run writes `gradlew` and the wrapper jar with your `gradle`. Git ignores them, and the files `cap sync` writes too (see `android/.gitignore`).

`versionName` is read from the root `package.json` at build time, so the app carries the Engine's version. `versionCode` is 1. Neither `pnpm version:sync` nor `pnpm version:check` covers `mobile/` yet, because nothing ships from here.

## Checks

```bash
pnpm --dir mobile check   # type-check (JSDoc, tsc) and Prettier with the repository's config
```

The address rules have a Node regression, `scripts/regressions/native-apps/mobile-connect-address.regression.mjs`, which runs with the root regression suite.

The **Mobile App** workflow runs `check`, builds the debug APK and uploads it to the run for a week (never to a release). It runs when `mobile/` changes. A second job boots an Android emulator with `scripts/perf/setup-android.sh`, starts an Engine on the runner with `BASIC_AUTH_USER` and `BASIC_AUTH_PASS` set, and runs `scripts/emulator-smoke.mjs`:

1. It installs the APK and gets an error for an address where nothing answers, and one for an address that redirects to another site.
2. It connects to the Engine at the runner's network address, typed without `http://`. The Engine counts that address as another device and shows its login page.
3. On that page it checks Back, that a relaunch opens the Engine without the connect screen, and that another site opens in Chrome.
4. It opens an API address, which gets an HTTP Basic challenge, and signs in through the app's dialog.
5. Last, it uses **Change server** to connect to the Engine at an address that needs no login, and checks that the Engine's Home loads.

The script reads the page through Chrome DevTools, which debug builds open to `adb`, and saves screenshots with the run. Home comes last because the emulator's process stops about a minute after the app draws it. Android Chrome draws the same Home on that emulator in the **Android QC** workflow.

## Layout

- `connect/` is the only web content inside the app: the connect screen (`index.html`, `connect.mjs`, `style.css`), the address rules (`address.mjs`) and every string the screen shows (`strings.mjs`, kept in one place for translation later). It is Capacitor's `webDir`.
- `capacitor.config.json` holds the app id, its name and the status bar settings.
- `android/` is the Android project, written from Capacitor's template. `android/app/src/main/java/net/marinaraengine/app/` holds all the native code, `MainActivity` and `HostPlugin`. The sign-in dialog's text and the launcher shortcut's label are in `android/app/src/main/res/values/strings.xml`.
- `build-apk.mjs` builds the APK, and `scripts/emulator-smoke.mjs` is the emulator check.

The icon is the Engine's own, copied from `android/`.

## The connect screen and the web view

- **First launch.** The connect screen asks for the Engine's address. `address.mjs` trims it, adds `http://` when it has no scheme, allows only http and https, rejects an address with a username or password in it and keeps only the origin. The native half (`HostPlugin.connect`) then requests `<origin>/api/health` with 8-second timeouts. Any answer below 500 counts, a 401 or 403 included: the host is there and wants a sign-in. A redirect to the same host, such as http to https or another port, moves the address there. A redirect within the address, such as a proxy's sign-in page, counts as an answer. Any other redirect is refused with an error, because the web view would send the Engine's first page to the system browser. The app saves the origin in its own preferences and opens `<origin>/` in the web view.
- **Later launches.** The connect screen opens the saved address without waiting for a tap. When the Engine does not answer, or its page fails to load later on, the connect screen comes back with the address filled in, a plain error and **Try again**.
- **Change server.** Long press the app icon and pick **Change server** (a launcher shortcut). It shows the connect screen with the saved address.
- **The Engine's own client.** The app shows the client the Engine serves, so the client and the server are always the same version, and the Engine needs no change for the app. Streaming, cookies and the Engine's login page work as they do in a browser.
- **The native bridge.** Capacitor offers its bridge (a script it adds to pages and a message channel) to the app's own origin `https://localhost` alone, where the connect screen runs. `capacitor.config.json` sets no `server.url` and no `allowNavigation`, so `Bridge.setAllowedOriginRules` allows that one origin, and the Engine loads into the same web view without the bridge. An old Android System WebView that lacks the features Capacitor needs for this would give the bridge to every page, so on such a phone the app does not open an Engine and asks the user to update the WebView in Google Play.
- **Where pages may go.** The web view's pages stay on the saved Engine's origin (scheme, host and port) and the app's own origin. Any other web page opens in the system browser. Frames inside a page load in place. Other schemes, such as `mailto:`, go to the app that handles them.
- **Plain http.** The manifest allows cleartext traffic, because an Engine on a home network answers at an address like `http://192.168.1.50:7860`. When the system does not trust an https Engine's certificate, the app cancels the load and the connect screen says why. There is no way to accept such a certificate in the app.
- **Signing in.** When the Engine, or a proxy in front of it, answers with an HTTP Basic challenge, the app asks for the username and password in its own dialog. **Remember on this phone** (off by default) keeps them in Android's store for web view sign-ins, in the app's private data. A challenge from any other host is cancelled without a dialog, and the app never logs what is typed. With the Engine's own `BASIC_AUTH_USER` and `BASIC_AUTH_PASS`, a page from another device gets the Engine's login page instead (a cookie session, as in a browser). The dialog shows for a challenge on a request that is not a page, such as an API address opened directly. A proxy with Basic authentication challenges the first page.
- **Back.** The button goes through the web view's history, then leaves the app. The history starts again whenever the app switches between the connect screen and the Engine, so Back on the Engine's first page leaves the app instead of returning to the connect screen.
- **Sound, files and the screen's edges.** Capacitor lets pages play sound without a tap and opens the file picker for a file input. The app draws edge to edge, and the SystemBars plugin gives the page the `env(safe-area-inset-*)` values that the Engine's client uses.

## Engine features that do not work in the app yet

- **Downloads** (exports and backups). The Engine's client saves files through blob links, which the web view does not download, or through a bridge that only the Termux wrapper offers (`window.MarinaraAndroid` in `packages/client/src/lib/file-download.ts`).
- **The microphone.** Capacitor grants a page's permission requests only to the app's own origin. A browser also allows the microphone only on https or on the device itself, so an Engine at an http network address could not use it either way.
- **Detached windows** (`window.open`).
- **A login on another site**, such as a single sign-on page at another address, opens in the system browser, which does not share the app's cookies.
- **The status bar icons** stay light, so a light Engine theme shows them on a light background.
