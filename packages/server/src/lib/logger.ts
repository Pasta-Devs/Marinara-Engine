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
import { isStdoutTerminal, probeStdoutWrite } from "../platform/terminal.js";
import { logContextMixin } from "./log-context.js";
import { recordServerLogLine } from "./log-buffer.js";
import { inlineMediaLogReplacer, LOG_REDACT_PATHS, scrubSecretText, shortenInlineMediaText } from "./log-redaction.js";

type TerminalLogStream = {
  once: (event: "close", listener: () => void) => unknown;
  on: (event: "error", listener: (error: NodeJS.ErrnoException) => void) => unknown;
  fd?: number;
  write: (chunk: string) => unknown;
  end: () => unknown;
  flushSync: () => unknown;
  destroy: () => unknown;
};

const stdoutWasTerminal = process.platform !== "win32" && isStdoutTerminal();
const terminalStreams = new Set<TerminalLogStream>();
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
function silenceTerminalStream(stream: TerminalLogStream) {
  // Match Pino's broken-pipe policy: the terminal is gone, so stop writing to it.
  stream.write = noop;
  stream.end = noop;
  stream.flushSync = noop;
  stream.destroy = noop;
}

// Register BEFORE the Pino instance below: shutdown can reach exit before an async
// EIO arrives, and SonicBoom's exit-time flush otherwise retries the dead fd forever.
if (stdoutWasTerminal) {
  process.once("exit", () => {
    if (isTerminalUnavailable()) for (const stream of terminalStreams) silenceTerminalStream(stream);
  });
}

// prettyStdout is only for our pino-pretty transport with its default stdout destination.
export function protectTerminalLogger(log: object, prettyStdout = false): void {
  if (!stdoutWasTerminal) return;
  const stream = Reflect.get(log, pino.symbols.streamSym) as TerminalLogStream | undefined;
  // File and custom transports are not ours; their errors must remain visible.
  if (!stream || (stream.fd !== 1 && !prettyStdout) || terminalStreams.has(stream)) return;
  terminalStreams.add(stream);
  stream.once("close", () => terminalStreams.delete(stream));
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

/**
 * Stops the log's writes to standard output once that output has gone, as it has when the process reading it exited:
 * the packaged desktop app copies its server's output into its log file, and the app may have been killed. SonicBoom's
 * exit-time flush retries a write that fails for good forever, so a line still waiting at exit would keep the process
 * from exiting. Probes standard output with one NUL byte, as the terminal check above does, and returns whether the
 * output had gone.
 */
export function stopLoggingIfStdoutGone(): boolean {
  if (!isTerminalUnavailable()) return false;
  const stream = Reflect.get(logger, pino.symbols.streamSym) as TerminalLogStream | undefined;
  // File and custom transports are not standard output.
  if (stream && (stream.fd === 1 || prettyLogs)) silenceTerminalStream(stream);
  for (const terminal of terminalStreams) silenceTerminalStream(terminal);
  return true;
}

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
