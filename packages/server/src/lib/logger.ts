// Shared Logger — Pino singleton
// Every module in the server package should import `logger` from here
// instead of using `console.log/warn/error` directly. This ensures
// LOG_LEVEL actually controls what gets printed.
//
// Fastify is built on this same instance (app.ts passes it as
// `loggerInstance`), so req.log / reply.log / app.log are children of it and
// share its serializers and context fields. Pino children copy the level
// when they are created, so app.ts calls followLogLevel(app.log) to keep the
// env-watcher LOG_LEVEL hot reload in effect for request lines too.
//
// Every line carries `bootId` (one per process start) and, inside an HTTP
// request, the fields of the current log context (`requestId`, `route`; see
// log-context.ts). An Error logged under
// either `err` or `error` keeps its `cause` chain. See
// docs/development/logging.md.
import pino from "pino";
import { readableJson } from "@marinara-engine/shared";
import { getLogFormat, getLogLevel, getNodeEnv } from "../config/runtime-config.js";
import { hostName } from "../platform/host-machine.js";
import { awaitThreadPool, isStdoutTerminal, probeStdoutWrite, writeStdoutUntil } from "../platform/terminal.js";
import { logContextMixin } from "./log-context.js";
import { recordServerLogLine } from "./log-buffer.js";
import { inlineMediaLogReplacer, LOG_REDACT_PATHS, scrubSecretText, shortenInlineMediaText } from "./log-redaction.js";

/**
 * How long, in ms, the last log lines may hold a process that is exiting. An output that takes them needs a few
 * milliseconds and costs no more than that, one that has failed is given up as soon as it says so, and only one that
 * takes nothing (a log driver that stopped reading its pipe) costs the whole time.
 *
 * The tightest stop there is sets the value. Windows ends the process of a closed console about 5 s after the close, and
 * the exit is forced after 4 (WINDOWS_CONSOLE_CLOSE_DEADLINES in platform/shutdown-signals.ts). This is half of the
 * second left, so the session's exit stamp, which is written after it, and the end of the process keep the other half.
 */
export const LOG_EXIT_FLUSH_MS = 500;

/** What this file uses of Pino's stream: SonicBoom for JSON lines, thread-stream (a worker) for readable ones. */
type LogStream = {
  on: (event: "error", listener: (error: NodeJS.ErrnoException) => void) => unknown;
  fd?: number;
  write: (chunk: string) => unknown;
  end: () => unknown;
  flushSync: () => unknown;
  destroy: () => unknown;
  // SonicBoom's own state, which no method of it returns: whether a write is under way, its text, and the text after it.
  _writing?: boolean;
  _writingBuf?: string | Uint8Array;
  _bufs?: string[];
  retryEAGAIN?: () => boolean;
};

const stdoutWasTerminal = process.platform !== "win32" && isStdoutTerminal();
const terminalStreams = new WeakSet<LogStream>();
const noop = () => undefined;
function isBrokenTerminalError(error: unknown) {
  const code = (error as NodeJS.ErrnoException)?.code;
  return code === "EIO" || code === "EPIPE";
}
function isTerminalUnavailable() {
  try {
    probeStdoutWrite();
    return false;
  } catch (error) {
    return isBrokenTerminalError(error);
  }
}
function silenceTerminalStream(stream: LogStream) {
  // Match Pino's broken-pipe policy: the terminal is gone, so stop writing to it.
  stream.write = noop;
  stream.end = noop;
  stream.flushSync = noop;
  stream.destroy = noop;
}

// While the server runs, a terminal that closed must not end it. What is left at exit is finishLogAtExit's.
// prettyStdout is only for our pino-pretty transport with its default stdout destination.
export function protectTerminalLogger(log: object, prettyStdout = false): void {
  if (!stdoutWasTerminal) return;
  const stream = Reflect.get(log, pino.symbols.streamSym) as LogStream | undefined;
  // File and custom transports are not ours; their errors must remain visible.
  if (!stream || (stream.fd !== 1 && !prettyStdout) || terminalStreams.has(stream)) return;
  terminalStreams.add(stream);
  stream.on("error", (error: NodeJS.ErrnoException) => {
    // ThreadStream can lose the errno or report only "the worker has exited".
    // For our pretty transport, verify the actual stdout failure before silencing it.
    if (prettyStdout ? isTerminalUnavailable() : isBrokenTerminalError(error)) {
      silenceTerminalStream(stream);
      return;
    }
    throw error;
  });
}

