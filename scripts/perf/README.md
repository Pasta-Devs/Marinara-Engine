# Performance and phone/tablet QC scripts

## Phone and tablet checks: use real WebKit

iPhone and iPad run Safari's engine (WebKit). Chrome, even with CPU throttling, does not show the same slow spots,
so check phone and tablet speed and layout in WebKit. On a Linux machine (Ubuntu/Debian, including a fresh
cloud container), one command sets everything up and checks it works:

```sh
scripts/perf/setup-webkit.sh http://localhost:7860
```

It installs WebKitGTK's WebDriver and a virtual display the first time (about 20 seconds), starts them, then opens
the running app as an iPhone (375x812) and an iPad mini (744x1133) with **Show tap timings** on, taps Library (Chats
in the classic layout) and Home, saves screenshots to `/tmp/webkit-qc/smoke/` and prints the tap timings readings. Running it again only checks
that everything is still up. `--restart` fixes a stuck driver ("Maximum number of active sessions"), `--stop` stops
it all. Both only touch this setup's own browsers (the ones started by the driver in this `WEBKIT_QC_DIR`), so two
runs side by side with their own `WEBKIT_QC_DIR`, `WEBKIT_QC_DRIVER_PORT` and `WEBKIT_QC_PROXY_PORT` don't stop each
other.

Then drive your own checks:

```sh
node scripts/perf/webkit-qc.mjs taps --device tablet --tap '[aria-label="Library"]' --shot /tmp/webkit-qc/library.png
```

`--tap` takes a CSS selector or `text=Label` (the first visible button, link or tab containing that text), and can
repeat. For longer flows, import it:

```js
import { openDevice } from "./scripts/perf/webkit-qc.mjs";
const page = await openDevice("phone", { appUrl: "http://localhost:7860" });
await page.tap('[aria-label="Library"]');
console.log(await page.tapTimings()); // [{ label, shown, smooth, longest, server }, ...] in tap order
await page.screenshot("/tmp/webkit-qc/phone-library.png");
await page.close();
```

Put the tap timings readings in every phone or tablet QC report.

Reading a row: `Library 359 · 699 · 223 · 3× 665 (api 1 · code 2)` is tap to shown, to smooth, the longest frame
(all ms), then how many loads started during the tap and when the last one finished, split into server calls (api),
scripts and stylesheets (code) and pictures and fonts (media). `+150 pre` at the end means 150 of the code loads came
from the background preload queue (`lib/background-preload.ts`), not from the tap; it is approximate (a chunk the tap
needed that starts while a preload runs counts as pre too). A "first tap" reading in a QC report quotes both numbers:
the total and the total minus pre. A smooth of `≥8000` means the box's 8 s window ended the row; it is a cap, not a
real time. `webkit-qc.mjs`'s `tapTimings()` returns the split as fields (`loads`, `api`, `code`, `media`,
`preload`, `capped`) read from the row's `data-*` attributes. Two things are left out of a row on purpose: the background settings save (`/api/app-settings/ui`, sent a second after a synced preference changes) and the frames of an intentional animation that is already running, such as a game's narration typing itself out (`lib/intentional-animation.ts`); the longest frame still shows them.

How it works and its limits:

- The page is reached through a small local proxy (port 7899) that adds a same-origin script telling the app it is on
  an iPhone or iPad: touch media queries in JavaScript, `maxTouchPoints`, the iOS user agent and screen size. The app
  then picks its real phone or tablet layout.
- CSS `hover`/`pointer` media queries can't be faked, so CSS-only touch rules act like a mouse device. Rules keyed on
  `html[data-marinara-touch-device]` do apply.
- Painting goes through software GL, so `smooth` and long frames read higher than on a real iPad. Compare runs before
  and after a change rather than reading absolute numbers.
- Clicks are real WebDriver clicks; a script `element.click()` does not count as a tap and can't switch some tabs.
- Settings are saved on the server, so point it at a test data folder (`DATA_DIR=...`). On a new install it goes on in
  English from the language screen. By default it also closes the first-run tour and "What's New?", which the server
  remembers.
- It needs Ubuntu or Debian (it installs with `apt-get`, using `sudo` when not root). On a Mac, Safari's own
  Responsive Design Mode and Web Inspector do the same job.

