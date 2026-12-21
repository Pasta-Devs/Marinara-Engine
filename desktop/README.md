# Desktop app (developer notes)

This folder holds the first part of Marinara Engine's Electron desktop app (issue #11270). It opens a checkout's built server and client in their own window. Nothing here ships to users yet: there are no installers, tray, updater or app-data folder.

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

## Smoke test and checks

```bash
pnpm --dir desktop check    # type-check (JSDoc, tsc) and Prettier with the repository's config
pnpm --dir desktop smoke    # needs pnpm build first
```

The smoke test starts the app with a hidden window, a temporary data folder and a free port, waits for the client to render and checks `/api/health`. It checks that a second copy hands over to the first, that other sites open in the system browser, and that the window follows an in-app restart onto a new `PORT` from `.env`. It then creates a chat, closes the window right away while the save is still waiting, starts the app again and reads the chat back. The **Desktop Shell** workflow runs both on Linux under a virtual display when `desktop/` or a script it imports changes.

## The server child process

- **Starting.** The main process (`main.mjs`) forks `packages/server/dist/index.js` with Electron's own binary and `ELECTRON_RUN_AS_NODE=1`, so the server runs on Electron's Node instead of a separate Node install. The variable also reaches the Node helpers the server starts with `process.execPath`. The app does what `scripts/run-server.mjs` does for the launchers, through the functions both import from `scripts/server-supervisor.mjs`: the same heap size, `MARINARA_RESTART_SUPERVISOR` set to the app's PID (the server is its direct child, so `process.ppid` matches), a new server on exit code 75, and the same out-of-memory restarts.
- **Readiness.** Before forking, the app checks that `HOST:PORT` is free and shows an error dialog if it is not. It opens the window only when the server sends its `marinara:ready` message over the IPC channel, which it also sends while it shows the storage-blocked page. If the server exits before that, a dialog gives the exit code. The server's log goes to the terminal that started the app.
- **Stopping.** Quitting (closing the window, Cmd+Q, or SIGINT/SIGTERM to the app) closes the window and sends the server `{ type: "marinara:stop" }` over IPC. The server handles it like SIGTERM: it closes and writes the store's pending saves. This works the same on Windows, macOS and Linux. On Windows a parent cannot send a signal to a child that has no console, and `kill()` there ends the process at once. The app waits up to 10 seconds, the bound the launchers use, then kills the server.
- **Why not `utilityProcess`.** A utility process gets no Node IPC (`process.send` is undefined there, only Electron's `process.parentPort`), so the server would need Electron-specific code for its ready and stop messages. Its `process.execPath` is Electron's helper binary, which cannot run the server's Node helpers. A packaged app must therefore keep Electron's `RunAsNode` fuse on.