/**
 * Gets the log's last lines out when the process exits, whatever ends it, and never holds the process longer than
 * LOG_EXIT_FLUSH_MS. It takes the place of Pino's own flush at exit, which tries a write that fails for good again
 * without end, waits 10 s for a worker whose output is gone, and drops the lines of a write that was waiting for a full
 * pipe. The event loop has stopped by then, so everything here blocks.
 *
 * A caller logs and exits; it does not flush. An exit listener added after this one can still log in the JSON format. In
 * the readable format the worker has ended by then, and such a line reaches only the in-app console.
 */
function finishLogAtExit(stream: LogStream, pretty: boolean): void {
  const finish = pretty ? takeOverWorker(stream) : takeOverSonicBoom(stream);
  let deadline = 0;
  // Counted from before Pino's own exit listener, which sleeps 100 ms when its worker has not started yet.
  process.prependOnceListener("exit", () => (deadline = performance.now() + LOG_EXIT_FLUSH_MS));
  process.once("exit", () => finish(deadline));
}

function takeOverSonicBoom(stream: LogStream): (deadline: number) => void {
  // Pino's own exit listener calls it.
  stream.flushSync = noop;
  // SonicBoom hands its text to Node's thread pool, and tries again every 100 ms when the pipe was full. This is the text
  // a full pipe refused last.
  let refused: LogStream["_writingBuf"];
  stream.retryEAGAIN = () => {
    refused = stream._writingBuf;
    return true;
  };
  return (deadline) => {
    // Not all of the time: a pool stuck on other work (a name lookup nobody answers) must not cost the text after it.
    if (stream._writing) awaitThreadPool(deadline - LOG_EXIT_FLUSH_MS / 5);
    // ponytail: Node cannot say what became of a write that was under way (awaitThreadPool). A first try counts as
    // written, and is lost if the pipe became full in that same moment. A text that was refused before counts as refused
    // again, and arrives twice if its reader came back in that same moment.
    const written = !stream._writingBuf || (stream._writing && stream._writingBuf !== refused);
    const left = [...(written ? [] : [stream._writingBuf!]), ...(stream._bufs ?? [])];
    const open = left.every((chunk) => writeStdoutUntil(chunk, deadline));
    // For the exit listeners that run after this one.
    stream.write = open ? (line) => writeStdoutUntil(line, deadline) : noop;
  };
}

function takeOverWorker(stream: LogStream): (deadline: number) => void {
  const flushSync = stream.flushSync.bind(stream);
  const end = stream.end.bind(stream);
  // Pino's own exit listener calls these two.
  stream.flushSync = noop;
  stream.end = noop;
  return (deadline) => {
    // thread-stream waits for its worker to take the lines, then to write them, each in up to ten steps of a second.
    const wait = Atomics.wait;
    Atomics.wait = ((array: Int32Array, index: number, value: number, ms = Infinity) =>
      wait(array, index, value, Math.min(ms, Math.max(0, deadline - performance.now())))) as typeof Atomics.wait;
    try {
      flushSync();
      end();
    } catch {
      // The worker did not take the lines in time, or it is gone. There is nowhere left to say so.
    } finally {
      Atomics.wait = wait;
    }
  };
}

/** Short random id of this process start; tells two runs apart in one log file (and the in-app console, a restart). */
export const bootId = Buffer.from(crypto.getRandomValues(new Uint8Array(4))).toString("hex");

/** Opt in when an Error's message/stack can contain provider text. Fields must contain metadata only. */
export const privateErrorLogFields = Symbol("privateErrorLogFields");

function errorLogFields(value: unknown): unknown {
  if (!(value instanceof Error)) return undefined;
  const seen = new Set<object>();
  let current: unknown = value;
  while (current && typeof current === "object") {
    if (seen.has(current)) break;
    seen.add(current);
    const fields = Reflect.get(current, privateErrorLogFields);
    if (fields) return fields;
    current = Reflect.get(current, "cause");
  }
  return undefined;
}

function privateErrorLogArgument(value: unknown): unknown {
  const fields = errorLogFields(value);
  if (fields) return fields;
  if (!value || typeof value !== "object" || value instanceof Error) return value;
  const err = errorLogFields(Reflect.get(value, "err"));
  const error = errorLogFields(Reflect.get(value, "error"));
  return err || error ? { ...value, ...(err ? { err } : {}), ...(error ? { error } : {}) } : value;
}

// Readable lines wherever a person reads the console: `pnpm dev`, a launcher's terminal and the Windows launcher
// window, so a prompt or reply that debug mode prints keeps its line breaks. Production output that goes anywhere
// else (Docker logs, a pipe, a file) stays one JSON object per line for log tools. LOG_FORMAT=pretty|json decides
// instead; the Termux launcher sets pretty, because its output reaches the terminal through tee.
const stdoutIsTerminal = isStdoutTerminal();
const developmentLogs = getNodeEnv() !== "production";
export const prettyLogs = (getLogFormat() ?? (developmentLogs || stdoutIsTerminal ? "pretty" : "json")) === "pretty";