## Android: Termux install and Android Chrome

Android users run the server in Termux (by hand or through the Android APK, which hands off to Termux) and open it
in Chrome or the APK's WebView (the same Chromium engine). Two checks cover that, plus a GitHub workflow for machines
that can't run them.

### Termux install and launch: `setup-termux.sh`

```sh
scripts/perf/setup-termux.sh                 # arm64 Termux, like phones; server on http://localhost:7861
scripts/perf/setup-termux.sh --from latest   # update the latest release to this checkout instead
```

It runs Termux's official Docker image (`termux/termux-docker`): Termux's own packages, Node.js, Android libc and
paths. Like the Termux app, it preloads `termux-exec`, so programs that start with `#!/bin/sh` or `#!/usr/bin/env` run
as they do on a phone (the image leaves it out). It installs `git` and `nodejs-lts` the way the install guide does,
copies this checkout (tracked and new files) into `~/Marinara-Engine`, runs the real `start-termux.sh --skip-update`
and waits until the server answers. On failure it prints the end of the launcher log (full log in `/tmp/termux-qc/`).
Use it for anything that touches dependencies, native modules, the build, `start-termux.sh` or start-up.

`--from latest` checks an update instead, which is where most Termux reports come from. It installs the newest release
(or a tag, `--from v2.5.1`) the way users do, as a clone of `main` served by a stand-in for GitHub inside Termux, starts
it and creates a character. Then it publishes this checkout as the next commit on that `main` and starts the release's
own `start-termux.sh` again, which updates to it the way it does for users: it fetches, protects the data, checks the
storage format, installs dependencies and rebuilds. It passes when the server comes back running this checkout's build
and the character is still there. The release itself installs with a 2 GiB Node heap, the workaround from #8902,
because a release can need more than the launcher's default to build; the update runs with the launcher's own settings.
Use it for anything that touches the launcher, dependencies, the build or the storage format. It installs and builds twice, so it takes about twice as long.

`--memory 4g` caps the container's memory like a phone's RAM. `start-termux.sh` sizes Node's heap from the RAM it
sees, so the container also gets a `/proc/meminfo` that shows the cap. Through emulation the build needs more memory
than on a phone, so read a failure under a cap from an ARM machine or the workflow.
`--check-args` (with any other options) checks them and prints the `/proc/meminfo` a `--memory` cap would mount, then
exits without Docker; the workflow runs it on every pull request.

- Needs Docker only, no KVM, so it works in cloud containers. Termux's mirror (`packages-cf.termux.dev`) must be
  reachable; sandboxed cloud environments need it on their allowed hosts.
