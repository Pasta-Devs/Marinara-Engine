# Desktop app (developer notes)

This folder holds the first part of Marinara Engine's Electron desktop app (issue #11270). It opens a checkout's built server and client in their own window, or runs as a packaged app folder with its data in the user-data folder. Nothing here ships to users yet: the installers are unsigned test builds from CI, and there is no signing or updater.

`desktop/` is a separate pnpm project with its own `pnpm-lock.yaml`, outside the root workspace. A root `pnpm install` (the start scripts, Docker, Termux, the Windows installer) never downloads Electron.

## Install

From the repository root:

```bash
pnpm --dir desktop install
```

This installs the desktop app's packages with the same supply-chain settings as the root workspace (see `pnpm-workspace.yaml` here). Its `postinstall` step then downloads Electron's binary (about 120 MB) and checks it against the checksums in the locked `electron` package. If you install with `--ignore-scripts`, Electron downloads the binary the first time the app starts.

The Electron version is pinned to the newest stable release whose bundled Node satisfies the root `engines` range (Electron 45.8.2 has Node 24.24.0).

## Start

```bash
pnpm build                  # the root build the app runs
pnpm --dir desktop start
```

If the build is missing, the app says to run `pnpm build` and quits. Add `-- --devtools` to open the DevTools. They are off otherwise.

The app uses the checkout's own settings, the same ones `pnpm start` uses: the root `.env` (or `MARINARA_ENV_FILE`), the data folder, `HOST`, `PORT`, `SSL_CERT` and `SSL_KEY`. With TLS set, the window trusts the certificate in `SSL_CERT` for the server's own address. An in-app restart (Settings → Advanced) reads `HOST`, `PORT` and the TLS settings again, and the window moves to the server's new address. The window's browser profile (cookies, local storage) is kept in Electron's user-data folder for "Marinara Engine", for example `~/Library/Application Support/Marinara Engine` on macOS.

Only one copy runs at a time. Starting a second one shows the open window, or opens a new one when the window was closed.

## Tray, closing the window and hardware acceleration

While the app runs it has a tray icon: in the notification area on Windows, the menu bar on macOS and the status area on Linux. It is the Engine's icon (`packages/client/dist/icon-512.png`), resized when the app starts, with sharper copies for high-density screens. Its menu:

- **Open Marinara Engine** shows the window, and makes a new one when it was closed.
- **Open in browser** opens the server's address, the one the window loads, in the system browser.
- **Keep running when the window is closed**, a checkbox.
- **Hardware acceleration**, a checkbox.
- **Quit Marinara Engine**.

