# Phone app (developer notes)

This folder holds Marinara Engine's phone app (issue #11270), built with Capacitor. For now it is an Android, iPhone and iPad app that connects to an Engine running on another machine, a desktop or a server, and shows the client that Engine serves. The app runs no Engine of its own. An Engine that runs on the phone comes later, in this same project. Nothing here ships to users yet: the **Mobile App** workflow builds a debug APK and a simulator build for testing. The sections up to **iPhone and iPad** describe the Android app; that section gives what differs on iOS.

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

The **Mobile App** workflow runs `check`, builds the debug APK and uploads it to the run for a week (never to a release). It runs when `mobile/` changes. A second job boots an Android emulator with `scripts/perf/setup-android.sh` and starts an Engine on the runner with `BASIC_AUTH_USER` and `BASIC_AUTH_PASS` set. It first runs `scripts/emulator-device-files.mjs`, the check of the Engine's files in the app's folder (see **The Engine's files on the phone** below), then `scripts/emulator-smoke.mjs`:

1. It installs the APK and gets an error for an address where nothing answers, and one for an address that redirects to another site.
2. It connects to the Engine at the runner's network address, typed without `http://`. The Engine counts that address as another device and shows its login page.
3. On that page it checks Back, that a relaunch opens the Engine without the connect screen, and that another site opens in Chrome.
4. It opens an API address, which gets an HTTP Basic challenge, and signs in through the app's dialog.
5. It uses **Change server** to connect to a small site the script serves in place of an Engine. It checks that the page has neither Capacitor's bridge nor the channel's object, and that the status bar icons follow the page where it draws under them (see **The system bars** below). Then it saves a 2.5 MiB blob, the same name twice, a link, a page load under `/api/` that answers once, a name with `../` in it and a `data:` address. Each must land in the emulator's `Download` folder with the right name and bytes and show the Saved dialog, the second file of a name as `name (1).txt`, and **Open** must hand a file to another app. A save whose page stops sending pieces must be given up, with nothing left in `Download`. A save must go on after Android froze the app in the background for longer than that wait: the script opens Settings, then Home, waits until the app stops answering DevTools, keeps it there for 35 seconds and brings it back. Downloads offered by a frame on the site's origin and by a frame on another origin must not be saved.
6. Last, it uses **Change server** again, checks that the connect screen has light status bar icons, connects to the Engine at an address that needs no login, and checks that the Engine's Home loads.

The script reads the page through Chrome DevTools, which debug builds open to `adb`, and saves screenshots with the run. Home comes last because the emulator's process stops about a minute after the app draws it. Android Chrome draws the same Home on that emulator in the **Android QC** workflow.

## Layout

- `connect/` is the only web content inside the app: the connect screen (`index.html`, `connect.mjs`, `style.css`), the address rules (`address.mjs`) and every string the screen shows (`strings.mjs`, kept in one place for translation later). It is Capacitor's `webDir`.
- `core/` holds the modules the Engine's core will import when it runs in the app's own page: `device-files.mjs`, the page half of the app's files. Nothing in the app loads them yet.
- `capacitor.config.json` holds the app id, its name and the status bar settings.
- `android/` is the Android project, written from Capacitor's template. `android/app/src/main/java/net/marinaraengine/app/` holds all the native code: `MainActivity`, `HostPlugin` (the connect screen's native half and the web view's rules), `EngineChannel` (the Engine page's channel and the files it saves), `SavedFile` (a new file in Downloads), and `DeviceFilesPlugin` and `DeviceFiles` (the Engine's files in the app's folder). `android/app/src/main/res/raw/engine_page.js` is the channel's half in the Engine's page. The text of the sign-in and Saved dialogs and the launcher shortcut's label are in `android/app/src/main/res/values/strings.xml`.
- `build-apk.mjs` builds the APK. `scripts/emulator-smoke.mjs` is the client's emulator check, and `scripts/emulator-device-files.mjs` the files' one, which runs the cases in `scripts/device-files-cases.mjs`.
- `ios/` is the iPhone and iPad project (see **iPhone and iPad** below), and `scripts/ios-sites.mjs` serves its check's stand-in sites.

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

## The Engine's files on the phone

The Engine will run inside the app, in the app's own page, with no Node. Its data stays plain JSON files, and its file layer (`packages/server/src/platform-web/device-files.ts`) asks the app for six calls: list, read, write, remove, rename and makeFolder (`DeviceFileBackend`). This section describes the Android side of those calls. Nothing calls them yet: starting the core in the app comes later.

