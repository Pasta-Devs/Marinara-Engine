# Server logging

This page explains how to read a Marinara Engine server log and how to write lines that stay useful. It adds to the [Logging section of CONTRIBUTING.md](../../CONTRIBUTING.md#logging) and does not replace it. The shared Pino logger, error-object-first calls, format specifiers and the four-level table still apply.

## What every line carries

All server lines come from one Pino instance, `logger` in `packages/server/src/lib/logger.ts`. Fastify is built on that same instance through `loggerInstance`, so `req.log`, `reply.log` and `app.log` are children of it. They use the same serializers and follow `LOG_LEVEL` hot reloads from the env watcher.

| Field       | On                             | Meaning                                                                                                                           |
| ----------- | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| `pid`       | every line                     | Process id (Pino default).                                                                                                        |
| `hostname`  | every line                     | Host name (Pino default).                                                                                                         |
| `bootId`    | every line                     | 8 hex characters, new on each process start. It separates two runs that share one log file.                                       |
| `requestId` | every line caused by a request | Same value as the `x-request-id` response header. It is on `req.log` lines and on lines from the shared `logger` inside services. |
| `route`     | lines after body parsing       | The matched route pattern, for example `/api/chats/:id`. It never holds the raw URL.                                              |

### Request ids

`lib/request-logging.ts` gives each request an id:

- A client may send `x-request-id`. The server keeps it when it is 8 to 80 characters of `A-Z a-z 0-9 . _ : -`. Anything else is replaced.
- Otherwise the server creates a UUID. Fastify's default `req-1` counter restarted on every boot, so those ids repeated.
- The id goes back to the client in the `x-request-id` header, which CORS exposes. A bug report can quote it, and `grep <id>` then finds every line of that request.

The id is stored in an `AsyncLocalStorage` context (`lib/log-context.ts`). A Pino mixin copies it onto each line. You do not pass it around, and `logger.warn(err, "...")` deep in a service picks it up by itself. The context is set again after the body is parsed, because body parsing runs in the HTTP parser's own async context.

The context follows everything started inside the request, including timers, listeners and child processes. Code that starts work which outlives the request, such as a timer, poller or child process, wraps that start in `runWithRootLogContext({}, fn)`, so its later lines do not carry the id of the request that started it. The local sidecar does this for the llama-server and MLX processes it spawns, and the decision sidecar and the utility sidecar start their processes the same way, so a start shared by later requests does not carry the first requester's id. Other long-lived work started from a route (a timer or poller set up inside a handler) still keeps that route's `requestId` on its later lines until it is wrapped the same way.

### Request lines

`RequestLogController` is Fastify's default `LogController` with these changes:

- The id label is `requestId`. Fastify's default label is `reqId`, so a saved search or log filter on `reqId` needs the new name.
- The `incoming request` and `Route ... not found` lines drop query strings, because a query can hold a token or search text. The incoming line keeps Fastify's other `req` fields (`method`, `version`, `host`, `remoteAddress`, `remotePort`) and adds `route`.
- When a client closes a request early, one `Client aborted request` line is logged at info. Fastify logged nothing here.

`LOG_DISABLE_REQUEST_LOGGING` works as before and also turns off the abort line.

A terminal gets pino-pretty lines: `pnpm dev`, and a production server whose stdout is a terminal (the launchers). Production output that goes elsewhere is JSON, one object per line. `LOG_FORMAT=pretty|json` overrides the choice, and the Termux launcher sets `pretty` because its output reaches the terminal through `tee`. pino-pretty hides `hostname` (its default) and `bootId`; JSON output keeps both.

## Startup timeline

`lib/startup-timeline.ts` times each boot step:

```ts
const db = await startup.phase("storage.open", () => getDB());
```

- Each line has `event: "startup.phase"`, `stage`, `elapsedMs` (wall time) and `selfMs` (the step's own time, without the phases nested inside it). The level follows `selfMs`: debug under 1 s, info over 1 s, warn over 15 s. At the default `LOG_LEVEL=warn` a normal boot, even a slow first run, prints no phase lines.
- Phases nest. `app.build` in `index.ts` wraps every phase inside `buildApp`. Because the level follows `selfMs`, one slow inner step is reported once, by that step, and `app.build` stays at debug unless its own work outside the inner phases is slow.
- A failed step is not logged inside the phase. The error goes up unchanged, and `main().catch` in `index.ts` writes one `startup.failed` line that names the step (`startup.stageOf(err)`).
- Once the server listens, `index.ts` writes one info line, `[startup] Ready in N ms`, with `event: "startup.ready"`, the phase count and the five steps with the largest `selfMs`.

Phases do not add `stage` to the log context. Services started during a phase keep timers, and those timers would otherwise carry that stage for the life of the process.

## Storage timing

The file-native store writes one line each time it loads a chat's files into memory and each time it saves a shard (`logStorageStep` in `db/file-table-store.ts`):

- `event: "storage.load"` carries the chat id as `key`, `elapsedMs`, `rows` (misfiled rows read from other chats' files included) and `bytes` (the size on disk of the chat's shard files the store knows of; a file whose size cannot be read counts as 0). A load reads and parses synchronously, so every other request waits for it. At 500 ms or more it logs at warn, which the default `LOG_LEVEL=warn` shows.
- `event: "storage.save"` carries `table/key`, `elapsedMs` and `chars` (the length of the serialized JSON). With `STORAGE_SKIP_UNCHANGED_WRITES` on, a shard whose content has not changed is not rewritten, and its line still appears. Saves yield between slices while `STORAGE_YIELDING_SERIALIZE` is on, which is the default, so a long save is mostly wall time. Serializing one very large row and joining the finished text still block other requests, about 100 ms on a 16,000-message chat. At 500 ms or more it logs at info.
- Below 500 ms both are debug lines. Above it, each key logs at most once a minute (`takeRateLimitedSlot`), counted only when the level shows the line.

A user who reports lag with long chats can send the `storage.load` warn lines as they are. For saves, ask for `LOG_LEVEL=info`.

## One line per failure

A failure should produce exactly one line, written by the code that decides what happens next.

- **Log or rethrow, not both.** If you rethrow, let the caller log. If more detail helps, put it at debug, like the tool name in `[agent-tools] ... failed`.
- **Where the one line lives:**
  - unknown 500s: `middleware/error-handler.ts`
  - agent failures: `executeAgent` (warn, as a non-critical agent failure)
  - a failed chat generation: the main catch in `services/generation/run-generation.ts`
  - the matching provider code throws and does not log. At most it adds a debug line that names the model and carries the raw error, like the Grok CLI and Claude (Subscription) providers. Claude (Subscription) throws a friendly message that already contains the SDK error text, so it does not also attach the SDK error as `cause`: the chat's SSE error and the agent error text append a cause's message, and the user would see the same text twice.
- **Cancellations are info.** A user stop, a closed tab or an aborted signal is an expected outcome. Use `failureLevel(err)` (or `failureLevel(err, "warn")`) from `lib/log-context.ts`. It returns `"info"` when `isCancellation(err)` is true. A `TimeoutError` is a real failure and is not treated as a cancellation.

  ```ts
  logger[failureLevel(err)](err, "[agent-batch] Batch call FAILED: %s", errMsg);
  ```

- **Keep the cause.** Wrap with `new Error("Could not save chat", { cause: err })`. The `err` and `error` serializers add the cause's message and stack to the line (`caused by: ...`). An Error logged as `{ error }` is serialized too; it is no longer printed as `{}`.

## Repeating failures

Pollers, health checks and per-turn hooks can fail the same way every few seconds. Use `logRateLimited` from `lib/log-rate-limit.ts`:

```ts
logRateLimited("warn", "autonomous-scheduler:poll", err, "[autonomous-scheduler] Poll failed");
```

The first occurrence of a key is written. Later ones inside the window (60 s by default) are counted, and the next line carries `suppressedRepeats`. Put the thing that fails in the key, such as a package id or chat id, so one bad item does not hide another.

## Prompt and model text

Prompts, model output, provider response bodies and poll bodies go at **debug**, never in warn or error lines. They can hold the user's story text, and provider bodies can echo credentials or the prompt. At warn, log the size (`rawLength`, `bodyLength`) and the reason. A JSON parse error message can quote the text it failed on, so for a parse failure log only the error type at warn. Put the error and the text itself on a separate debug line:

```ts
logger.warn(
  { errorType: err instanceof Error ? err.name : typeof err, rawLength: raw.length },
  "[game/scene-wrap] Failed to parse LLM response as JSON",
);
logger.debug({ err }, "[game/scene-wrap] Unparsed LLM response: %s", raw.slice(0, 200));
```

The UI debug toggle keeps working through `logDebugOverride`. That is the intended way to see prompts when `LOG_LEVEL` hides debug.

Print prompt text as it is, with `%s`. For a structured value (a message array, a provider request body, a parsed reply), pass `debugJson(value)` to `%s`, not `%j` or `JSON.stringify(value)`. It prints indented JSON whose line breaks inside strings are real line breaks, so a multi-line prompt stays readable, and it renders only when the line is printed. A redacting replacer goes in its second argument, as with `JSON.stringify`. An in-app debug view prints the same text with `readableJson` from `@marinara-engine/shared`. The `debug-log-line-breaks` regression covers this and the format choice.

Inline media never reaches the log whole. `debugJson` replaces each base64 payload with a marker such as `[image/png base64, ~1.2 MB: iVBORw0KGgoAAAA...ElFTkSuQmCC]`: its type, its size, and the first and last 16 characters. That covers `data:` URLs (whole strings or inside text) and the bare `data` fields of Anthropic and Google media parts, also when the base64 is wrapped across lines. The `msg` serializer does the same for `data:` URLs in plain `%s` and `%j` lines; a bare `data` field is shortened only through `debugJson`. Only the printed copy changes; the value passed in is never edited. `LOG_INLINE_MEDIA=full` in `.env` prints the payloads whole again. The `log-inline-media` regression covers this.

## The last lines at exit

`logger.ts` writes the log's last lines itself when the process exits, whatever ends it: a finished shutdown, the forced exit of `shutdown-deadline.ts`, an uncaught exception or a plain `process.exit()`. A caller logs and exits. It does not flush.

- The log gets `LOG_EXIT_FLUSH_MS` (500 ms) at most. An output that takes the lines costs a few milliseconds. A JSON log gives up as soon as a write fails. An output that is still open but takes nothing costs the 500 ms, and so does a readable log whose output is gone, because the worker that writes it does not report a broken pipe.
- The value has to fit after the forced exit in every stop window. The tightest is a closed Windows console: about 5 s, with the exit forced at 4 s.
- Pino's own flush at exit is switched off for this stream. It repeats a write that fails for good without end, and it drops the lines of a write that was waiting for a full pipe.
- The exit listener is registered when `logger.ts` loads, so listeners added later run after it. They can still log in the JSON format. In the readable format the worker has ended by then, and such a line reaches only the in-app console. Code that gets this process ended by another one, as `index.ts` does with the development watcher, does it from an exit listener, when the lines are out.
- On Windows a write to a full pipe that is still held open waits for its reader, and Node waits for that write before it ends the process. The logger cannot end that wait.

`server-signal-shutdown` covers this with real processes and pipes, and `storage-writer-lock` covers the development watcher.

## In-app console

Settings → Advanced → **Open Console** shows recent server lines in the app, for installs whose terminal is out of reach (a NAS, a VPS, Docker, Termux).

- `lib/log-buffer.ts` keeps the last 1,500 lines in memory, at most about 4M characters, with each message and each field block cut at 16k characters. Nothing is written to disk, and a restart empties it.
- `logger.ts` copies every serialized line into it through Pino's `hooks.streamWrite`, so the buffer holds what the terminal or log file got, at the same `LOG_LEVEL`. Lines that skip Pino, such as dotenv's `injected env` line or a child process's raw output, are not in it.
- `GET /api/admin/logs?afterId=` returns the lines after `afterId`, plus `latestId`, `truncated` (lines were dropped before this read) and the server's `logLevel`. It sits behind `requirePrivilegedAccess` and is `no-store`. It runs at route `logLevel: "silent"`, so the console's own polls never show up in it.
- The rules on this page matter here too: anything you log at warn or error is what a remote admin reads in the app, so keep prompts and provider bodies at debug.

## Checks

The regressions `logging-request-trail`, `logging-failure-lines` and `logging-startup-timeline` cover this page, and `server-console-logs` covers the in-app console:

```sh
node scripts/run-regressions.mjs --filter logging-
```