- arm64 is the default because phones are arm64. On an x86 machine it runs through qemu CPU emulation (it sets that up),
  so the first build takes about 10 minutes (8 in a 4-core cloud container); on an ARM machine (or the workflow's ARM runner) it takes under a minute.
  Later runs reuse the Termux home volume and only rebuild what changed. `--fresh` starts over like a first install.
- `--arch x86_64` checks x86 Android (Chromebooks, BlueStacks and other PC Android). rolldown ships no Android x64
  binding, so the client build there uses rolldown's WebAssembly binding, which the client installs for it.
- Once the server is up, the phone/tablet checks can drive it: `setup-webkit.sh http://localhost:7861` or
  `setup-android.sh http://localhost:7861`. `--shell` opens a Termux shell, `--stop` stops the container.
- Not covered (it is Termux on a PC kernel): Android's phantom process killer, battery savers, storage permissions,
  the APK's Termux hand-off and real phone speed.

### Android Chrome: `setup-android.sh`

```sh
scripts/perf/setup-android.sh http://localhost:7860
node scripts/perf/android-qc.mjs taps --device tablet --tap '[aria-label="Library"]' --shot /tmp/android-qc/library.png
```

It installs the Android SDK parts it needs (emulator, an Android 15 Google APIs image, about 2 GB once), boots a
headless Pixel 7 emulator, starts the ChromeDriver that matches the emulator's Chrome and forwards the emulator's
`localhost:7860` to this machine's (so the app sees the same localhost address Termux users open). The smoke test opens
the app as a phone (412x915) and an 8" tablet (800x1280) with **Show tap timings** on, taps with real touch events and
prints the readings. `android-qc.mjs` takes the same commands and `openDevice()` API as `webkit-qc.mjs`.

- Needs `/dev/kvm` (a Linux PC with virtualisation on, or a GitHub runner). Without it Android doesn't boot at a usable
  speed, and the script says so and stops. Cloud containers usually have no KVM: use the workflow below.
- The emulator runs on a PC processor and Chrome is the version on the system image, so timings read faster than a
  mid-range phone. Use it for Android layout, touch, keyboard and Chrome behaviour; compare speed before and after a
  change, and use WebKit for speed findings.
- Don't run Termux inside this emulator: it is x86_64, and phones are arm64. Use `setup-termux.sh` for Termux.

### Machines without KVM: the **Android QC** workflow

`.github/workflows/android-qc.yml` runs on demand (Actions > Android QC > Run workflow, pick the branch). `termux` runs
`setup-termux.sh` natively on an arm64 runner twice, once as an install and once as an update from the latest release
(`--from latest`), with an optional memory cap; `android` builds the branch, starts it and runs `setup-android.sh` on a
runner with KVM. The tap timings land in the run summary; screenshots and logs are attached to the run.

Pull requests to `staging` or `main` that change `start-termux.sh`, the dependency files, the build configuration, the
scripts the launcher runs or the storage format run the two `termux` jobs on their own.

## Footprint

`footprint.mjs` records what the Engine costs a machine: the time from start to ready, the number of processes and
their total memory when ready and again after an idle period, memory per process after that period, and CPU use
averaged over it. It is the baseline for the desktop app in #11270. It runs on macOS, Linux and Windows and needs a production build (`pnpm build`).

```sh
node scripts/perf/footprint.mjs server                  # the built server alone
node scripts/perf/footprint.mjs browser                 # the server plus the app open in headless Chromium
node scripts/perf/footprint.mjs tree --pid 12345        # a process that is already running, with everything below it
```

- `server` starts `packages/server/dist/index.js` on a free loopback port with an empty data folder in the system's
  temporary folder, and waits for the server's ready message. `--data-dir DIR` uses another data folder instead; give
  it a copy, since the server may migrate what it opens.
- `browser` does the same, then opens the app in Playwright's Chromium (the full build in its new headless mode) and
  waits for the page's load event and quiet network. It reports the server, the browser and both together.
- `tree` measures a running process and all its descendants, for the desktop app or for a start through a launcher
  (the launchers start the server through `scripts/run-server.mjs`, one more Node process that `server` mode leaves
  out). Its first reading is taken when the script starts.
- `--idle SECONDS` sets the idle period (default 30). The period starts at ready, so it also holds the work the server
  defers until after start-up; a longer period shows the steady state.
- `--json FILE` writes the same data as the table, with every process and the server's own start-up timeline.

The script prints each memory metric it uses with a one-line description. On Linux it reads PSS from
`/proc/PID/smaps_rollup`, which splits a shared page between the processes that map it, so totals add up; RSS is
printed beside it. On macOS it prints RSS from `ps` and the physical footprint from `footprint`, the number Activity
Monitor shows. On Windows it prints the working set and private bytes. RSS and the working set count a shared page in
every process that maps it, so their totals for a browser's many processes read high: compare PSS or the physical
footprint where the platform has one, and compare a platform only with itself.

How to read it:

- Memory at ready includes start-up garbage that the next collection frees, so the reading after the idle period is the
  one to compare.
- Idle CPU is a percentage of one core, from each process's CPU time at the two readings, so a process that exits
  during the period is not counted. Headless Chromium paints in software, so animations cost more CPU here than in a
  browser that paints on the GPU.
- The server runs with `NODE_ENV=production`, `LOG_LEVEL=info` with request lines off and JSON log lines, so the script
  can read its start-up timeline. It drops `FILE_STORAGE_DIR`, `MARINARA_FILE_STORAGE_DIR`, `SSL_CERT` and `SSL_KEY`
  from the shell, so it always uses its own data folder over plain HTTP. Everything else is the default.
- Run it on an otherwise quiet machine and compare runs on the same machine. Readings move by tens of MiB between
  runs.

## Start-up with large chat histories

`startup-history.mjs` measures how long a start takes when the data folder holds years of chats, on a computer and as
the phone build. The store needs to know which chat each message belongs to. A start learns it from the `messages` file
of every chat and keeps it in `storage/message-index-cache.json`, and the next start reads only the files that changed
since. This shows what both kinds of start cost:

```sh
pnpm install
pnpm build:shared && pnpm build:server
pnpm exec playwright install chromium webkit
node scripts/perf/startup-history.mjs                               # every size, everywhere, five starts each
node scripts/perf/startup-history.mjs --size small --on webkit      # one size in one engine
```

It makes three data folders, one after another, with the server's own storage services, so the files are what the Engine
writes: `small` (20 chats, 4,000 messages, 60 MB), `medium` (150 chats, 60,000 messages, 490 MB) and `large` (600 chats,
300,000 messages, 2.3 GB). The text is made of a fixed word list and is the same every time. Each folder is deleted
once it was measured. The whole run takes about ten minutes on an Apple M4 and needs 3 GB of free disk space.

- `node` starts the built server and stops the clock when `GET /api/chats` is answered. The clock runs from the start of
  the process.
- `chromium` and `webkit` start the phone build in the on-device core's test bed (`e2e/web-core-bed/`), each time in a
  new browser. The clock runs from the start of the core's worker. The phone's storage is the data folder on this
  computer's disk, behind the bed's relay.
- Each of the three is started without the index first, and then as often `with the index`, which one more start in
  between keeps. That one runs until the Engine has written the file, a few seconds after it answers.
- `--runs N` changes the number of starts of each kind (default 5). One more start comes first and is not counted.
- `--folder DIR` makes the data folders in `DIR` and `--keep` leaves them there. A size that is already in `DIR` is
  measured as it is and not deleted, so you can also change one by hand, such as by installing agents in it.
- `--json FILE` writes every start with all its numbers.

It prints the files and bytes of each folder, then the time to the first answer as median and worst, split into:

- **listing**: finding the files. On a computer this is the walk that sets private file modes and the listing of each
  table's folder; on a phone it is the storage's one list, and the same walk in memory.
- **reading**, **parsing** and **indexing** the `messages` files. Reading includes the decoding from UTF-8. A phone also
  reads the `.bak` beside each file. Indexing notes the chat of each message and looks for messages in the wrong file.
  With the index these are the times of that one file and of comparing every file's size and time.
- **the rest**: loading the code, the other tables, the seeds and migrations, the routes and the request itself.

A second table has the peak memory of the server's process or of the page's (the physical footprint on macOS, the
resident size on Linux, nothing on Windows), the reading and parsing speeds, and what a phone's reading is made of.
Below it are the time of the request, the slowest steps from the server's own start-up timeline, and the other tables
that took longest.

How to read it:

- The files were written moments before, so the disk's cache holds them. A first start after a reboot reads more slowly.
- The relay in the bed is a WebSocket on this computer. In the apps it is a message channel to the app's own storage, so
  compare the engines with each other, and measure a real phone before you trust its share of the time.
- A real folder also holds pictures, agent runs, memories and Game state, which the made ones leave out, and usually
  installed agents, whose code each start loads.
- It was tried on macOS alone so far.
- The timings come from outside the store (`startup-history-node.mjs`, `startup-history-worker.mjs`), by the files it
  reads and the text it parses. If the store starts in another way one day, the tool stops with an error that says so.
- WebKit's clock has steps of 1 ms, so its parts are sums of rounded times.

## Other scripts

- `idle-animation-guard.mjs`: fails when an endless animation keeps running on something nobody can see on a phone or
  tablet (battery). Then it leaves Home untouched on a computer (1280 by 860, a mouse) for 30 seconds, prints the
  endless animations still running, and fails if a decorative loop is among them (the idle rest) or does not start
  again after a pointer move. It does the same with each seasonal theme on Home (`?seasonalPreview=`), where every
  endless animation the theme brings must rest, and must also hold still while the window has no focus. A new
  `seasonal-*.css` file is picked up without a change here. It needs a character on the server. `node scripts/perf/idle-animation-guard.mjs [baseUrl]`.
