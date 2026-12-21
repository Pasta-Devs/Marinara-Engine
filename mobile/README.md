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

Two Node regressions in `scripts/regressions/native-apps/` run with the root regression suite: `mobile-connect-address.regression.mjs` for the address rules, and `mobile-engine-page.regression.ts`, which runs the script the app adds to the Engine's page in a stand-in window.

The **Mobile App** workflow runs `check`, builds the debug APK and uploads it to the run for a week (never to a release). It runs when `mobile/` changes. A second job boots an Android emulator with `scripts/perf/setup-android.sh`, starts an Engine on the runner with `BASIC_AUTH_USER` and `BASIC_AUTH_PASS` set, and runs `scripts/emulator-smoke.mjs`:

1. It installs the APK and gets an error for an address where nothing answers, and one for an address that redirects to another site.
2. It connects to the Engine at the runner's network address, typed without `http://`. The Engine counts that address as another device and shows its login page.
3. On that page it checks Back, that a relaunch opens the Engine without the connect screen, and that another site opens in Chrome.
4. It opens an API address, which gets an HTTP Basic challenge, and signs in through the app's dialog.
5. It uses **Change server** to connect to a small site the script serves in place of an Engine. It checks that the page has neither Capacitor's bridge nor the channel's object, and that the status bar icons follow the page where it draws under them (see **The system bars** below). Then it saves a 2.5 MiB blob, the same name twice, a link, a page load under `/api/` that answers once, a name with `../` in it and a `data:` address. Each must land in the emulator's `Download` folder with the right name and bytes and show the Saved dialog, the second file of a name as `name (1).txt`, and **Open** must hand a file to another app. A save whose page stops sending pieces must be given up, with nothing left in `Download`. A save must go on after Android froze the app in the background for longer than that wait: the script opens Settings, then Home, waits until the app stops answering DevTools, keeps it there for 35 seconds and brings it back. Downloads offered by a frame on the site's origin and by a frame on another origin must not be saved.
6. Last, it uses **Change server** again, checks that the connect screen has light status bar icons, connects to the Engine at an address that needs no login, and checks that the Engine's Home loads.

The script reads the page through Chrome DevTools, which debug builds open to `adb`, and saves screenshots with the run. Home comes last because the emulator's process stops about a minute after the app draws it. Android Chrome draws the same Home on that emulator in the **Android QC** workflow.

## Layout

- `connect/` is the only web content inside the app: the connect screen (`index.html`, `connect.mjs`, `style.css`), the address rules (`address.mjs`) and every string the screen shows (`strings.mjs`, kept in one place for translation later). It is Capacitor's `webDir`.
- `capacitor.config.json` holds the app id, its name and the status bar settings.
- `android/` is the Android project, written from Capacitor's template. `android/app/src/main/java/net/marinaraengine/app/` holds all the native code: `MainActivity`, `HostPlugin` (the connect screen's native half and the web view's rules), `EngineChannel` (the Engine page's channel and the files it saves) and `SavedFile` (a new file in Downloads). `android/app/src/main/res/raw/engine_page.js` is the channel's half in the Engine's page. The text of the sign-in and Saved dialogs and the launcher shortcut's label are in `android/app/src/main/res/values/strings.xml`.
- `build-apk.mjs` builds the APK, and `scripts/emulator-smoke.mjs` is the emulator check.

The icon is the Engine's own, copied from `android/`.

## The connect screen and the web view