- **Where the data lives.** In the app's own storage, `files/engine/data` under `Context.getFilesDir()` (`/data/data/net.marinaraengine.app/files/engine/data`). No other app can read it, and Android deletes it with the app or with **Clear storage**. Writes in progress use `files/engine/writing`, which the list never shows and which each start of the app empties.
- **How the page reaches it.** `core/device-files.mjs` gives the core a `DeviceFileBackend` (`await openAppFiles()`). It talks to `DeviceFilesPlugin` over a web message channel (`marinaraDeviceFiles`), not Capacitor's bridge. Each call is a small JSON header. File contents travel as `ArrayBuffer`s, never as JSON: a 20 MiB read through Capacitor's bridge crashed the app in #11314. Where the web view cannot send an `ArrayBuffer` in a message (Android System WebView without `WEB_MESSAGE_ARRAY_BUFFER`), the contents go as base64 strings on the same channel. A web view without message listeners has no channel, and `openAppFiles()` rejects with an error that says so.
- **What each call does.** The calls take effect one at a time, in the order they arrive, and each is on disk when it answers. `list` walks the folder once and answers with UTF-8 text: four fields per entry, each ended by a NUL, which no file name can hold, so any name works, a tab or a newline in it included. A write goes to a new file in `files/engine/writing`, which is synced and then renamed over the old file in one step, and the folder is synced: a crash leaves the old file or the new one, never part of one. If only that last sync fails, the write answers the error with the new file already in place, since Android lets no app keep a second name (a hard link) for the old file to put back. A folder is removed by first renaming it into `files/engine/writing`, so it goes whole. rename replaces a file or an empty folder, and over a folder with contents it answers `ENOTEMPTY` and moves nothing. makeFolder keeps a folder that is already there. A failure answers with Node's code: `ENOENT`, `EEXIST`, `EISDIR`, `ENOTDIR`, `ENOTEMPTY`, `EINVAL`, `ENOSPC`, `EACCES`, else `EIO`. The file layer turns that into the error Node gives.
- **Who can reach it.** The web view gives the channel's object only to pages of the app's own origin (`https://localhost`, the one origin Capacitor's bridge serves), and the app answers only that page's main frame. The Engine's page, which shares the web view, has no such object, and a frame of the app's origin inside it is out of its reach (another origin). The page that has the channel today is the connect screen, which runs only its own files. Every path is checked again natively: it must be relative, with `/` between names, and no name may be empty, `.` or `..`. A NUL, half of a UTF-16 pair, or a link anywhere along the path is refused too. A refused path answers `EACCES` and touches nothing. Links are never followed or listed, and removing a folder removes the links in it, never what they point to.
- **Not decided here.** The app keeps `android:allowBackup="false"`, so Android's backup leaves the data out. Moving data from the Termux app comes later.

### Testing the files

- `pnpm --dir mobile check` type-checks `core/device-files.mjs` and the cases.
- `scripts/device-files-cases.mjs` holds the contract's cases, written once with no Node and no Android in them: each call's normal use and every edge, odd file names (spaces, Unicode, a tab, a newline, quotes, percent signs, 200 characters), an empty file, files of 1 byte to 20 MiB whose bytes are compared after a write and a read, twenty calls in flight at once, and a list at the end that must hold exactly what the cases left.
- The **Mobile App** workflow's emulator job runs `scripts/emulator-device-files.mjs` before the client's check. It loads the two modules into the app's own page and runs the cases against the real plugin twice: with `ArrayBuffer`s and with base64 forced. It prints the time of a write and a read of 100 KiB, 1 MiB, 5 MiB and 20 MiB and of listing 10,000 files, with no pass or fail on speed. It tries paths that leave the data folder (`../x`, `/data/...`, `a/../../x`, a NUL, half of a UTF-16 pair) and links planted with `run-as` that lead outside, to the temporary folder and inside, and each must be refused. A frame of the app's own page must get no answer. The app is stopped with `am force-stop` during 20 MiB writes, three times, and at least one stop must leave a part-written temporary file: after each restart the file must be the old one or a new one, whole, with no temporary file left. Last, it connects to a stand-in site and to the runner's Engine, and their pages must have no channel. The results are in the step's summary and in `device-files.json` in the run's `mobile-app-emulator` artifact.
- To run it yourself: boot an emulator or plug in a phone with USB debugging, build the APK (`pnpm --dir mobile apk`), then `node mobile/scripts/emulator-device-files.mjs mobile/android/app/build/outputs/apk/debug/app-debug.apk`. It clears the app's data first.

## iPhone and iPad

`ios/` is the same app for iPhone and iPad: the same id, name, connect screen and rules, written from Capacitor's iOS template with Swift Package Manager (no CocoaPods). It needs iOS 16 or later, and Xcode 27 or later to build, which Capacitor 9.2.0 requires. All the native code is Swift in `ios/App/App/`, with no package beyond Capacitor's.

### Build it

You need a Mac with Xcode. From the repository root:

```bash
pnpm --dir mobile install
pnpm --dir mobile build:ios   # copy the connect screen into the iOS project (cap sync ios)
open mobile/ios/App/App.xcodeproj
```

Pick a simulator at the top of Xcode's window and press **Run** (▶). Run `build:ios` again after you change `connect/`. It copies the connect screen and `capacitor.config.json` into `ios/App/App/` and links Capacitor's package from `node_modules`; git ignores what it writes (see `ios/.gitignore`). A build for the simulator from the command line needs no signing:

```bash
xcodebuild build -project mobile/ios/App/App.xcodeproj -scheme App \
  -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO
```

A build phase, **Set the version**, writes the root `package.json` version into the built app, as the Android build does with `versionName`. The build number is 1. The project sets no development team and no signing, and the app has no entitlements.

### Put it on your iPhone

1. Install Xcode from the Mac App Store and open it once. When it asks which platforms to install, keep iOS ticked and wait until it finishes.
2. In Terminal, in your copy of the repository, run the three commands under **Build it**. The last one opens the project in Xcode.
3. In Xcode, open **Xcode > Settings > Apple Accounts** (or **Accounts**), press **+**, choose **Apple Account** and sign in with your Apple ID. A free Apple ID works.
4. In the list on the left, click **App** at the top (the blue icon). Under **Targets** pick **App**, then open the **Signing & Capabilities** tab. Leave **Automatically manage signing** on and pick your name (**Personal Team**) under **Team**. If Xcode says the bundle identifier is not available, change **Bundle Identifier** to one of your own, such as `net.marinaraengine.app.yourname`. Do not commit these two changes.
5. Connect the iPhone to the Mac with a cable, unlock it and tap **Trust** on the phone. The first time, the phone also needs Developer Mode: on the phone open **Settings > Privacy & Security > Developer Mode**, turn it on, let the phone restart and confirm.
6. At the top of Xcode's window, click the device name next to **App** and pick your iPhone. Press **Run** (▶). The first build takes a few minutes.
7. With a free Apple ID the phone refuses to open the app the first time. Open **Settings > General > VPN & Device Management** on the phone, tap your Apple ID under **Developer App** and tap **Trust**. Then open **Marinara Engine** from the Home Screen.

An app signed with a free Apple ID runs for seven days. After that it does not open until you connect the phone and press **Run** again. A paid Apple Developer membership lifts that limit and is needed for TestFlight and the App Store.

### The check

The **Mobile App** workflow's `ios-simulator` job runs on GitHub's `xcode-27` runner image (macOS 27 on Apple silicon) with Xcode 27.2 and the iOS 27.2 simulator:

1. It runs `check` and `build:ios`, then builds the app and its UI tests for the simulator. They are signed to run locally, Xcode's default for the simulator, which needs no team and no certificate: with signing off, the simulator's keychain refuses the app and **Remember on this phone** cannot be checked.
2. It builds a release build with signing off (`CODE_SIGNING_ALLOWED=NO`) and checks that it carries the root version and build number 1 and none of the test driver's text, which the debug build has (see below).
3. It starts an Engine on the runner with `BASIC_AUTH_USER` and `BASIC_AUTH_PASS` set, and `scripts/ios-sites.mjs`, which serves stand-in sites: one that stands in for an Engine, one that redirects to another site, and the stand-in over https with a certificate nobody trusts and with one from a root the simulator is told to trust.
4. It boots an iPhone 17 simulator and runs the UI tests in `ios/App/AppUITests/` in order:
   - An error for an address where nothing answers (typed with the keyboard) and for one that redirects to another site.
   - The Engine at the runner's network address, typed without `http://`. The Engine counts that address as another device and shows its login page, which has no `viewport-fit=cover` and must stay below the status bar, with dark text on its light page. A relaunch opens it without the connect screen, and another site opens in Safari.
   - An API address that gets an HTTP Basic challenge, signed in through the app's dialog with **Remember on this phone** off. After a relaunch the dialog asks again and this time remembers, and after another relaunch the keychain signs in without it.
   - The Engine's own login page with the on-screen keyboard: the focused field stays above the keyboard, the Engine's Home loads and is still signed in after a relaunch.
   - **Change server** from the Home Screen quick action.
   - The stand-in site: no Capacitor object and no message handler in its page or its two frames (one on another origin), the status bar's text following the page, then files: a 2.5 MiB blob, a link with a download name, a page load under `/api/` that answers once (requested once, and the page stays), a name with `../` in it and a `data:` address. Each must reach the save dialog with the right name and bytes. The test cancels the first four and saves the last. Downloads offered by the frames must be refused. The microphone, the camera and both must be refused to the http page.
   - An image the stand-in shares, saved with the share sheet's **Save Image** after the Photos prompt.
   - The untrusted certificate's error. On the trusted https stand-in, the microphone after the system's prompt (when the runner has a microphone), refused to its frames and with the camera. Then the page's process ended three times: the app loads the page again twice and shows the connect screen the third time.
   - The Engine at `127.0.0.1`, which it counts as this computer: Home, the safe area at the top, then landscape with the side safe areas.
5. An iPad Air 11-inch (M4) simulator then connects to the Engine at `127.0.0.1` and checks Home in both orientations.

The job saves the tests' screenshots and the Engine's log with the run, and uploads the release build for the simulator for a week. That build runs in a simulator (`xcrun simctl install booted App.app`), not on a phone.

The UI test taps, types and reads the screen as a user would, Safari, the Home Screen and the system's dialogs included. What it cannot see, the pages' scripts and the app's own state, it asks `ios/App/App/DebugDriver.swift`. That file is compiled into debug builds only, and starts only when the app is launched with `MARINARA_DRIVER_PORT` in its environment, which a launch from the Home Screen never has. It then answers HTTP on that port on the loopback interface: it runs a script in the connect screen or the Engine's page (as Safari's Web Inspector can with a debug build), reports which screen shows, the status bar's style, the app's log lines and the name, size and SHA-256 of each file that reached the save dialog, ends the Engine page's process through WebKit's private test call, and shows the connect screen. Release builds compile none of it.

What the simulator does not show: the local network prompt a phone shows, the microphone when the runner has none, Split View and Slide Over, the keychain of an app signed with an Apple ID, and how the app feels under a finger.

### How the iPhone app differs from Android

- **The Engine's page has a web view of its own.** On Android the Engine loads into Capacitor's web view, and the web view gives the bridge to the app's own origin alone. WKWebView cannot do that. Capacitor adds its scripts (`window.Capacitor` and the plugins' code) to the main frame of every page its web view loads (`JSExport.swift`), and its `bridge` message handler answers every page too (`WebViewDelegationHandler.swift`). Capacitor 9.2.0 checks each message's frame and origin, but an Engine would load in that web view only as an `allowNavigation` host, and the check then trusts it over https. So the connect screen runs alone in Capacitor's web view at `capacitor://localhost`, and the Engine opens in a second web view that the app owns (`EngineViewController.swift`). That web view has no Capacitor, no script the app adds and no message handler, so `window.webkit` does not exist in its pages.
- **No channel.** The Engine's page needs none on iOS. WebKit tells the app itself about each download and which frame offered it, and reports the page's `theme-color` and background color. The Engine's page reaches no native code at all. `engine_page.js` and `EngineChannel.java` are Android's only.
- **Saving a file.** WebKit downloads the file into a folder of the app's own temporary folder, and the app hands it to the system's save dialog, where the user picks a folder in Files or cancels. The temporary copy is deleted either way, so nothing stays without the user. This covers a file the server sends as an attachment, a link with a download name (the Engine's own save opens one in a new tab, which WebKit downloads in place), a blob the page made and a `data:` address. A page load that answers with a file, such as the Engine's backup link under `/api/`, becomes a download of that same answer, so the link's one request is the one saved and the page stays where it was: the app makes no request of its own, unlike on Android. Only the Engine's main frame may offer a download, for a file on the Engine's origin, a blob of that origin or a `data:` address. Any other is refused and logged. Names follow the Android rules (`SavedFiles.safeName`). A file that fails shows a plain alert. The Engine's client shares images with the share sheet on iOS, and its **Save Image** asks for permission to add to Photos.
- **Plain http.** App Transport Security refuses plain http unless `Info.plist` allows it. The app sets only `NSAllowsLocalNetworking`, which allows http to IP addresses (a home network's `192.168.1.50`, Tailscale's `100.x.y.z`), names without a dot (`my-pc`, as Tailscale's MagicDNS also answers) and `.local` names. Every other name needs https, and the connect screen says so. `NSAllowsArbitraryLoads` would allow http to any site and App Review asks why. An Engine at a full name over plain http, such as `my-pc.tailnet.ts.net`, does not work in the app; `tailscale serve` gives it https.
- **The local network.** iOS asks once before the app reaches a device on the local network, with the reason "Marinara Engine connects to an Engine running on your own network." When the user said no, the check fails, and the app tells this from a network that does not answer by trying one connection. The connect screen then says to turn on **Local Network** for the app in **Settings > Privacy & Security > Local Network**.
- **Certificates.** As on Android, the app refuses an https Engine whose certificate the phone does not trust, and the connect screen says why. A root installed as a profile and turned on in **Settings > General > About > Certificate Trust Settings** counts.
- **Signing in.** The dialog is a sheet. **Remember on this phone** (off by default) keeps the password in the keychain, on this device only, and on later launches WebKit signs in to that host with it without the dialog. When a remembered password fails, the dialog asks again, and unticked it forgets what was kept for that host.
- **Change server** is a Home Screen quick action: touch and hold the app's icon.
- **Going back.** An iPhone has no Back button. The web view's edge swipes through the history are off: the Engine's client has horizontal swipes of its own (the chat's swipe navigation, its toasts and drawers), and it adds a history entry while a panel is open so that Back closes the panel, which a forward swipe would go back into. Every screen of the client has its own close and back buttons.
- **The page's process.** iOS ends a web view's content process when memory runs short, which leaves a blank page. The app loads the Engine again, and after the third time in two minutes shows the connect screen with an error instead.
- **The microphone.** As on Android: granted only when a page of the saved Engine, over https, asks in its main frame for the microphone alone, and only after the system's prompt ("Marinara Engine uses the microphone when you dictate a message."). The camera, audio with video, frames and every other page are refused. The Engine's dictation uses WebKit's speech recognition, which iOS allows only with a speech recognition reason too.
- **The bars and the screen's edges.** A page with `viewport-fit=cover`, as the Engine's client has, draws under the status bar, the Dynamic Island and the home indicator, and keeps clear of them with `env(safe-area-inset-*)`. WebKit keeps any other page, such as the Engine's login page, within the safe area, as the Android app pads the window. The status bar's text is dark on a light page and light on a dark one, by the page's `theme-color`, else its background. The iPhone turns to either landscape side, and the iPad to all four, which Split View and Slide Over need.
- **Cookies and storage** stay across launches in the web view's default store, so the Engine's login survives a relaunch.
- **Other windows and dialogs.** As on Android there are no detached windows: `window.open` to the Engine's origin loads in place of the page, and any other address opens in Safari. The page's `alert`, `confirm` and `prompt` show as system alerts.

### What the App Store will need

- **Info.plist reasons** for each permission the app or its web view can ask for: the local network and the microphone (above), and three that WebKit asks for on the page's behalf. The camera: a file input offers **Take Photo**, and iOS ends an app that opens the camera without a reason ("Marinara Engine uses the camera when you take a photo to attach in the Engine."). Speech recognition, for dictation ("Marinara Engine uses speech recognition when you dictate a message."). Adding to Photos, for **Save Image** in the share sheet ("Marinara Engine saves an image to your photos when you choose Save Image."). The app asks for nothing at install or at start-up.
- **`ITSAppUsesNonExemptEncryption`** is false: the app uses only the system's encryption (https).
- **A privacy manifest**, `ios/App/App/PrivacyInfo.xcprivacy`: no tracking, no data collected, and the app's own use of `UserDefaults` (reason `CA92.1`) for the saved address. Capacitor's package carries its own.
- **The icon** is `packages/client/public/logo.png` (1655 × 1322, the largest in the repository) scaled down to 760 × 607 on the Engine's dark background in a 1024 × 1024 square with no transparency, as the App Store wants. Nothing was scaled up. A square source made for an app icon would look better.

### Not done yet

- Signing for distribution, TestFlight and the App Store, which need an Apple Developer membership.
- The Engine running on the phone itself, with the iOS side of its files (**The Engine's files on the phone** describes Android's).
- Translations of the app's own text (`ios/App/App/Strings.swift`, the reasons in `Info.plist` and the quick action's title).
- `pnpm version:sync` and `pnpm version:check` do not cover `ios/` either.

## Engine features that do not work in the app yet

- **Detached windows** (`window.open`).
- **A login on another site**, such as a single sign-on page at another address, opens in the system browser, which does not share the app's cookies.
