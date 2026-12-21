# Desktop app (developer notes)

This folder holds the first part of Marinara Engine's Electron desktop app (issue #11270). It opens a checkout's built server and client in their own window, or runs as a packaged app folder with its data in the user-data folder. Nothing here ships to users yet: there are no installers, signing, tray or updater.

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

Only one copy runs at a time. Starting a second one brings the open window to the front. Closing the window quits the app.

## Package

```bash
pnpm build                  # the root build the package carries
pnpm --dir desktop package  # or: node desktop/package.mjs --out <folder> [-- <pnpm deploy options>]
```

This builds the app for the current system as a plain folder with electron-builder's `dir` target, in `desktop/dist` unless `--out` names another folder: `linux-unpacked/marinara-engine`, `win-unpacked/Marinara Engine.exe` or `mac-arm64/Marinara Engine.app`. There is no installer and no signing yet. It prints the folder's size and its ten largest parts.

- **Layout.** `main.mjs` goes into `app.asar`. The Engine sits beside it in the resources folder as plain files, in the checkout's layout: `packages/server` (its `package.json`, `dist` and production `node_modules`), `packages/client/dist`, the two scripts `main.mjs` imports, `README.md` and `docs/`. The server's dependencies come from `pnpm deploy --prod --node-linker hoisted`, from the workspace lockfile with its patches, like the Docker image's production install. The built shared package sits in `node_modules/@marinara-engine/shared`. Options after `--` go to that deploy, for example `--offline --store-dir <store>`.
- **Data.** The packaged app sets `DATA_DIR` to `data` in Electron's user-data folder (for example `~/Library/Application Support/Marinara Engine/data` on macOS, `%APPDATA%\Marinara Engine\data` on Windows, `~/.config/Marinara Engine/data` on Linux) and `MARINARA_ENV_FILE` to `.env` in that folder, unless the environment already sets them. A relative `DATA_DIR` in the environment is resolved from the server's package folder, as a checkout's server does, and the `.env` goes beside the folder it names. A relative path in the settings (`SSL_CERT`, `SSL_KEY`, `IMPORT_ALLOWED_ROOTS`, `FILE_STORAGE_DIR` and the rest) starts at the folder that holds the `.env`, in the server and in the app's own certificate check; a checkout keeps resolving them from the checkout. The server runs with that folder as its working directory and `NODE_ENV=production`. Nothing is written inside the app's folder: each update will replace it, and it is read-only once signed.
- **Log.** A packaged app has no terminal, so the app and its server also write their output to `logs/server.log` in the data folder. At 10 MiB the app renames it to `server.log.1` and starts a new one, so it keeps two files at most. A log the app cannot open or rename does not stop it: it tries again on the next line. Only the user who runs the app can read the log, because it can hold a one-time login setup code. The error dialogs name the file.
- **Checkout-only features.** The app sets `MARINARA_PACKAGED_APP=true`, which turns off the server's `sourceCheckout` capability (`packages/server/src/platform/host.ts`): the git updater (Settings shows the "cannot update itself" state that other installs without git show), the build's git reads and the Windows shortcut migration.
- **Fuses.** `RunAsNode` stays on for the server (see below), and so do `NODE_OPTIONS` (the server's heap size, `NODE_EXTRA_CA_CERTS`) and the `--inspect` switches, which the packaged smoke test needs until the signing work. `OnlyLoadAppFromAsar` is on and `GrantFileProtocolExtraPrivileges` is off. On macOS the app gets a new ad-hoc signature after the fuses change.

## Smoke test and checks

```bash
pnpm --dir desktop check    # type-check (JSDoc, tsc) and Prettier with the repository's config
pnpm --dir desktop smoke    # needs pnpm build first
pnpm --dir desktop smoke -- --packaged <executable>   # a packaged app
```

The smoke test starts the app with a hidden window, a temporary data folder and a free port, waits for the client to render and checks `/api/health`. It adds a server-side Personal Extension and checks that it runs in its sandbox on the app's own Node and answers (on macOS and Linux; Windows has no sandbox for them, and on Linux the step needs Bubblewrap, `bwrap`). It checks that a second copy hands over to the first, that other sites open in the system browser, and that the window follows an in-app restart onto a new `PORT` from `.env`. It then creates a chat, closes the window right away while the save is still waiting, starts the app again and reads the chat back.

With `--packaged` it runs a packaged app the same way, with its user-data folder in a temporary folder. Put the packaged folder outside the repository, so a path into the checkout fails. It also runs `native-modules.mjs` on the app's own Node, which loads every native add-on built for this system from the packaged dependencies, uses sharp, ONNX Runtime and canvas, and runs the Claude Agent SDK's binary. It checks that the update check reports an install that is not a git checkout, that TLS files named by relative paths in the `.env` are served by the server and trusted by the window (it makes the certificate with `openssl`, and skips the step without it), that the data, `.env` and log are in the user-data folder, that the app starts while its log file cannot be opened, that a full log keeps taking lines until it can be renamed, and that nothing inside the app's folder was created, changed or removed.

The **Desktop Shell** workflow runs when `desktop/`, a script the app imports, the server's dependencies or the server files the smoke test covers (the Node helper, the extension sandbox and `env.ts`) change. On Linux it installs Bubblewrap and runs the checks and the checkout smoke test under a virtual display. On Linux, Windows and macOS it packages the app outside the repository and runs the packaged smoke test.

## The server child process

- **Starting.** The main process (`main.mjs`) forks `packages/server/dist/index.js` with Electron's own binary and `ELECTRON_RUN_AS_NODE=1`, so the server runs on Electron's Node instead of a separate Node install. The server's own Node children, such as the Personal Extension sandbox and Valen's decision server, start through `nodeProgram()` in `packages/server/src/platform/process.ts`, which adds the variable back to an allowlisted environment. The app does what `scripts/run-server.mjs` does for the launchers, through the functions both import from `scripts/server-supervisor.mjs`: the same heap size, `MARINARA_RESTART_SUPERVISOR` set to the app's PID (the server is its direct child, so `process.ppid` matches), a new server on exit code 75, and the same out-of-memory restarts.
- **Readiness.** Before forking, the app checks that `HOST:PORT` is free and shows an error dialog if it is not. It opens the window only when the server sends its `marinara:ready` message over the IPC channel, which it also sends while it shows the storage-blocked page. If the server exits before that, a dialog gives the exit code. The server's log goes to the terminal that started the app, and in a packaged app to its log file too.
- **Stopping.** Quitting (closing the window, Cmd+Q, or SIGINT/SIGTERM to the app) closes the window and sends the server `{ type: "marinara:stop" }` over IPC. The server handles it like SIGTERM: it closes and writes the store's pending saves. This works the same on Windows, macOS and Linux. On Windows a parent cannot send a signal to a child that has no console, and `kill()` there ends the process at once. The app waits up to 10 seconds, the bound the launchers use, then kills the server.
- **Why not `utilityProcess`.** A utility process gets no Node IPC (`process.send` is undefined there, only Electron's `process.parentPort`), so the server would need Electron-specific code for its ready and stop messages. Its `process.execPath` is Electron's helper binary, which cannot run the server's Node helpers. A packaged app must therefore keep Electron's `RunAsNode` fuse on.