- **First launch.** The connect screen asks for the Engine's address. `address.mjs` trims it, adds `http://` when it has no scheme, allows only http and https, rejects an address with a username or password in it and keeps only the origin. The native half (`HostPlugin.connect`) then requests `<origin>/api/health` with 8-second timeouts. Any answer below 500 counts, a 401 or 403 included: the host is there and wants a sign-in. A redirect to the same host, such as http to https or another port, moves the address there. A redirect within the address, such as a proxy's sign-in page, counts as an answer. Any other redirect is refused with an error, because the web view would send the Engine's first page to the system browser. The app saves the origin in its own preferences and opens `<origin>/` in the web view.
- **Later launches.** The connect screen opens the saved address without waiting for a tap. When the Engine does not answer, or its page fails to load later on, the connect screen comes back with the address filled in, a plain error and **Try again**.
- **Change server.** Long press the app icon and pick **Change server** (a launcher shortcut). It shows the connect screen with the saved address.
- **The Engine's own client.** The app shows the client the Engine serves, so the client and the server are always the same version, and the Engine needs no change for the app. Streaming, cookies and the Engine's login page work as they do in a browser.
- **The native bridge.** Capacitor offers its bridge (a script it adds to pages and a message channel) to the app's own origin `https://localhost` alone, where the connect screen runs. `capacitor.config.json` sets no `server.url` and no `allowNavigation`, so `Bridge.setAllowedOriginRules` allows that one origin, and the Engine loads into the same web view without the bridge. An old Android System WebView that lacks the features Capacitor needs for this would give the bridge to every page, so on such a phone the app does not open an Engine and asks the user to update the WebView in Google Play. The Engine's page gets a narrower channel of its own (see the next section).
- **Where pages may go.** The web view's pages stay on the saved Engine's origin (scheme, host and port) and the app's own origin. Any other web page opens in the system browser. Frames inside a page load in place. Other schemes, such as `mailto:`, go to the app that handles them.
- **Plain http.** The manifest allows cleartext traffic, because an Engine on a home network answers at an address like `http://192.168.1.50:7860`. When the system does not trust an https Engine's certificate, the app cancels the load and the connect screen says why. There is no way to accept such a certificate in the app.
- **Signing in.** When the Engine, or a proxy in front of it, answers with an HTTP Basic challenge, the app asks for the username and password in its own dialog. **Remember on this phone** (off by default) keeps them in Android's store for web view sign-ins, in the app's private data. A challenge from any other host is cancelled without a dialog, and the app never logs what is typed. With the Engine's own `BASIC_AUTH_USER` and `BASIC_AUTH_PASS`, a page from another device gets the Engine's login page instead (a cookie session, as in a browser). The dialog shows for a challenge on a request that is not a page, such as an API address opened directly. A proxy with Basic authentication challenges the first page.
- **Back.** The button goes through the web view's history, then leaves the app. The history starts again whenever the app switches between the connect screen and the Engine, so Back on the Engine's first page leaves the app instead of returning to the connect screen.
- **Sound, files and the screen's edges.** Capacitor lets pages play sound without a tap and opens the file picker for a file input. The app draws edge to edge, and the SystemBars plugin gives the page the `env(safe-area-inset-*)` values that the Engine's client uses.

## The Engine page's channel and the microphone

The Engine's page gets one channel to the app, apart from Capacitor's bridge: `EngineChannel.java` and the page script `res/raw/engine_page.js`. It works with an Engine of any version; the Engine's client needs no change.