On Windows a click on the icon opens the window and a right-click shows the menu. On macOS a click shows the menu, as it does for menu bar apps, and a click on the Dock icon opens the window. The Dock icon stays while the app runs. On Linux it depends on the tray: an XEmbed tray opens the window on a click, and a StatusNotifierItem host (KDE Plasma, Ubuntu's GNOME with its AppIndicator extension) shows the menu, because Electron's tray tells it that the icon has no click action.

With **Keep running** on, closing the window destroys it, so its page and its renderer process exit, and the server and the tray stay. A service worker from the client can keep a renderer process for up to about 30 seconds more, until Chromium stops it as idle. The first time this happens the app says once that it is still running, where its icon is and that Quit is in its menu: in a notification from the tray icon on Windows, and in a system notification on macOS and Linux, or a message box where the system refuses the notification (an unsigned app on macOS, or notifications turned off). With Keep running off, closing the window quits the app. Keep running is on by default on Windows and macOS and off on Linux, where a desktop may show no tray at all (stock GNOME) and Electron cannot tell. The switch is in the tray menu, so only someone who has a tray can turn it on. If that person later uses a desktop that shows no tray, starting the app again brings the window back, and Quit is in the window's File menu (Alt shows it) and on Ctrl+Q. If the tray icon cannot be made, closing the window quits.

**Hardware acceleration** is on by default. Turned off, the app calls `app.disableHardwareAcceleration()` before it is ready, and Chromium draws in software. Changing the checkbox saves the choice and asks whether to restart now or later. **Restart now** quits through the same graceful stop as Quit and asks Electron to start the app again; Electron starts the new copy once the old process has exited, which happens only after its server has, so the new copy finds the port and the data folder free. An AppImage starts again from its file, because its mount goes away with it.

The three settings (Keep running, hardware acceleration, and whether the notice was shown) are in `desktop-settings.json` in Electron's user-data folder, read before the app is ready. A missing, unreadable or malformed file gives the defaults. The app writes a new file and renames it over the old one, so a crash mid-write leaves the old file whole. A switch that cannot be saved is set back, a message says so, and hardware acceleration then asks for no restart.

The menu, the notice and the restart question are in English only, in the `text` object at the top of `main.mjs`. The shell has no translations yet; the client's locale catalogs (`packages/client/src/localization/locales`) are the way to add them.

With the window closed, the app still follows the server: after an in-app restart onto another address or a crash, the next window, and Open in browser, use the server's new address. When the server stops for good, the error dialog shows and the app exits.

## Package

```bash
pnpm build                  # the root build the package carries
pnpm --dir desktop package  # or: node desktop/package.mjs --out <folder> [-- <pnpm deploy options>]
```

This builds the app for the current system as a plain folder with electron-builder's `dir` target, in `desktop/dist` unless `--out` names another folder: `linux-unpacked/marinara-engine`, `win-unpacked/Marinara Engine.exe` or `mac-arm64/Marinara Engine.app`. There is no signing yet. It prints the folder's size and its ten largest parts. `--installers` adds the installers (see [Installers](#installers)).

- **Layout.** `main.mjs` goes into `app.asar`. The Engine sits beside it in the resources folder as plain files, in the checkout's layout: `packages/server` (its `package.json`, `dist` and production `node_modules`), `packages/client/dist`, the two scripts `main.mjs` imports, `README.md` and `docs/`. The server's dependencies come from `pnpm deploy --prod --node-linker hoisted`, from the workspace lockfile with its patches, like the Docker image's production install. The built shared package sits in `node_modules/@marinara-engine/shared`. Options after `--` go to that deploy, for example `--offline --store-dir <store>`.
- **What stays out.** The app leaves out what it cannot use on the system it is built for. Each item has a check that fails if it was needed after all.
  - The Claude Code build that the Agent SDK brings as a platform package (`@anthropic-ai/claude-agent-sdk-<system>-<processor>`, about 400 MiB). The server uses the computer's own Claude Code, or downloads this build the first time someone tests or uses a Claude (Subscription) connection (#11285). The SDK itself and `dist/config/claude-code-integrity.json` stay. The build fails when that file has no hash for the system being packaged, because the app could then never download Claude Code. The smoke test checks that the server offers the download and starts none by itself.
  - ONNX Runtime's libraries for other systems and processors, and on macOS the second copy of the library under its full version number, which the add-on does not load. On Windows, ONNX Runtime's DirectML and WebGPU libraries (`DirectML.dll`, `dxcompiler.dll`, `dxil.dll`): the server runs every ONNX model on the processor. `native-modules.mjs` runs a model through transformers.js on this system's library.
  - Source maps and type declarations, in the server's build and in its dependencies. Nothing turns source maps on: the server does not run with `--enable-source-maps`, so error stacks name the built `.js` files either way.
  - TypeScript sources in the dependencies, which the source maps pointed to. Node does not run TypeScript inside `node_modules`, a package names one as an entry point only under a condition nothing sets (`source`, `@zod/source`), and Professor Mari loads no pi extensions.
  - Test folders at a package's root, such as kuromoji's 22 MiB `test` folder beside the dictionary the built-in voice reads. `native-modules.mjs` reads Japanese with that dictionary.
  - Builds of a dependency that the server does not load: pdf-parse's browser, CommonJS and worker builds and pdfjs-dist's modern build, viewer and image decoders (the server's PDF reading runs pdf-parse's ES module build on pdfjs-dist's legacy build), the transformers.js builds other than `transformers.node.mjs` and its sources, and the bundled `pi` command in `@earendil-works/pi-coding-agent/dist/bundle`. `native-modules.mjs` reads and draws a PDF, runs transformers.js and imports Professor Mari's agent runtime.
  - Electron's default app (`default_app.asar`), which only runs when Electron starts without an app.
  - Chromium's language files for languages the Engine does not show. The app keeps them for each language in `UI_LANGUAGE_CODES` (`packages/shared/src/utils/ui-locales.ts`) with its regional variants, Arabic's right-to-left layout included. On a system in another language Chromium runs in English. On Windows and Linux the app sets the spell-checker to the system's first language, which it had when every language file was there, and the Linux smoke test runs in Italian to check it. macOS's own spell-checker finds the language by itself.
- **Data.** The packaged app sets `DATA_DIR` to `data` in Electron's user-data folder (for example `~/Library/Application Support/Marinara Engine/data` on macOS, `%APPDATA%\Marinara Engine\data` on Windows, `~/.config/Marinara Engine/data` on Linux) and `MARINARA_ENV_FILE` to `.env` in that folder, unless the environment already sets them. A relative `DATA_DIR` in the environment is resolved from the server's package folder, as a checkout's server does, and the `.env` goes beside the folder it names. A relative path in the settings (`SSL_CERT`, `SSL_KEY`, `IMPORT_ALLOWED_ROOTS`, `FILE_STORAGE_DIR` and the rest) starts at the folder that holds the `.env`, in the server and in the app's own certificate check; a checkout keeps resolving them from the checkout. The server runs with that folder as its working directory and `NODE_ENV=production`. Nothing is written inside the app's folder: each update will replace it, and it is read-only once signed.
- **Log.** A packaged app has no terminal, so the app and its server also write their output to `logs/server.log` in the data folder. At 10 MiB the app renames it to `server.log.1` and starts a new one, so it keeps two files at most. A log the app cannot open or rename does not stop it: it tries again on the next line. Only the user who runs the app can read the log, because it can hold a one-time login setup code. The error dialogs name the file.
- **Checkout-only features.** The app sets `MARINARA_PACKAGED_APP=true`, which turns off the server's `sourceCheckout` capability (`packages/server/src/platform/host.ts`): the git updater (Settings shows the "cannot update itself" state that other installs without git show), the build's git reads and the Windows shortcut migration.
- **Fuses.** `RunAsNode` stays on for the server (see below), and so do `NODE_OPTIONS` (the server's heap size, `NODE_EXTRA_CA_CERTS`) and the `--inspect` switches, which the packaged smoke test needs until the signing work. `OnlyLoadAppFromAsar` is on and `GrantFileProtocolExtraPrivileges` is off. On macOS the app gets a new ad-hoc signature after the fuses change.
- **Icon.** The app, its window on Linux, the installers and the shortcuts show the Engine's icon, `packages/client/public/icon-512.png`, which electron-builder converts for each system. Windows and macOS take the window's icon from the program. At 512 px the source leaves macOS's largest icon size (1024 px) empty.
- **Name and description.** On Windows the packaged app uses the installer's app id, `net.marinaraengine.desktop`, as its AppUserModelID, so the window groups with its Start menu entry and taskbar shortcut. The `description` in `desktop/package.json` is the Windows shortcut's tooltip, the deb's description and the Linux menu entry's comment, so it is one plain sentence.

## Installers

```bash
pnpm build
node desktop/package.mjs --installers --out <folder>   # options after -- go to pnpm deploy, as above
node desktop/install-smoke.mjs <folder>                # installs them and runs the packaged smoke test
```

`--installers` packages the folder as above and builds this system's installers from it, in the same folder. They are for the processor of the machine that builds them, with no cross-building: the server's native modules are installed for that machine. The names are `Marinara-Engine-<version>-<system>-<arch>.<ext>`, for example `Marinara-Engine-2.5.4-windows-x64.exe`; the website will link them and the updater will read them, so they stay plain. The installers are unsigned. Nothing is published: electron-builder gets no publish settings, writes no update files and looks for no release, in CI and on a tag too.

- **Windows (x64): an NSIS installer.** It installs for the current user in `%LOCALAPPDATA%\Programs\marinara-engine-desktop`, with no administrator prompt and no questions, and adds a Start menu entry, a desktop shortcut and an entry in Installed apps. The uninstaller removes the program and the shortcuts and leaves the data folder (`%APPDATA%\Marinara Engine`) alone.
- **macOS (arm64 or x64): a dmg and a zip** of the same app, with an ad-hoc signature only. The dmg's window offers the Applications folder to drag the app to.
- **Linux (x64): an AppImage and a deb.** The deb installs the app in `/opt/Marinara Engine` with a menu entry, the `marinara-engine` command and an AppArmor profile that lets Chromium's sandbox start on Ubuntu 24.04. The AppImage runs from its own file, on electron-builder's static AppImage runtime, which needs no libfuse2. Where unprivileged user namespaces are blocked, as on a stock Ubuntu 24.04, the AppImage's launcher starts the app with `--no-sandbox`, so its window runs without Chromium's sandbox. Use the deb there.

`install-smoke.mjs` installs this system's installers the way a person does, without prompts, and runs the packaged smoke test (below) on the installed app. On Windows and Linux it installs and removes the app on the machine, so run it on a test machine or in CI.

- **Windows:** it puts a file in the data folder, runs the installer with `/S` and finds the program through its Start menu entry. After the smoke test it runs the quiet uninstall command from Installed apps and checks that the program, the Start menu entry and the uninstall entry are gone and the file in the data folder is still there.
- **macOS:** it mounts the dmg, copies the app to a temporary folder, unmounts the dmg and smoke-tests the copy. The zip must unpack to the same files.
- **Linux:** it installs the deb with `sudo apt-get install`, smoke-tests `/opt/Marinara Engine/marinara-engine` and removes the package. Then it starts the AppImage and reports whether the window got Chromium's sandbox. `--appimage` smoke-tests the AppImage instead, which needs unprivileged user namespaces: on Ubuntu 24.04, run `sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0` first.

## Smoke test and checks

```bash
pnpm --dir desktop check    # type-check (JSDoc, tsc) and Prettier with the repository's config
pnpm --dir desktop smoke    # needs pnpm build first
pnpm --dir desktop smoke -- --packaged <executable>   # a packaged app
```

The smoke test starts the app with a hidden window, a temporary data folder and a free port, waits for the client to render and checks `/api/health`. It adds a server-side Personal Extension and checks that it runs in its sandbox on the app's own Node and answers (on macOS and Linux; Windows has no sandbox for them, and on Linux the step needs Bubblewrap, `bwrap`). It checks that a second copy hands over to the first, that other sites open in the system browser, and that the window follows an in-app restart onto a new `PORT` from `.env`.

The first start finds a malformed `desktop-settings.json` and must use the defaults. The tray checks click the tray menu's items through the menu `main.mjs` exports (`trayMenu`), which only code in the app's own process can import; Playwright's `app.evaluate` reaches it with `require`. With Keep running on, closing the window must leave the server answering `/api/health`, the window's renderer process gone and no other renderer but a service worker's (Playwright keeps those running), and the notice recorded once and not shown again. Starting the app again, and the tray's Open after an in-app restart onto another `PORT` with the window closed, must bring the window back with the client rendered from the server's address, and Open in browser must ask the system browser for that address. Quit with the window closed must keep a chat made just before it. Then, with Keep running off, it creates a chat, closes the window right away while the save is still waiting, starts the app again and reads the chat back. A switch that cannot be saved (a folder where the new settings file goes) must be set back with a message and no restart question. Turning hardware acceleration off must save the choice and ask to restart; Later keeps the app running, and Restart now must stop it gracefully (the test records Electron's relaunch and starts the next copy itself). That next start must run with hardware acceleration off (`app.isHardwareAccelerationEnabled()`, and Chromium's `gpu_compositing` status not enabled); on a runner without a GPU the app draws in software either way. On Windows it also closes the window and sends the app's hidden window the `WM_QUERYENDSESSION` and `WM_ENDSESSION` messages Windows sends at a shutdown or sign-out, from PowerShell, and a chat made just before must be there after a new start.

Every start must keep Chromium's sandbox: the test fails when the app was started with `--no-sandbox`.

With `--packaged` it runs a packaged app the same way, with its user-data folder in a temporary folder. The executable can be an AppImage, which then starts through its own launcher while the test reads its files from a mount of it. Put the packaged folder outside the repository, so a path into the checkout fails. It also runs `native-modules.mjs` on the app's own Node, which loads every native add-on built for this system from the packaged dependencies and uses sharp and canvas. For the local models (the memory model, local Whisper, emotion detection and the built-in voices) it runs a small model through transformers.js on ONNX Runtime, reads English with eSpeak NG and Japanese with kuromoji's dictionary. It also reads and draws a PDF with pdf-parse, as knowledge sources do, and imports Professor Mari's agent runtime. ONNX Runtime ships no add-on for Intel Macs, so the server turns its local models off there and the check skips ONNX Runtime. The test sets `CLAUDE_SUBSCRIPTION_USE_INSTALLED_CLI=false`, so the computer's own Claude Code stays out of it, and checks that the server offers to download Claude Code with its size and that no download started. On Windows and Linux it checks that the spell-checker uses the system's language; on Linux the app runs in Italian, and Chromium must run in English. It checks that the update check reports an install that is not a git checkout, that TLS files named by relative paths in the `.env` are served by the server and trusted by the window (it makes the certificate with `openssl`, and skips the step without it), that the data, `.env` and log are in the user-data folder, that the app starts while its log file cannot be opened, that a full log keeps taking lines until it can be renamed, and that nothing inside the app's folder was created, changed or removed.

The **Desktop Shell** workflow runs when `desktop/`, a script the app imports, the server's dependencies or the server files the smoke test covers (the Node helper, the extension sandbox and `env.ts`) change. On Linux it installs Bubblewrap and runs the checks and the checkout smoke test under a virtual display. On Linux, Windows and macOS it packages the app outside the repository and runs the packaged smoke test.

The **Desktop Installers** workflow runs on a manual run and when `desktop/package.mjs`, `install-smoke.mjs` or the workflow itself changes; its jobs are slow, so other desktop changes leave it out. It has one job per installer set, on GitHub-hosted runners: Linux x64, Windows x64, macOS arm64 (`macos-15`) and macOS x64 (`macos-15-intel`, GitHub's Intel runner). Each job builds the Engine, packages the app with its installers, puts the installers' sizes and the installed size in the job summary, uploads the installers as one artifact (kept for five days) and runs `install-smoke.mjs`. On Linux that first run has no sysctl step, as on a stock Ubuntu 24.04, and its AppImage finding goes to the job summary; after the sysctl step the AppImage gets its own smoke test.

## The server child process

- **Starting.** The main process (`main.mjs`) forks `packages/server/dist/index.js` with Electron's own binary and `ELECTRON_RUN_AS_NODE=1`, so the server runs on Electron's Node instead of a separate Node install. The server's own Node children, such as the Personal Extension sandbox and Valen's decision server, start through `nodeProgram()` in `packages/server/src/platform/process.ts`, which adds the variable back to an allowlisted environment. The app does what `scripts/run-server.mjs` does for the launchers, through the functions both import from `scripts/server-supervisor.mjs`: the same heap size, `MARINARA_RESTART_SUPERVISOR` set to the app's PID (the server is its direct child, so `process.ppid` matches), a new server on exit code 75, and the same out-of-memory restarts.
- **Readiness.** Before forking, the app checks that `HOST:PORT` is free and shows an error dialog if it is not. It opens the window only when the server sends its `marinara:ready` message over the IPC channel, which it also sends while it shows the storage-blocked page. If the server exits before that, a dialog gives the exit code. The server's log goes to the terminal that started the app, and in a packaged app to its log file too.
- **Stopping.** Quitting (the tray's Quit, closing the window with Keep running off, the app menu and Cmd+Q on macOS, or SIGINT/SIGTERM to the app) closes the window and sends the server `{ type: "marinara:stop" }` over IPC. The server handles it like SIGTERM: it closes and writes the store's pending saves. This works the same on Windows, macOS and Linux. On Windows a parent cannot send a signal to a child that has no console, and `kill()` there ends the process at once. The app waits up to 10 seconds, the bound the launchers use, then kills the server.
- **Shutting down and signing out.** macOS sends both as a quit, so they take the same path. Windows sends no quit: Electron tells each window that the session ends, then ends the app and its child processes as soon as the handlers return. On Windows the app therefore keeps a hidden window that never shows and holds no page, which hears the session end while the app's own window is closed; its handler asks the server to stop and waits for it, up to the same 10 seconds. Nothing else in the app runs while it waits, so it asks a server that is still starting again every second (one that has not said it is ready may not listen yet) and ends one that is still running after 10 seconds. On Linux, systemd sends SIGTERM to the session's processes when it stops the session, which the app handles as a quit and the server as the stop message. A sign-out can end the app before that: Electron exits without a quit when the display or the session bus goes away, so the app sends a server that is still running SIGTERM as it exits.
- **Why not `utilityProcess`.** A utility process gets no Node IPC (`process.send` is undefined there, only Electron's `process.parentPort`), so the server would need Electron-specific code for its ready and stop messages. Its `process.execPath` is Electron's helper binary, which cannot run the server's Node helpers. A packaged app must therefore keep Electron's `RunAsNode` fuse on.