// A provider error's message can echo the key that was sent; scrub it, and the stack that repeats it.
function scrubbedErrorSerializer(value: unknown) {
  const serialized = pino.stdSerializers.err(value as Error) as unknown;
  if (!serialized || typeof serialized !== "object") return serialized;
  const record = serialized as Record<string, unknown>;
  if (typeof record.message === "string") record.message = scrubSecretText(record.message);
  if (typeof record.stack === "string") record.stack = scrubSecretText(record.stack);
  return record;
}

export const logger = pino({
  level: getLogLevel(),
  hooks: {
    logMethod(args, method, level) {
      // Pino copies a bare Error's message into msg before serializing it; intercept marked errors first.
      if (level >= 30)
        for (let index = 0; index < args.length; index++) args[index] = privateErrorLogArgument(args[index]);
      return method.apply(this, args);
    },
    // Tee each serialized line into the in-app console's buffer (lib/log-buffer.ts), unchanged.
    streamWrite(line) {
      recordServerLogLine(line);
      return line;
    },
  },
  // pino-pretty hides hostname by default; bootId is hidden too, since a terminal only ever
  // shows one run. JSON output keeps both. Colours only reach a terminal (and the dev server's
  // own pipes, as before), never a launcher's log file.
  transport: prettyLogs
    ? {
        target: "pino-pretty",
        options: { colorize: developmentLogs || stdoutIsTerminal, ignore: "hostname,bootId" },
      }
    : undefined,
  // Pino's defaults (pid, hostname) plus bootId.
  base: { pid: process.pid, hostname: hostName(), bootId },
  mixin: logContextMixin,
  // Pino only serialises `err` by default; `{ error }` would otherwise print as `{}`.
  // msg is serialized after pino has filled in %s/%j substitutions and a bare Error's message, so every message
  // line is scrubbed here, whatever produced its text.
  serializers: {
    err: scrubbedErrorSerializer,
    error: scrubbedErrorSerializer,
    msg: (value: unknown) => (typeof value === "string" ? scrubSecretText(shortenInlineMediaText(value)) : value),
  },
  // Credential fields never reach the log (lib/log-redaction.ts).
  redact: { paths: LOG_REDACT_PATHS, censor: "[redacted]" },
});
protectTerminalLogger(logger, prettyLogs);

// The phone build's Pino writes to the web view's console and has no stream.
const logStream = pino.symbols && (Reflect.get(logger, pino.symbols.streamSym) as LogStream | undefined);
if (logStream && (prettyLogs || (logStream.fd === 1 && logStream._bufs))) finishLogAtExit(logStream, prettyLogs);

/**
 * Keeps a child logger (Fastify's app.log) on the shared logger's level after
 * runtime changes; Pino children otherwise keep the level they were created with.
 */
export function followLogLevel(child: { level: string }): () => void {
  child.level = logger.level;
  const listener = (label: string, _value: number, _previous: string, _previousValue: number, from: unknown) => {
    if (from === logger && child.level !== label) child.level = label;
  };
  logger.on("level-change", listener);
  // Returns the unsubscribe; app.ts calls it on close so repeated buildApp() calls
  // (tests, in-process restarts) do not pile up listeners on the shared logger.
  return () => {
    logger.off("level-change", listener);
  };
}

/**
 * A JSON value for a debug line (a prompt, a provider request body, a parsed reply), as readableJson prints it: each
 * line break inside its strings is a real line break, so a multi-line prompt reads as it was written. Pass it to %s:
 * it is rendered only when the line is printed, so a large prompt costs nothing while debug output is off.
 */
export function debugJson(
  value: unknown,
  replacer?: Parameters<typeof readableJson>[1],
): { toString(): string; toJSON(): string } {
  // Inline media is shortened here (lib/log-redaction.ts), so a prompt carrying pictures stays readable.
  const render = () => readableJson(value, inlineMediaLogReplacer(replacer));
  return { toString: render, toJSON: render };
}

export function logDebugOverride(overrideEnabled: boolean, message: string, ...args: any[]) {
  if (overrideEnabled && !logger.isLevelEnabled("debug")) {
    // Default LOG_LEVEL is warn, so explicit UI debug mode must log at warn to be visible.
    logger.warn(message, ...args);
    return;
  }

  logger.debug(message, ...args);
}

/** logDebugOverride for a failure: the error goes first, as Pino reads it, keeping its stack and attached fields. */
export function logDebugOverrideError(overrideEnabled: boolean, err: unknown, message: string, ...args: any[]) {
  if (overrideEnabled && !logger.isLevelEnabled("debug")) {
    logger.warn(err, message, ...args);
    return;
  }

  logger.debug(err, message, ...args);
}