- **Who gets the channel.** The app adds a web message listener (`marinaraAppChannel`) and a document-start script for the saved Engine's origin alone, with the same origin rules that keep Capacitor's bridge on `https://localhost`. The web view gives neither to any other origin, and the app reads messages from the main frame only. When the saved Engine changes, both are removed and made again for the new origin. The script takes the listener's object off `window` before the page's own scripts run, and does nothing in a frame. Like the bridge, the channel needs the WebView features `WEB_MESSAGE_LISTENER` and `DOCUMENT_START_SCRIPT`, which the app already requires before it opens an Engine.
- **Saving a file.** Nothing is saved until the web view reports a download to the app (its `DownloadListener`). The app then asks the page whether its own main frame started that download, and under what name. The script knows from the Navigation API's `navigate` event and from the links tapped or clicked in the page (a link that downloads into a new tab, as the Engine's own save does, may not count as a navigation of the page, and web views before Chromium 102 have no Navigation API). A blob the page made, or a `data:` address, then comes over the channel in 1 MiB pieces (base64 in a string), each piece only after the app has written the one before. When a piece does not come within 30 seconds of the app running, the app gives the save up, deletes what it wrote and says the file could not be saved. Android freezes an app in the background, page included, so the app counts those seconds one at a time and leaves out a second whose count ran more than a second late: the time the app spent frozen does not count. The Engine's Content-Security-Policy refuses `fetch()` of `blob:` addresses, so the script keeps each `Blob` the page passes to `URL.createObjectURL`, until a minute after the page revokes its address. An http(s) file on the Engine's origin the app requests itself, with the web view's cookies and the HTTP Basic sign-in given in this session, and writes as it arrives. A download from another origin, or one the page's main frame did not start (a frame's, say), is refused and logged.
- **Page loads under `/api/`.** The app makes a main-frame GET under `/api/` on the Engine's origin itself, once. A file (`Content-Disposition: attachment`) is saved and the page stays where it was; any other answer goes to the web view. The Engine's backup link works for one request, so the web view's own request would use it up before the app saw the download. A redirect or a sign-in challenge goes back to the web view, which asks again with its own rules and dialog.
- **Where files go.** The shared Downloads folder, always as a new file: a second `notes.txt` becomes `notes (1).txt`. Android 10 and later need no permission for this (MediaStore). Android 8 and 9 have no MediaStore Downloads collection, so there the app asks for the storage permission the first time it saves, and writes the folder itself with the same naming. The name is the page's, else the server's `Content-Disposition`, else one made from the address. Separators and the characters shared storage refuses become `_`, and leading dots go, so a name cannot point into another folder. A dialog says the file was saved, and **Open** hands it to an app for its type, or to the Downloads app.
- **What a page on the Engine's origin can do with the channel.** It can save files of its choosing: a script can click a download link without the user, so a hostile page could fill Downloads with files, each a new file under a plain name and each followed by the Saved dialog. A phone browser also lets a page start downloads from a script. It can make the app request an address on the Engine's own origin with the web view's cookies, which the page could fetch itself anyway. It can switch the bar icons between light and dark. It cannot read a file, list, replace or delete what is in Downloads, choose a folder, save without a download the web view reported, reach Capacitor's plugins, or make the app request another site.
- **The microphone.** When a page of the saved Engine, over https, asks for the microphone alone, the app asks Android for `RECORD_AUDIO` at that moment and grants or refuses the page's request with the answer. Android shows its dialog unless the app already has the permission or the user chose not to be asked again. Every other request goes to Capacitor's rules as before, which refuse it: one from another origin or from a frame of another origin, one for the camera, or one for audio and video together. An http Engine never asks, because a page can use the microphone only on https or on the device itself. Nothing is asked at install or at start-up.
- **The system bars.** The script reports whether the page's `theme-color` is light, or the body's background when it cannot read a `theme-color`, when the page loads and whenever either changes. The app shows dark status and navigation bar icons on a light page and light ones on a dark page, and light ones on the connect screen, which is dark. A bar follows the page only where the page draws under it: the SystemBars plugin lets a page with `viewport-fit=cover` (the Engine has it) draw under the bars on WebView 140 and later, and otherwise pads the window, so the bars sit on the app's dark background and keep light icons. After a rotation or a switch to dark mode the SystemBars plugin sets its configured style again, and the app puts the page's back after it.

### Testing them

- `pnpm --dir mobile check` type-checks `engine_page.js`, and `node scripts/run-regressions.mjs --filter scripts/regressions/native-apps/` runs it in a stand-in window: the channel's object, frames, pieces, refusals and colors.
- The emulator check saves files and checks the status bar icons (step 5 under **Checks**). Its emulator's WebView is older than 140, so there it checks that the app hears a light page and keeps light icons above the padded page; dark icons on a light Engine need a phone with WebView 140 or later.
- The microphone needs an Engine over https with a certificate the phone trusts. Install a debug build on a phone, open the Engine, connect the phone to a computer over USB and open `chrome://inspect` there, then run `await navigator.mediaDevices.getUserMedia({ audio: true })` in the Engine page's console. Android asks, and the promise resolves with a stream when you allow it. The Engine's speech-to-text button uses the web view's speech recognition, which the web view offers (the emulator check logs it); whether it hears anything in the app has not been tried on a phone yet.
- Android 8 and 9 need a phone or emulator whose Android System WebView was updated from Google Play: the WebView those images ship with lacks the features the app requires.

## Engine features that do not work in the app yet

- **Detached windows** (`window.open`).
- **A login on another site**, such as a single sign-on page at another address, opens in the system browser, which does not share the app's cookies.
