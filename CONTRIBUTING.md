# Contributing to Marinara Engine

This is the canonical contributor guide for Marinara Engine. Use it with `README.md` for the product overview, `CHANGELOG.md` for release notes, and `AGENTS.md` as the repository's coding-agent companion. All participants are expected to follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## Tech Stack

| Layer    | Technology                                                     |
| -------- | -------------------------------------------------------------- |
| Frontend | React 19, Tailwind CSS v4, Framer Motion, Zustand, React Query |
| Backend  | Fastify 5, file-native JSON storage                            |
| PWA      | Web App Manifest, a small service worker for notifications     |
| Shared   | TypeScript 6, Zod                                              |
| Build    | Vite 8, pnpm workspaces                                        |

## Development Setup

Prerequisites:

- Node.js 24 LTS+
- Git
- pnpm via the repo-pinned `packageManager` if you are not using the launchers

Typical local setup:

```bash
git clone https://github.com/Pasta-Devs/Marinara-Engine.git
cd Marinara-Engine
git checkout staging
pnpm install
pnpm build
pnpm dev
```

> Active development happens on `staging`, not `main`. See [Branches](#branches) below before opening a PR.

Useful entry points:

- `pnpm dev` starts the server and client with hot reload.
- `pnpm dev:server` builds the shared package, then starts only the API server. If shared source changes while it is running, rerun `pnpm build:shared` and restart the server; the server watcher intentionally ignores shared build output.
- `pnpm dev:client` starts only the Vite frontend.
- `start.bat`, `start.sh`, and `start-termux.sh` run the launcher flow, including git-based auto-update and optional browser auto-open.
- `tools/dev-mcp/` is an optional MCP server for coding agents working on the engine: it reads prompts, cache statistics and logs from a local engine, runs typechecks and regressions, and restarts the engine without using the launchers. It is not a workspace package. See [tools/dev-mcp/README.md](tools/dev-mcp/README.md).
- Platform launchers and `pnpm start` supervise explicit in-app restarts in the same console; exit code 75 requests a replacement after the server exits. Development watchers should be restarted from their terminal, not Advanced Settings.

Copy `.env.example` to `.env` when you need to change ports, HTTPS settings, or launcher behavior such as `AUTO_OPEN_BROWSER=false`.

## Branches

Marinara Engine uses two long-lived branches:

| Branch    | Role                                                                                                    |
| --------- | ------------------------------------------------------------------------------------------------------- |
| `staging` | Active development and testing. This is the only target for feature, bug-fix, and documentation PRs.    |
| `main`    | Stable release branch. Only `SpicyMarinara` may promote tested work from `staging` or publish a hotfix. |

Guidelines:

- **Base your feature branch on `staging`**, not `main`. Run `git checkout staging && git pull` before branching.
- **Open PRs against `staging`**. The GitHub web UI defaults to `main` (the repo's default branch); change the base to `staging` when filing the PR.
- Every PR must pass the required GitHub checks and the **Dottore Review** status before merge, with every review thread resolved. CodeRabbit reviews each ready PR into `staging`, then each push to it, and its finished review sets that status. While CodeRabbit is rate limited, [Dottore](.github/dottore-review/README.md) reviews in its place. If no review sets the status, comment `@coderabbitai review`; an owner, organization member or collaborator can also comment `/dottore`. See [CodeRabbit and Dottore](.github/dottore-review/README.md#coderabbit-and-dottore). These gates cannot be bypassed by developers.
- PRs authored by active Pasta-Devs organization members or owners do not require a separate human approval. Organization members with repository merge permission may merge a ready PR into `staging` after the automated gates pass.
- Outside and first-time contributors may submit only to `staging` and need an approving review from repository owner `SpicyMarinara` in addition to the automated gates. Approval from another Pasta-Devs member does not satisfy this gate.
- Only `SpicyMarinara` may update or merge into `main`. Normal releases are promoted from the same repository's tested `staging` branch; direct mainline work is reserved for an owner-owned `hotfix/*` branch in this repository.
- Update checks and installation guides continue to track `main`, since end users install from released versions.

## Repo Layout

- `packages/client/` — React frontend, PWA shell, and UI components
- `packages/server/` — Fastify API, file-native storage, importers, and AI agents
- `packages/shared/` — Shared types, schemas, constants, and `APP_VERSION`
- `android/` — Android WebView wrapper for the Termux-served local app
- `win/` — Windows installer sources and helper scripts
- `docs/` — Docs and repo media assets
- `start.bat`, `start.sh`, `start-termux.sh` — platform launchers

Official downloadable agent and capability-package sources live in the separate [Pasta-Devs/Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents) repository. Fixes to agents such as Illustrator, Music DJ, and Lorebook Keeper—including their definitions, default prompts, package-owned runtime code, metadata, artwork/assets, manifests, artifacts, and catalog validation—must use that repository's issues and target its `staging` branch.

Marinara Engine owns the host integration: package loading, capability APIs and shared contracts, Engine UI/settings, storage, provider/model routing, orchestration, and compatibility handling. A fix can therefore mention or affect a downloadable agent while still belonging in Engine when it changes only how the host loads, configures, or executes the package. Determine the owning repository before opening an issue, branch, or PR, and split cross-repository changes when both package content and host integration need updates.

The Engine update channel also selects the official Agent channel. Stable Engine builds use Marinara-Agents `main`; a git installation on Engine `staging` automatically reads the matching catalog and artifacts from Marinara-Agents `staging`. This lets Agent changes be tested end to end before the owner promotes both repositories to `main`.

## Prompt Leaf Content Is Verbatim (Decision + Threat Model)

**Invariant:** what the model receives inside a prompt section equals what the user typed. Prompt _leaf_ content — character card fields, persona, lorebook entries, memories, scene text, example dialogue — is passed to the model **verbatim**. Do not HTML-escape `<`, `>`, or `&` in this content. Users legitimately organize cards and lorebooks with angle-bracket / HTML-style tags (`<thinking>`, `<scenario>`, `<div>`), and those must reach the model as written.

**Why this is safe.** Marinara is a local, single-user tool. The person who authors or imports a card is the same person any "injection" in that card would target — so the worst realistic outcome of an unescaped tag is the model role-playing something odd, which the user sees in their own chat and fixes by editing their own card. That is a rare, self-inflicted, self-correcting annoyance, not a security boundary. An LLM also does not parse the prompt as an XML document, so a stray `<` cannot "break out" of a section the way it would in a real parser — escaping it only corrupts text. Escaping traded that non-threat for a constant, real harm (mangled cards, broken roleplay HTML, wasted tokens).

**Optional multiplayer changes the boundary.** The local-only rationale above applies to ordinary single-player use. Multiplayer peers and model output remain untrusted even after password authentication. Keep prompt leaves verbatim, review the shared persona/card text at admission, and enforce the room policy at rendering, storage, command and tool dispatch. Peer traffic uses a separate restricted listener; never proxy it into ordinary Engine routes or load the host's web client. See [multiplayer architecture and proof](docs/development/multiplayer.md).

**Structure is separate from content.** The framework's own section wrappers (`<description>…</description>`, `<last_message>…`, etc.) are emitted by `wrapContent` _around_ leaf content, from fixed section names. Verbatim content therefore cannot alter structural tags; it only changes what sits inside them.

**What stays escaped (do not "harmonize" these back into the leaf path).** The agent value/attribute escapers — `escapeXml` / `escapeXmlAttribute` in `agent-executor.ts` and the local escaper in `knowledge-router.ts` — escape dynamic values into XML _attributes_ and into strict, machine-parsed agent output (world-state documents, entry catalogs). Those are genuinely parsed downstream, where a stray `"` or `<` breaks an attribute or element, so they must stay escaped. Note that `agent-executor.ts` also escapes some of the same card fields into element _content_ of that parsed document — a different consumer with different rules. It is **not** a reason to re-escape the main prompt path.

**If you are about to re-add escaping here: don't.** It has been tried repeatedly (see the flip-flop history in `CHANGELOG.md` and the header comment in `packages/server/src/services/prompt/prompt-escaping.ts`), it corrupts legitimate cards, and it protects against nothing in this deployment model. If a future multi-tenant or shared-marketplace deployment ever changes the threat model, the correct response is a validation/consent step at the import boundary — not silent per-token escaping of everyone's content at prompt-assembly time. Check with a maintainer before changing this.

## Validation

The POSIX terminal-shutdown regression uses Python 3 from `PATH` (standard-library `pty` only) to verify real terminal closure; no Python package installation is needed.

Baseline validation:

```bash
pnpm check
```

This runs the Impeccable project-context guard and localization checks, builds the shared package, then runs side by side: Prettier verification, client ESLint, the type checks the builds do not cover, and the server and client production builds. The builds type-check shared and the server, so `pnpm check` skips the separate `tsc --noEmit` passes that `pnpm lint` (still available) runs for them; a low-memory build (`MARINARA_LOW_MEMORY_BUILD=1`, Android) does not type-check, so there `pnpm check` runs those passes first. Each output line names its lane, and every failed lane is listed at the end. On a machine with little memory (8 GB), set `MARINARA_CHECK_JOBS=1` to run one lane at a time.

`pnpm check` also runs `pnpm node-imports:check`. The client and shared packages may not import Node's built-in modules, and they compile without Node's types, so `process`, `Buffer` and other Node globals fail their type check. Shared code also compiles without the browser's types, so it may use only the globals declared in `packages/shared/src/web-globals.d.ts`: web standards that browsers and Node both have, and that the planned phone app will have to provide. A server file may only when `scripts/server-node-imports.txt` lists it, and it writes the `node:` prefix (`node:fs`, not `fs`). The list is meant to shrink, so call a helper in a listed file before you add a path to it, and give the reason in the pull request when you do add one (#10605).

`pnpm check` also runs `pnpm helper-copies:check`. It fails when a file under `packages/*/src` declares its own copy of a helper that the shared package, the server or the client already exports: `isRecord` (`isJsonRecord` in shared), `recordOrEmpty` and `recordOrNull`, `parseJsonRecord`, `trimmedStringOrNull` and `trimmedStringOrEmpty`, `stringOrEmpty`, `finiteNumberOrNull`, `isTrueFlag`, `errorMessage`, `clamp`, `escapeRegExp`, `escapeXmlAttribute`, `sleep`, or the CRC-32 function. A wrapper around `Object.prototype.hasOwnProperty.call` fails too: call `Object.hasOwn` instead. It compares what a short top-level function does, not its name, so a copy under another name fails too, and the message names the helper to import. `scripts/helper-copies.txt` lists the copies that were already there, each with the reason it stays. That list is also meant to shrink: add a line only when your function has to behave differently from the helper, and give the reason in the pull request.

After building the shared package, `pnpm check` also runs `pnpm web-features:check` (#11270). On a phone, the server's core runs in the app's web view, which throws on the one line that calls a JavaScript built-in or web API its version lacks. The check reads every file the phone bundle loads with the TypeScript type checker and finds each use of JavaScript newer than ES2022, Intl, shared memory (`SharedArrayBuffer` and `Atomics`), a web API or one of its options, iterating a web object, or a regular expression with a lookbehind, the `v` flag or modifiers. `scripts/web-core-features.json` lists each of these features with the first iOS and Android WebView that have it, and its `floor` names the oldest the phone build runs on: iOS 17.4 and Android System WebView 124. Each failure names the feature and the places that use it:

- **A feature the table does not list yet.** Add its entry: its key in MDN's browser compatibility data and the first iOS and Android WebView that have it. If the floor lacks it, the check then fails as in the next case.
- **A feature the floor lacks.** The message gives the first versions that have it. Rewrite each place with what the floor has, as `utils/parse-url.ts` stands in for `URL.parse`. If only the phone build needs the feature, cover it in `packages/server/src/platform-web/node/globals.ts`, which only the phone build loads. A place that tests for the feature and works without it is covered too. Either way, add a `covered` to the entry that says how, with the test that proves it.
- **An entry that no file uses any more.** Remove it.
- **Code that counts on Node.** This is a Node global that `platform-web/node/globals.ts` does not supply (`require`, `__dirname`), code that loads code (`eval`, `new Function`, an `import()` with a computed name), or `import.meta.dirname` and its like. The phone build is one bundle with no folder of its own, and what the build changes does not reach code compiled at run time. Write the place another way, or put it in a platform module and give that module a web version. A bundled package that starts to compile code fails too: check that a phone can run it, and say what it compiles in the `loadsCode` of its entry.

The check also reads the scripts that the apps carry as they are, without a build step, so their syntax counts as well: `?.`, `??`, top-level `await` and the rest of `syntax` in the table. `mobile/core/`, which loads the phone bundle, keeps to the same floor. The connect screen in `mobile/connect/` also has to work on phones too old for the core, so it has a lower floor, `connectFloor` in the same file: iOS 16 and Android System WebView 61. There the check also counts built-ins newer than ES2017. Write the older form when it names one of these. A `covered` does not count for a place in `mobile/`.

The check takes about 17 s on a Mac. `node scripts/check-web-features.mjs --list` prints every use, with how the phone build covers it, and `--ios 16.4 --webview 116` lists what other versions lack.

**Windows note:** the repo checks out with LF line endings on every platform (`.gitattributes` sets `* text=auto eol=lf`, which overrides Git for Windows' `core.autocrlf=true` default), so `pnpm check` behaves identically to CI. A clone made before this rule existed still has CRLF in its working tree and will fail Prettier on every file until you refresh it once — commit or stash any work first, then run:

```bash
git rm -r --cached . -q && git reset --hard
```

A fresh clone needs nothing.

Run the individual formatting and lint checks while iterating:

```bash
pnpm format:check
pnpm lint
```

Use `pnpm format` to apply Prettier to the maintained TypeScript and TSX source scope.

Useful follow-up checks:

```bash
pnpm version:check
pnpm regression
pnpm regression:prompt
pnpm smoke:ui
pnpm smoke:production
pnpm regression:ui
```

`pnpm smoke:production` opens the compiled frontend with the compiled server in isolated test data,
using desktop Chromium, mobile Chromium, and mobile WebKit. Run `pnpm check` first to build it. The
required PR check runs its Chromium case; this catches startup failures that the Vite development
server and HTTP-only container health checks cannot detect.

Regression guards:

- `pnpm regression` (or `pnpm regression:node`) builds the shared package once, discovers the complete Node regression set from the filesystem, and runs the files in parallel, one per CPU core by default. Each file's output prints as one block with its result. Set the number with `--concurrency <n>` or `REGRESSION_CONCURRENCY`; `--concurrency 1` runs one file at a time with live output. A file that fails or times out beside others runs once more on its own after the rest, and that second run decides its result (unless more than 20 files missed). Pull requests and staging pushes retain this complete lane on hosted runners: `--shard <i>/<n>` runs one of `n` disjoint slices, dealt slow-first, and the eight CI shards report through the single `complete-node-regressions` check.
- `pnpm regression:prompt` runs fast deterministic checks for prompt assembly, lorebook keyword matching, macros, summaries, and mode-specific generation gates.
- `pnpm smoke:ui` runs only the `@smoke` tests on desktop Chromium, with one worker. This small suite covers the Home shell, settings persistence, chat-mode navigation, generation stop/refusal, Conversation and Roleplay reasoning, and Game narration. Development PRs into `staging` run it inside the existing required `pnpm-validate` check, so a smoke failure blocks merging. Staging pushes run it as `browser-smoke`. Both replace the full browser matrix at those development boundaries. Keep the smoke selection small; feature-specific regressions belong in focused local runs and the full matrix.
- `pnpm regression:ui` still runs the full Playwright suite across desktop Chromium, Android-sized Chromium, and iPhone-sized WebKit. GitHub runs the full matrix nightly at 08:17 UTC against `staging`, on manual dispatch, and on PRs into `main` (including promotion and hotfix candidates). Every test job uses the same immutable commit from its triggering event; the `regression-revision` job records that SHA in its summary. Full-matrix checks retain the `desktop-chromium`, `mobile-chromium`, and `mobile-webkit` verdicts; ordinary development runs skip those full lanes.
  A test that checks nothing a phone changes runs on desktop Chromium only. When that holds for every test in a spec, add the file name to `e2e/desktop-only-specs.ts`. For one test in a mixed spec, end its title with `@desktop-only`. The two mobile projects skip both, and `scripts/regressions/tooling/playwright-config.regression.ts` fails when a listed spec no longer exists. Keep a test on all three projects when it reads the viewport, touch or keyboard input, the browser engine, layout or computed styles, when it branches on the project name, when it plays media, moves a file, drags, draws on a canvas or calls a browser API, or when you are unsure. `@smoke` tests stay on all three as well.
  A test that checks no colour runs in the dark theme only: its theme loop goes over `ONE_THEME` from `e2e/ui-state-fixture.ts`, not over `["dark", "light"]`. Loop over both themes when the test checks a colour, a contrast or a theme token, or when you are unsure.
  A nightly or manual full run ends with `nightly-report`. Its summary lists the failing tests and compares them with the last three full runs on the same branch that have results. A test that passed in each of those three runs and fails now has started failing, and the summary names the pull requests merged since the newest of them. A test that passed in only some of them is listed as intermittent, with no pull request named. On `staging`, `nightly-issue` keeps one `[Issue]: The nightly full browser matrix fails on staging` issue up to date and assigns it to `SpicyMarinara` when it opens it. Each run rewrites the issue's lists. A run in which tests started failing comments them and mentions the authors of the merged pull requests, and a passing run closes the issue. When a comment mentions you, check whether your pull request broke one of the tests listed there.
  Browser runs clear `.tmp/playwright-data` and use disposable app-server fixtures. Local runs start separate desktop and mobile servers; hosted jobs start only the pair their selected project needs. Stop any process already using the configured Playwright ports before running tests; the suite does not reuse a running development server.
- `node scripts/run-regressions.mjs` (what `pnpm regression` runs) gives each regression file its own throwaway `DATA_DIR`, `FILE_STORAGE_DIR` and `.env` (through `MARINARA_ENV_FILE`) and removes them when the file finishes. A regression that sets these variables itself keeps its own values. Use `--filter <text>` to run a subset.
- Most of a small regression's time is starting its process and loading modules, so the runner runs the files listed in `BATCHED_REGRESSION_PREFIXES` (`scripts/run-regressions.mjs`; today `scripts/regressions/game-ruleset/`) 20 at a time in one shared process. Each file there gets back the environment and working directory it started with, but modules load once per batch, so a setting a module reads as it loads (such as `DATA_DIR`) keeps the first file's value. List only folders whose files mostly don't depend on saved data, servers or child processes: such a file usually fails in the batch and runs again alone, which costs its time twice. A file that fails there runs again alone, and so does every file of a batch that crashes, hangs or doesn't exit, so a failure is always decided by a run of its own. A file can still pass in a batch only because of something an earlier file left behind, so `--isolated` (or `REGRESSION_ISOLATED=1`) gives every file its own process, and the nightly, manual and `main` pull request runs use it.
- `pnpm test` checks the Windows installer layout, then runs the Node regression lane. It does not run the UI lane; invoke `pnpm regression:ui` explicitly for browser validation.

Before pushing, run `pnpm check` and the regressions covering the behavior you changed. For browser-affecting work, run `pnpm smoke:ui` plus the relevant spec files or named cases. Include mobile Chromium and WebKit when changing responsive layout, touch/keyboard behavior, media playback, or browser-specific APIs. Shared shell, styling, storage, or routing changes warrant broader coverage. Running the entire browser matrix before every push is not required.

For example, select a focused desktop regression or a mobile case without running every spec:

```bash
pnpm regression:ui e2e/game-verb-only-turn.e2e.ts --project=desktop-chromium --workers=1
pnpm regression:ui e2e/core-flows.e2e.ts --project=mobile-webkit --grep "chat mode tabs" --workers=1
```

Record the commands, results, and tested revision in the PR. Rerun affected checks after later edits; do not present results from an earlier revision as validation of changed code. Explain any unavailable browser or skipped coverage. These automated checks do not replace manual verification of the changed behavior.

To run the full hosted matrix on the current staging candidate, use `gh workflow run playwright.yml --ref staging`. Select another existing branch or tag with `--ref`, and add `-f expected_sha=<full-commit-sha>` to reject the run if that branch/tag has moved off the intended candidate. Every checkout uses the triggering SHA; the input never selects code from another branch inside the run. Wait for all three browser verdicts and the Node lane before treating that candidate as validated.

**Nightly run:** GitHub schedules workflows from the default branch, so the nightly trigger runs from `main`. The scheduled job only dispatches a full run on `staging`; test code and cache writes stay in the selected branch's own context. Promotion PRs into `main` run the full matrix from their proposed workflow. A nightly green result on an older staging commit does not validate a later release candidate.

### Where a Node regression goes

The Node lane has grown past 1,700 files, most of them in one flat folder and many repeating the same setup. To keep new ones findable, fast and worth running:

- Put a new regression in the folder for the part of the app it covers, such as `scripts/regressions/chat/` or `scripts/regressions/game-ruleset/`. `REGRESSION_AREAS` in `scripts/check-regression-layout.mjs` lists the folders and what each one covers. Add a folder there when none fits.
- When a regression fits a feature's folder and also `decision`, `security`, `server` or `ui`, put it in the feature's folder: an extension sandbox check goes in `extensions/`, and a lorebook entry that a Decision question activates goes in `lorebook/`. Those four folders hold what no one feature owns: the Decision model itself, app-wide access checks, the server process and shared storage, and the client shell. `pnpm regression:security` runs every file in `security/` and any other file with `security` in its path, so keep the word in the name of a security check that goes in a feature's folder.
- When a file already covers the feature you changed, add your case to it rather than starting a new file. Each file starts its own process and loads its imports from scratch: for a ruleset regression that takes more than a second before its first check runs. To find one, search for the function, route or setting you changed (`git grep -l <name> -- scripts/regressions`) and list the files about the feature (`node scripts/run-regressions.mjs --list --filter <word>`). If you changed the behavior on purpose, update the expectation in that file rather than adding a new test beside it.
- Test what the code does: import it, call it and assert on the result. Don't read the app's source files as text and match patterns in them. Those checks break on harmless refactors and still pass when the behavior is broken. If a file names source for another reason the check can't tell apart (it starts the real server, say), or reading the source is the point (a build or packaging check), give the reason in a `regression-layout: source-path <reason>` comment.
- Assert on what a caller or user gets: the returned value, the saved file or record, the HTTP response, the prompt sent to the model. A check that a mock was called, or that matches exact log text or the order of internal calls, breaks on refactors without catching broken behavior.
- Make sure the test fails without your change. Undo the source change for a moment, keep the test, and run it: it should fail, for the reason you expect. A test that passes either way guards nothing.
- Don't loosen or delete an existing check to make your change pass. If its expectation was wrong, change it and say why in the pull request.
- For a file of several independent checks, write each as a named case and run them with `runNamedCases` from `scripts/regressions/fixtures/named-cases.ts`, as `scripts/regressions/prompt/macros.regression.ts` does. Each case prints `ok -` or `not ok -` with its name, so a failure says which check broke, and one failing case doesn't hide the ones after it. Existing files don't need converting.
- In a ruleset regression, import the 5e example's text, the package `manifest(minor)`, `parsed`, `refused`, `of` and `getCapabilityPackageInstallIssue` from `scripts/regressions/fixtures/ruleset-harness.ts` instead of writing them out again. The install gate reads only the manifest and document it is given, so the file needs no temporary `DATA_DIR`.
- For a stand-in provider, call `startFakeProvider` from `scripts/regressions/fixtures/fake-provider.ts` instead of writing an HTTP server. It listens on a free loopback port, hands your handler each request's whole body as text, and its `close()` ends open connections first. For a throwaway data folder, call `makeTempStore` from `scripts/regressions/fixtures/temp-store.ts` before the file's first server import. It sets `DATA_DIR` and `FILE_STORAGE_DIR`, and its `remove()` closes the database before deleting the folder, which Windows needs.

`pnpm check` runs `pnpm regression:layout-check`, which enforces the folder rule and the source-text rule for new files. The files that predate it are listed in `scripts/regressions/layout-exceptions.json`, and that list never gains a file, except that the parts of a split file take its place. Remove a `topLevel` entry when its file moves into an area folder. Remove a `readsSource` entry when its file stops reading source, and change its path when the file moves.

### Writing a Node regression

CI runs the full Node lane on Linux only (Platform Artifact Checks runs a few launcher and shutdown regressions on Windows and macOS, on pull requests that touch builds or platform files, and after merges into `staging`), and most regressions are written on Linux or macOS, so one can pass every check and still fail on every Windows machine. Write each one to run on all three:

- Give `import()` and `--import` a file URL, never a bare path: wrap the resolved path in `pathToFileURL(…).href` (from `node:url`), as `debug-log-line-breaks.regression.ts` does for `tsx/esm`. On Windows, `C:\…` reads as a URL with the scheme `c:`.
- Build paths with `join`, and compare them with `/`-based strings or patterns only after `.split(sep).join("/")`. Escape a path before putting it in a regular expression, since Windows paths contain `\`.
- Name the encoding when a test reads or writes text: `"utf8"` in Node, `"utf-8"` in Python, whose default on Windows is the system code page.
- Pass a long script to a child process on stdin, not as a `-c` or `-e` argument: Windows limits a whole command line to 32,767 characters.
- Point `GIT_CONFIG_GLOBAL` at an empty file in the test's temporary folder. Git for Windows cannot open `os.devNull` (`\\.\nul`) as a config file.
- Treat `EBUSY` or `EPERM` while deleting a fixture as a possible bug. Windows cannot delete a file that is still open, so the code under test may be leaving it open (sharp's file cache did).
- Say when a check needs POSIX: `O_NOFOLLOW` is undefined on Windows, `chmod` cannot make a file unreadable there, and Windows cannot run a `/bin/sh` script as a fake command. Skip only what cannot run, with a printed reason. Skip a whole file only when all of it needs POSIX or covers a feature that runs only there, as `decision-sidecar-runtime.regression.ts` does for a sidecar that runs only on Linux x64.

## Logging

All server-side logging goes through a shared [Pino](https://getpino.io/) logger instance exported from `packages/server/src/lib/logger.ts`. The `LOG_LEVEL` environment variable controls the minimum severity that gets printed (default: `warn`). See `docs/CONFIGURATION.md` for user-facing level descriptions.

### Level guidelines

| Level            | When to use                                         | Examples                                                                                         |
| ---------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `logger.error()` | Unrecoverable failures that need investigation.     | Storage errors, fatal agent failures, image generation crashes, command exceptions.              |
| `logger.warn()`  | Something went wrong but the request can continue.  | Non-critical agent failures, empty model responses, missing connections, non-fatal catch blocks. |
| `logger.info()`  | Operational milestones — "this happened".           | Seed results, game session lifecycle, commands executed, abort requests, device connections.     |
| `logger.debug()` | Verbose detail only useful when actively debugging. | Full prompts/responses, token usage, timing traces, state patches, pipeline internals.           |

### Code practices

- **Never use `console.log/warn/error` in server code.** Always import and use the shared logger:

  ```ts
  import { logger } from "../lib/logger.js"; // adjust relative path
  ```

- **Pick the right level.** If you aren't sure, ask: "Would an operator running in production want to see this?" If yes → `info`. If only a developer debugging → `debug`.

- **Use Pino format specifiers** for multi-argument calls. Pino does not auto-format extra positional arguments the way `console.log` does:

  ```ts
  // ✗ Wrong — second argument silently ignored by Pino
  logger.info("Resolved agents:", agents.length);

  // ✓ Correct — use %d / %s / %j format specifiers
  logger.info("Resolved %d agents", agents.length);

  // ✓ Also correct — template literals produce a single string
  logger.info(`Resolved ${agents.length} agents`);
  ```

- **Log errors with the error object first** (Pino convention for structured output):

  ```ts
  // ✗ Avoid
  logger.error("Import failed:", err);

  // ✓ Prefer — Pino serialises the error with stack trace
  logger.error(err, "Import failed");
  ```

- **Client-side code (`packages/client/`) should keep using `console.*`** — the browser has no Pino. Production builds automatically strip `console.log` via the Vite esbuild `pure` option; only `console.warn` and `console.error` survive.

- **Route handlers** that already have access to `app.log` or `req.log` may use those instead of the shared logger — they are child loggers of the same Pino instance and inherit the same level.

### Request ids, failures and prompt text

[docs/development/logging.md](docs/development/logging.md) covers the details. `app.ts` builds Fastify on the shared logger (`loggerInstance: logger`), so `req.log` lines and shared-logger lines share one format. In short:

- **Every line in a request carries `requestId`.** This includes lines from the shared `logger` inside services. The id is returned to the client as the `x-request-id` header, so you never pass it around by hand.
- **One line per failure.** Either log an error or rethrow it, not both. Cancellations (user stops, closed clients) belong at `info`: use `logger[failureLevel(err)](err, "...")` from `lib/log-context.ts`.
- **Keep causes.** Wrap errors with `new Error("...", { cause: err })` so the cause chain reaches the log.
- **Rate-limit repeating failures** from pollers, health checks and per-turn hooks with `logRateLimited` from `lib/log-rate-limit.ts`.
- **Prompt, model and provider text stays at `debug`.** At `warn` and `error`, log its length and the reason, not the text.
- **Time new boot steps** in `buildApp` with `startup.phase("name", () => ...)` from `lib/startup-timeline.ts`.

## Before You Open a Pull Request

1. **Open an issue first.** Before writing code, open an issue or check [the tracker](https://github.com/Pasta-Devs/Marinara-Engine/issues) so we can agree on direction, scope, and whether someone else is already on it.

2. **Test it yourself.** A green `pnpm check` is the minimum. Also build the app and container, click through your change, and try the obvious edge cases (light/dark mode, mobile, empty states, error paths). If you touched UI, include before/after screenshots. Upload or attach temporary PR proof screenshots to GitHub or a gist; do not commit them under `docs/pr-evidence/`. Keep committed images for intentional docs/reference assets such as README screenshots. CodeRabbit won't catch "the button is invisible in light mode" — only you can.

3. **Don't trust AI-checked boxes.** If an AI agent ticked the test-plan checkboxes, treat them as your to-do list, not proof of testing. Verify each item in a real browser before submitting; untick anything you haven't personally confirmed.

4. **Smaller and working beats big and broken.** We'd rather review a tight PR that works on the first try than a large one that needs multiple rounds of fixes.

### Licence of your contribution

Marinara Engine is under the GNU AGPL version 3. When you open a pull request, you agree that your contribution is under that licence too, and you give one additional permission under its section 7: Marinara Engine, with your contribution in it, may be distributed through app stores such as Apple's App Store and Google Play under the terms those stores set for every app. Nothing else changes: the source stays public in this repository under the AGPL, and anyone may still build, change and share the apps from it.

### AI provider integrations

We do not accept dedicated provider integrations for services already supported by the **Custom (OAI-Compatible)** connection. Configure those services through the existing custom endpoint instead.

## AI Agent Workflow

AI coding agents should use `.github/agents/chai-workflow.md` as an additive workflow overlay. It adapts the Chai Agent Workflow Pack for Marinara's branch, issue, PR, validation, and risky-work expectations.

The overlay is not a substitute for this guide. When instructions conflict, follow this file, `AGENTS.md`, package-specific instructions, and maintainer requests first. The overlay is mainly a proof and coordination layer: reproduce before fixing when practical, verify the user-facing claim before saying done, keep PR/issue text exact, leave PR checkboxes unchecked for humans, and call out risky-work proof gaps honestly.

## Pull Request Expectations

- Target the `staging` branch. The GitHub UI defaults to `main`; change the base before submitting. See [Branches](#branches).
- Wait for every required check and the review to complete: CodeRabbit's, or [Dottore's](.github/dottore-review/README.md) while CodeRabbit is rate limited. Outside and first-time contributors must also obtain an approving review from `SpicyMarinara`.
- Optional manual CodeRabbit commands can fix common review findings on your PR: `@coderabbitai run localize` (moves new UI text into `en.json`), `@coderabbitai run theme colours` (swaps hard-coded colours for theme tokens) or `@coderabbitai resolve merge conflict`. Check what it pushes before you ask for review.
- Link the issue or feature request your PR addresses. If there isn't one yet, open one first (see [Before You Open a Pull Request](#before-you-open-a-pull-request)).
- Keep PRs focused. Separate unrelated refactors from user-facing fixes or documentation work.
- Explain the why clearly in the PR description. Reviewers should understand the user problem, regression, or tradeoff being addressed, not just the implementation summary.
- Update documentation in the same PR when behavior changes affect installation, updates, release flow, launchers, or platform-specific behavior.
- Include screenshots or short recordings for UI changes.
- Call out manual validation clearly, especially for launcher, installer, or Android wrapper changes.
- Don't add or edit `CHANGELOG.md` entries. When every PR added one under `[Unreleased]`, each merge made the other open PRs conflict on that file, and resolving the conflict reran all their checks. Release notes are now compiled from the merged PRs before each main release (see [Standard release flow](#standard-release-flow)).
- Describe every user-visible fix, behavior change or feature under "What changed" in the PR description, written last from the final diff, not from the issue or plan; the release notes are written from it. If the change makes something stop working that worked before, say so in plain user words at the top of "What changed".
- Avoid version drift. If your PR intentionally bumps a release, update every version-bearing file in one pass.

## Labels

Workflows add most labels. Only people with triage access can set labels by hand, so for everyone else the title is how an issue or pull request gets its type label.

- **Issues:** start the title with the prefix the issue forms use. `.github/workflows/issue-triage.yml` sets the type label when the issue is opened or its title changes, whether it was filed through the form, `gh issue create` or the API. GitHub runs it from `main`, so a change to it takes effect at the next promotion. With triage access, also pass the label when you file with `gh issue create`, as in `--label bug`, using the label each prefix gets:
  - `[Issue]:` or `[Bug]:` gets `bug`.
  - `[Feature]:` gets `enhancement`.
  - `[docs-i18n]` gets `docs`.
  - `[Tracking]:` gets `tracking`. Use it for an umbrella issue that a series of pull requests works through, each linking back with "Part of #N".

  The type label follows the prefix: of `bug`, `enhancement`, `docs` and `tracking`, the issue keeps only the one its prefix names, so change the prefix to change the type. A title without one of these prefixes keeps its labels. `fix:` and `feat:` are pull request prefixes, and an issue titled that way gets no label, so a bug report starts with `[Issue]:` even when it already proposes the fix.

- **Pull requests:** start the title with a conventional prefix, with or without a scope: `fix`, `feat`, `docs`, `test`, `chore`, `perf`, `refactor` or `ci`, as in `fix(client):`. `.github/workflows/pull-request-triage.yml` sets the type label from it when the pull request is opened, edited or pushed to:
  - `fix:` gets `bugfix`.
  - `feat:` gets `feature`.
  - The other prefixes already name their type, so they get neither.

  The type label follows the prefix, like an issue's. A title without a known prefix falls back to the branch name (`fix/` or `bugfix/` gets `bugfix`, `feat/` or `feature/` gets `feature`), and keeps its labels when the branch doesn't name a type either.

- **Areas:** labels such as `client`, `server`, `android`, `ci` and `docs` follow a pull request's changed files, as listed in `.github/labeler.yml`. `docs` covers `docs/`, the Markdown files at the top of the repository and `android/README.md`. Other Markdown, such as Professor Mari's skill files and `.github/plans/`, doesn't count. Dependabot pull requests get `dependencies`.
- **Linked issues:** `.github/workflows/issue-status-from-prs.yml` adds `in-pr` to an issue named on a pull request's `Closes #N` line while the pull request is open, and `fixed-in-staging` once it merges into `staging`. It also gives the issue the pull request's area labels, except `docs`, by the time the pull request merges. It only adds them, so area labels set on the issue by hand stay.
- Maintainers add the rest by hand, such as `regression`, `qol`, the scope labels (`normal-scope`, `scope-risk`, `feature-creep`) and `needs-codeowner-decision`.

## Documentation Rules

- `README.md` is the user-facing overview and quickstart, not the full release log.
- `CHANGELOG.md` is the durable release-notes source and should be reusable for GitHub Releases. Only release PRs edit it.
- `android/README.md` is scoped to the Android wrapper around the Termux-served app.
- `CONTRIBUTING.md` is the canonical contributor and maintainer workflow document.
- `docs/CONFIGURATION.md` is the environment variable and `.env` reference.
- `docs/TROUBLESHOOTING.md` collects common user-facing issues and fixes.
- `docs/FAQ.md` is the user-facing FAQ for common questions like LAN access.
- If a change makes any existing doc misleading, fix that doc in the same PR.
- When you write or edit the user guides in `docs/`, follow the [docs-writing skill](.agents/skills/docs-writing/SKILL.md) for structure, wording, Markdown style, accuracy checks, the shared word list, and the website constraints (screenshot headings, renames, categories).

### Translated documentation

- Translations of `docs/` live on the [`docs-i18n`](https://github.com/Pasta-Devs/Marinara-Engine/tree/docs-i18n) branch as one folder per language (`es/`, …), mirroring the English folder and file names 1:1, each with a generated `manifest.json`. The app downloads the selected language pack into its data folder on demand (Settings → General → Documentation Language); guides without a translation fall back to English with an `EN` badge, so features are never blocked on translations.
- When a PR adds, renames, deletes, or meaningfully edits a file under `docs/`, update every language folder on `docs-i18n` to match — or, if you cannot translate, open a follow-up issue titled `[docs-i18n] <affected paths>` so translators can catch up. Renames and deletions MUST be mirrored on `docs-i18n`: a translation left at an old path is silently ignored by the app.
- This applies to AI-assisted PRs too, with no follow-up issue as the default. If an AI assistant writes or updates a feature, the English docs change lands in the same PR, and the assistant opens a translation PR against `docs-i18n` right away that covers every language currently on `docs-i18n`. It opens a `[docs-i18n]` follow-up issue only when it cannot translate, and says why.
- Translate prose, headings, table text, and link text only. Code blocks, inline code, file paths, URLs, and link targets (including `#fragments`) stay byte-identical to English, and every file keeps its leading `# ` heading. Per-language conventions, in both cases with in-app UI labels kept in English bold plus a one-time native-language gloss:
  - Spanish: neutral international Spanish ("tú", no regionalisms).
  - German: natural standard High German (lowercase "du", en dashes `–`, Duden-style compound hyphenation for English loanwords such as "Lorebook-Eintrag"; mode names Conversation/Roleplay/Game Mode stay English).
  - French: natural standard French (tutoiement; no anglicisms or colloquialisms like "l'appli"/"checker"; plain ASCII spaces before `:` `;` `!` `?` and straight quotes/apostrophes — never `«»` or non-breaking spaces, which break the substring search and copy-paste; en dashes `–` for parentheticals, accents kept on capitals such as `É`; mode names Conversation/Roleplay/Game Mode stay English).
  - Brazilian Portuguese (`pt-br`): natural Brazilian Portuguese, never European forms ("você" with its imperative — "Clique", "Abra"; arquivo/salvar/tela/usuário — never ficheiro/guardar/ecrã/utilizador; current Acordo Ortográfico spelling; straight quotes and en dashes; mode names Conversation/Roleplay/Game Mode stay English).
  - Polish: natural Polish ("ty" with 2nd-person imperatives — "Kliknij", "Otwórz"; avoid reader-gendering past-tense forms; product names stay UNDECLINED with a carrier noun where the case demands — "w aplikacji Marinara Engine", never "w Marinarze" — while assimilated loanwords decline normally; straight ASCII quotes only, never „…", and no non-breaking spaces; mode names Conversation/Roleplay/Game Mode stay English).
  - Russian: natural Russian (lowercase "вы" with its imperative — "Нажмите", "Откройте" — matching mainstream Russian software convention and keeping phrasing gender-neutral via plural agreement, never capitalized "Вы" mid-sentence, never "ты"; product names stay in LATIN SCRIPT and undeclined with a carrier noun where the case demands — "в приложении Marinara Engine", never "в Маринаре" — while Cyrillic-assimilated loanwords such as "промпт", "токен", "пресет", and "лорбук" decline normally; en dashes `–` wherever Russian wants тире, never em dashes; straight ASCII quotes only, never «ёлочки», and no non-breaking spaces; "е" instead of "ё" except in "всё/всём/всё-таки"; mode names Conversation/Roleplay/Game Mode stay English).
  - Japanese: natural Japanese (polite です・ます prose with noun-phrase 体言止め headings and no "あなた" floods — Japanese drops subjects; product names stay in LATIN SCRIPT, never katakanized — "Marinara Engineでは", never "マリナーラ"; katakana loanwords use the modern trailing-ー spelling — "サーバー"/"ユーザー"/"フォルダー", never "サーバ"/"ユーザ"/"フォルダ" — with community-standard terms such as "ロアブック"; ALL Latin letters and digits stay half-width ASCII (full-width "７８６０" never matches a search for `7860`); no ideographic space U+3000, no non-breaking spaces, no space between Japanese and Latin/bold/code spans, text NFC-normalized; 「」 for Japanese quoting while quoted English UI strings stay byte-exact to the app; mode names Conversation/Roleplay/Game Mode stay English).
  - Korean: natural Korean (the 합니다체 register standard in Korean software with ~하세요 imperatives and noun-phrase headings; never "당신"; product names stay in LATIN SCRIPT — never transcribed — with phonetically correct particle attachment, "Marinara Engine은", "HUD와"; ONE transcription and ONE spacing per term — "메시지" never "메세지", "콘텐츠" never "컨텐츠", "캐릭터 카드" always spaced that way — because either split fragments the substring search; UI-label glosses match the app's shipped Korean UI strings in `ko.json` where they exist; ALL Latin letters and digits half-width ASCII; no ideographic space U+3000, no non-breaking spaces, straight ASCII quotes only (never 낫표 「」), text NFC-normalized — macOS-decomposed Hangul jamo would silently break search; mode names Conversation/Roleplay/Game Mode stay English).
  - Simplified Chinese (`zh-hans`): natural Simplified Chinese ("你" address, never "您"; SIMPLIFIED CHARACTERS ONLY — a stray traditional form like "個" or "說" silently breaks search for readers typing simplified; the Chinese SillyTavern community's established terms — "世界书" for lorebook, "角色卡", "提示词" for prompt, "立绘" for sprites, "智能体" for agent; product names stay in LATIN SCRIPT; full-width CJK punctuation ，。（） in prose but ALL Latin letters and digits half-width ASCII — full-width "７８６０" never matches a search for `7860`; glosses in half-width parens tight after a bold/Latin label and full-width （） inside pure Chinese prose; curly “” for Chinese-prose quoting while quoted English UI strings stay byte-exact; no ideographic space U+3000, no NBSP, text NFC-normalized; mode names Conversation/Roleplay/Game Mode stay English).
  - Hindi: natural modern technical Hindi (the Google/Microsoft Hindi register — Devanagari loanwords like "फ़ाइल"/"सर्वर"/"प्रॉम्प्ट", never शुद्ध purisms like "संगणक"; "आप" address with "करें"-style imperatives, never "तू"/"तुम"; ONE transliteration per term with a fixed nukta policy — nukta kept on ज़/फ़ only, so "फ़ाइल" but "खास", because "फ़ाइल" and "फाइल" are different byte strings that split the substring search; international digits 0-9 only — Devanagari "०७८६०" never matches a search for `7860`; the danda "।" ends Hindi sentences (verbatim English strings keep their own punctuation); product names stay in LATIN SCRIPT with postpositions as separate words — "Marinara Engine में"; straight ASCII quotes; text NFC-normalized with no ZWJ/ZWNJ; mode names Conversation/Roleplay/Game Mode stay English).
- After editing a pack, run `node scripts/docs-i18n/build-manifest.mjs <pack-dir>` to refresh hashes, then `node scripts/docs-i18n/validate-pack.mjs <pack-dir>` from the Engine repo root, before committing to `docs-i18n`.

## Localization

English UI text stays in `packages/client/src/localization/locales/en.json`. Community UI translations live in
`ui/<BCP-47>.json` on `docs-i18n` and download into `DATA_DIR/ui-packs` only when selected in Settings. They are not
part of Engine releases or checkouts. Existing downloads work offline; missing packs and keys fall back to English.
See
[`docs/development/localization.md`](docs/development/localization.md) for the translation boundary, file format,
semantic-key conventions, downloadable Agent handoff, and validation command.

Keep prompts, authored content, identifiers, protocol values, and persisted machine values out of UI localization.
Run `pnpm localization:check` whenever an English localization key changes; it validates English and audits client
UI copy without requiring community translation changes. On `docs-i18n`, run
`node scripts/ui-i18n/validate-packs.mjs <engine-checkout>/packages/client/src/localization/locales/en.json --write-manifest`
after editing `ui/` packs, then repeat without `--write-manifest` to validate hashes and report coverage/stale keys.
Submit community translations against `docs-i18n`, not `staging`. When keys are renamed or deleted, mirror the change
there or open a `[ui-i18n] <affected area or keys>` follow-up so translators can catch up in batches. Missing keys
fall back to English; stale keys are ignored at runtime and reported by the pack validator.

## Versioning and Releases

Current policy:

- Canonical version source: root `package.json`
- Release tag format: `vX.Y.Z`
- Changelog authority: `CHANGELOG.md`
- Every other version-bearing file is derived and must be synchronized before tagging or publishing

Current version touchpoints:

| File                                           | Role                                                                         |
| ---------------------------------------------- | ---------------------------------------------------------------------------- |
| `package.json`                                 | Canonical application version                                                |
| `packages/client/package.json`                 | Derived workspace version                                                    |
| `packages/server/package.json`                 | Derived workspace version                                                    |
| `packages/shared/package.json`                 | Derived workspace version                                                    |
| `packages/shared/src/constants/defaults.ts`    | Shared `APP_VERSION` used by the app and update checks                       |
| `win/installer/installer.nsi`                  | Windows installer output version and version resource                        |
| `android/app/build.gradle`                     | Termux APK's `versionName` and `versionCode`                                 |
| `mobile/android/app/build.gradle`              | Android app's build number (Gradle reads `versionName` from `package.json`)  |
| `mobile/ios/App/App.xcodeproj/project.pbxproj` | iPhone app's `MARKETING_VERSION` and `CURRENT_PROJECT_VERSION`               |

Android and iPhone policy:

- The Termux APK's `versionName` must match the app version. The Android app's `versionName` and the iPhone app's `MARKETING_VERSION` carry it up to its first `-` or `+` (2.6.0-beta.1 becomes 2.6.0), because Apple accepts only one to three whole numbers separated by periods; `pnpm version:sync` and `pnpm version:check` fail when what is left is anything else.
- The Termux APK, the Android app and the iPhone app share one build number: `versionCode` in the Termux APK, `CURRENT_PROJECT_VERSION` in the iPhone app, and the first part of `versionCode` in the Android app, which is the build number times 100,000 plus the release workflow's run number (see [The number of a build](mobile/README.md#the-number-of-a-build)). It must increase monotonically for every shipped APK or iPhone build. `--android-version-code` sets it; without the flag, `pnpm version:sync` keeps the Termux APK's `versionCode`. Two builds of one version, such as 2.6.0-beta.1 and 2.6.0-beta.2, are told apart in the stores only by this number, which each store requires to rise.
- Stable and tagged release APKs require the repository maintainers' configured `ANDROID_SIGNING_*` keystore credentials. These are CI build inputs, never information requested from APK downloaders.

Release-related behavior already in the repo:

- Docker publishing is triggered by `v*` tags.
- Tagged releases are published from `CHANGELOG.md` by the GitHub release workflow, with a named versioned source ZIP and a temporary Android APK notice prepended so release-page downloaders know which Android file is the app that runs the Engine by itself and which one requires Termux. Android releases attach both the versioned APK and the stable `marinara-engine-android.apk` alias used by the one-click latest-download link. They also attach the Android app's APK, signed with the same key, as `marinara-engine-<version>-android-app.apk` and `marinara-engine-android-app.apk` (see [The release APK](mobile/README.md#the-release-apk)).
- A `v*` tag also starts **Desktop Installers**, which attaches the desktop app's installers and the update files its installed copies read. Linux's AppImage and deb always go up. The macOS dmg and zip for both processors go up while the repository variable `MACOS_RELEASE_SIGNING` is `true`, and the Windows installer while `SIGNPATH_RELEASE_SIGNING` is `true`. Either one is left off the release while its variable is not `true`, because an unsigned Windows or macOS installer of the desktop app never goes on a release. With the Linux and Windows installers goes `Marinara-Engine-<version>-spelling-dictionaries-source.zip`, the source of the spelling dictionaries they carry. See [Updates](desktop/README.md#updates).
- A tag with a pre-release part, such as `v2.6.0-beta.1`, is published as a GitHub pre-release, which GitHub never shows as the newest release. Its container images get only their own version's tags (`2.6.0-beta.1` and `2.6.0-beta.1-lite`), so `latest`, `lite`, `X.Y` and `X` stay on the last ordinary release. Git installs follow the `main` branch, not releases, so they get whatever is merged there.
- The server update check reads the newest GitHub `v*` tag and uses matching release metadata when it exists.
- Git-based installs can apply updates automatically; Docker installs are prompted with the pull command instead.
- Pull request CI runs `pnpm check`, `pnpm version:check`, and the tracked-installer guard.
- Built installer binaries belong on GitHub Releases and should not be committed back into the repository.

Standard release flow:

For the next main release after v2.4.6, also complete the coordinated
[Quartermaster and Relationship Tracker catalog promotion](https://github.com/Pasta-Devs/Marinara-Agents/issues/1091).
In Marinara-Agents, remove these two IDs from `STAGING_ONLY_PACKAGE_IDS`, rebuild their packages,
and update the published catalog counts and documentation before promoting Agents `staging` to `main`
alongside this Engine release. Copying the preview catalog to `main` alone keeps both packages hidden
from stable Engine users. Leave other staging-only packages at their existing release tier.

1. Bump the canonical version in root `package.json`.
2. Run `pnpm version:sync -- --android-version-code <next-code>` to sync all derived version fields and give the Termux APK and both phone apps the next build number.
3. Run `pnpm credits:check`; if it reports stale contributor credits, run `pnpm credits:sync` and include the Credits modal update in the release PR.
4. Compile `CHANGELOG.md` from the PRs merged to `staging` since the last release. List them with `git fetch origin --tags && git log --first-parent --format='%h %s%n%b' "$(git describe --tags --abbrev=0 --match 'v*' origin/main)"..origin/staging`: merged PRs appear as `Merge pull request #N …` with the PR title on the next line, squashed ones as `… (#N)`. Read each with `gh pr view N`, then write one concise, user-focused entry per user-visible change under the new version heading, from the PR's "What changed". Group related PRs, skip purely internal ones, and put anything that stops working first. Move any entries still under `[Unreleased]` into the same heading. When publishing a stable release, update README's current-stable-release link to the matching tag.
5. Open the promotion PR from `staging` to `main` and wait for its full browser matrix and required checks to pass before merging. If the candidate changes, validate the updated candidate. For a release without a promotion PR, manually run the full matrix against its exact candidate commit before tagging.
6. Create and push the tag `vX.Y.Z` from the `main` commit that contains that exact version bump.
7. Let the release workflows publish or update the GitHub Release, named source ZIP, Windows installer, Android WebView shell APK, the Android app's APK (`marinara-engine-<version>-android-app.apk`), the desktop app's installers with their update files (`latest-linux.yml`, plus `latest-arm64-mac.yml` and `latest-x64-mac.yml` with `MACOS_RELEASE_SIGNING`, plus `latest.yml` with `SIGNPATH_RELEASE_SIGNING`), the source of its spelling dictionaries (`Marinara-Engine-<version>-spelling-dictionaries-source.zip`), and GHCR container images (`X.Y.Z`, `X.Y`, `X`, `latest`, plus `X.Y.Z-lite` / `lite`) from the matching changelog entry.

Release helpers now in the repo:

- `pnpm version:sync -- --android-version-code <next-code>` updates the derived version files from the root `package.json` version and writes `<next-code>` as the build number of the Termux APK and both phone apps. README's current-stable-release link changes only when that release is published.
- `pnpm version:check` fails when those derived files drift out of sync.
- `pnpm credits:check` compares the in-app Credits modal with the GitHub contributors list, and `pnpm credits:sync` refreshes it.
- `pnpm guard:installer-artifacts` fails when tracked installer binaries appear under `win/installer/*.exe`.
- `pnpm release:notes -- <version>` renders the matching `CHANGELOG.md` entry for release publication and prepends the temporary Android APK notice, which says by file name what each Android APK is.

### Signing the Windows installers

The Windows installers are signed through [SignPath](https://about.signpath.io/), which signs open source projects for free with a certificate issued to SignPath Foundation. Windows shows SignPath Foundation as the publisher. The project's code signing policy is at <https://marinaraengine.net/code-signing-policy/>.

Two files are signed: the release installer `Marinara-Engine-Installer-<version>.exe` (from `win/installer/installer.nsi`) and the desktop app's installer `Marinara-Engine-<version>-windows-x64.exe` (from `desktop/package.mjs`). Nothing inside them is signed: not the desktop app's program, its DLLs and native modules, and neither uninstaller. SignPath Foundation's terms allow signing only files built from this repository's source. The artifact configuration also makes SignPath sign an installer only when its product name is Marinara Engine and its product version is the Engine's version.

`.github/workflows/sign-windows-installer.yml` does the signing for both. It sends the installer the run built to SignPath and waits for the signed file. On Windows, `scripts/check-signed-installer.ps1` then checks the SHA-256 signature and its timestamp, the signer, the version resource, and that apart from the signature the file is the one that was built. Only then does the run use the file. A run that asked for a signed installer and gets none fails, and never attaches the unsigned one in its place. Such a run first checks that the `code-signing` environment has the secret `SIGNPATH_API_TOKEN` and the repository has the variables `SIGNPATH_ORGANIZATION_ID` and `SIGNPATH_PROJECT_SLUG`, and stops before it builds anything if one is missing. Pull requests and forks never sign.

- **Releases.** When the repository variable `SIGNPATH_RELEASE_SIGNING` is `true`, the tag push signs the release installer with the `release-signing` policy before it attaches it to the release, and a manual run with **signing** set to `none` fails rather than replace a signed installer. While it is not, the tag push attaches the unsigned installer. The variable also makes the tag push build, sign and attach the desktop app's installer. Without it the release has no desktop app for Windows, because that installer is never attached unsigned. Each of the two installers sends its own signing request, so a release has two to approve.
- **Approval.** SignPath signs a release only after a team member approves the request in SignPath, and the run waits 2 hours for that. If the time runs out, the run fails and links the request. Use **Re-run failed jobs** on the run: it sends a new request, which needs its own approval. The re-run fails at SignPath when the project's pipeline policy sets `disallow_reruns`, and from the fourth re-run of one run on. In that case run **Build Windows Installer** again from the Actions tab, with **Use workflow from** set to the release tag and **signing** set to `release`. For the desktop app's installer run **Desktop Installers** the same way, and also set **tag** to the release tag, or the run attaches nothing. Do the same when more than a day has passed, because the unsigned installer a re-run needs is kept for one day.
- **A test-signed build.** On a branch the `code-signing` environment allows, run **Build Windows Installer** or **Desktop Installers** from the Actions tab with **signing** set to `test`. SignPath signs with its test certificate, which Windows does not trust, without an approval. The run waits 10 minutes and uploads the installer to the run only, as `…-signed-test`, never to a release.
- **The desktop app's update file.** An installed desktop app takes an update only when the installer has the size and hash in `latest.yml`, and signing changes both. **Desktop Installers** therefore writes that file again for the signed installer with `node desktop/update-file.mjs <folder>` and uploads it as `…-signed-<test or release>-update-files`. Only a build that will be signed with the `release-signing` policy makes the installed app refuse updates from another publisher (`--release-signed` in `desktop/package.mjs`). See [Updates](desktop/README.md#updates).
- **Artifact configurations.** SignPath's instructions for each installer are `win/installer/signpath-artifact-configuration.xml` (slug `windows-installer`) and `desktop/signpath-artifact-configuration.xml` (slug `desktop-windows-installer`). The copies in SignPath's web app are the ones in force, so paste a file there whenever you change it. Platform Artifact Checks checks both against SignPath's schema.

### Signing the macOS app

**Desktop Installers** can sign the desktop app for Macs with a Developer ID Application certificate and have Apple notarize it. macOS then opens the downloaded app after one confirmation. Every program and library in the app is signed with the hardened runtime and Apple's timestamp, and so is the dmg. Apple's ticket is stapled to the app and to the dmg, so both also open on a Mac that is offline. The zip holds the same app, and Apple has no way to sign a zip or staple a ticket to it.

The certificate belongs to an individual Apple Developer Program account, so its name is the account holder's legal name. The workflow keeps that name out of its logs. It is part of every signature, though: anyone who has the signed app can read it with `codesign -dvv`.

- **A signed build.** Run **Desktop Installers** from the Actions tab on `staging`, `main` or a release tag, with **macos-signing** set to `developer-id`. The choice is separate from **signing**, which is for the Windows installer; a run can use either or both. The run signs the app, sends it to Apple, makes the dmg and the zip from the app Apple accepted, and sends the dmg too. It waits up to 45 minutes for each answer. Then it checks the signatures, the tickets and Gatekeeper's verdict, uploads the installers to the run as `marinara-engine-desktop-macos-<arch>-signed` and runs the smoke tests on the signed app. When Apple refuses, the log shows Apple's reasons and the run fails. A run that asked for a signed app never uploads an unsigned one.
- **The secrets.** They are in the `app-store` environment, which gives them to runs from `staging`, `main` and `v*` tags only. `MACOS_CERTIFICATE_P12` is the certificate with its private key, exported as a `.p12` file and encoded in base64, and `MACOS_CERTIFICATE_PASSWORD` is that file's password. Notarization uses the three `APP_STORE_CONNECT_*` secrets the iPhone app's upload uses. The repository variable `APPLE_TEAM_ID` names the team the certificate must belong to. A run that asks for signing stops before it builds anything when one of these is missing, and says which. Pull requests and forks never sign. The Engine is built in a job without secrets. The job that signs gets the finished files from it and runs only this repository's scripts, Apple's tools and electron-builder. A third job, also without secrets, runs the smoke tests.
- **A trial.** With **macos-signing** set to `trial`, a run from any branch signs with a certificate it makes itself. It needs no secret and sends nothing to Apple. Its app does not start on a user's Mac, and the run keeps the installers for a day, only for its smoke tests. It takes the same steps as a signed build, without notarization and Gatekeeper, and its smoke tests show whether the app runs with the hardened runtime and its entitlements. Run it after a change to `desktop/package.mjs`, `desktop/macos-signing.mjs`, the entitlements, Electron or a native module. `desktop/README.md` says what it cannot show.
- **Releases.** When the repository variable `MACOS_RELEASE_SIGNING` is `true`, the push of a `v*` tag builds, signs and notarizes the macOS app as `developer-id` does, and attaches the dmg and the zip for each processor to the release once the smoke tests have passed on them. While it is not, a tag push builds no macOS app. When the push could not attach them, use **Re-run failed jobs**, or run **Desktop Installers** from the release tag with **macos-signing** set to `developer-id` and **tag** set to the same tag. A manual run without **tag** attaches nothing.
- **Renewing the certificate.** The run's log gives the day the certificate expires, and warns from 60 days before. Apps signed until then keep opening, because their signatures have a timestamp. To replace it, the account holder makes a certificate signing request in Keychain Access (**Certificate Assistant > Request a Certificate from a Certificate Authority**, **Saved to disk**), creates a **Developer ID** certificate for applications from it under **Certificates, Identifiers & Profiles** on Apple's developer site, and opens the downloaded file to add it to the keychain. In Keychain Access, under **My Certificates**, **File > Export Items** saves it as a `.p12` file with a password. Then replace the two secrets; `gh` asks for the password without showing it:

  ```bash
  base64 -i certificate.p12 | gh secret set MACOS_CERTIFICATE_P12 --env app-store --repo Pasta-Devs/Marinara-Engine
  gh secret set MACOS_CERTIFICATE_PASSWORD --env app-store --repo Pasta-Devs/Marinara-Engine
  ```

  Do not revoke the old certificate unless its key has leaked: macOS stops opening every app signed with a revoked one.

## Marinara Notices

Running installations fetch `notices.json` from the `notices` branch at startup and every hour, and show the owner
(never an anonymous remote visitor) at most one matching notice as a banner. Owners can turn this off with
`MARINARA_NOTICES_ENABLED=false` (see `docs/CONFIGURATION.md`).

**When to post one:** only when the owner must act and something bad happens if they do not: a security risk, data
loss, or an update that needs a manual step (for example "Docker users must do X"). Expect a handful per year. Never
post new features, releases, surveys, events, community news, or tips; the update card and What's New cover releases.
If owners learn to close the banner without reading, the one notice that matters is lost.

**How to post one:** open a PR against the `notices` branch that edits `notices.json`. It needs a second maintainer's
approval, and the PR description must say why owners must act now. The file is a JSON array:

```json
[
  {
    "id": "2026-10-proxy-auth",
    "level": "critical",
    "versions": "<=2.5.1",
    "title": "Security update available",
    "text": "If you use a reverse proxy or tunnel, anyone who can reach Marinara can use it.",
    "action": "Update Marinara now, or set a password.",
    "expires": "2026-12-31",
    "link": "https://github.com/Pasta-Devs/Marinara-Engine/releases"
  }
]
```

| Field      | Rule                                                                                                                                                         |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `id`       | Required. Letters, digits and `-`, at most 64. Dismissals are stored per `id`.                                                                               |
| `level`    | Required. `warning` (dismissed for good) or `critical` (comes back each browser session). No `info`.                                                         |
| `versions` | Required. Matching app versions: `<`, `<=`, `>`, `>=`, `=` or a bare version; space = and, `\|\|` = or. Any other syntax drops the notice without a warning. |
| `title`    | Required. Plain text, at most 120 characters.                                                                                                                |
| `text`     | Required. One sentence, plain text, at most 500 characters.                                                                                                  |
| `action`   | Required. What the owner must do, one sentence, at most 200 characters.                                                                                      |
| `expires`  | Required. `YYYY-MM-DD` (UTC). The notice shows through that day, then the app ignores it.                                                                    |
| `link`     | Optional. Must start with `https://github.com/Pasta-Devs/`; any other link is dropped.                                                                       |

The app drops a notice that breaks any rule, and ignores the whole file if it is not a JSON array or has more than
20 entries. If the file is not valid JSON, the app keeps the last good notices; a valid file with the wrong shape
shows nothing. Text is shown as written: HTML and Markdown are not rendered. The banner has no "Update now" button; put
the update step in `action` and the release in `link`.

**Retiring a notice:** delete it from the file, or let it expire. To show a changed notice again to owners who
dismissed it, give it a new `id`. Remove expired entries now and then so the file stays short.

## Immediate Way Forward

- Add launcher and installer smoke tests so startup parity is exercised automatically, not just by manual verification.
- Consider a release wrapper script that bumps the root version, prompts for `versionCode`, runs `pnpm version:sync`, and opens the changelog entry for editing.
