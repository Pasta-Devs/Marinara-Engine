import type { FastifyReply } from "fastify";
import { logger } from "../../lib/logger.js";

type SsePayload = Record<string, unknown>;

/** Internal generation events are privileged data, not a peer protocol. */
export interface GenerationEventSink {
  readonly kind: "generation-event-sink";
  readonly ended: boolean;
  readonly started: boolean;
  start(headers: Record<string, string>): void;
  emit(payload: SsePayload): boolean;
  header(name: string, value: string): void;
  finish(statusCode: number, body?: unknown): void;
}

export type GenerationOutput = FastifyReply | GenerationEventSink;

export function createGenerationEventSink(callbacks: {
  onEvent(payload: SsePayload): void;
  onFinish(result: { statusCode: number; headers: Record<string, string>; body?: unknown }): void;
}): GenerationEventSink {
  let ended = false;
  let started = false;
  const headers: Record<string, string> = {};
  return {
    kind: "generation-event-sink",
    get ended() {
      return ended;
    },
    get started() {
      return started;
    },
    start(values) {
      if (ended) return;
      Object.assign(headers, values);
      started = true;
    },
    emit(payload) {
      if (ended) return false;
      callbacks.onEvent(payload);
      return true;
    },
    header(name, value) {
      if (!started && !ended) headers[name] = value;
    },
    finish(statusCode, body) {
      if (ended) return;
      ended = true;
      callbacks.onFinish({ statusCode, headers: { ...headers }, ...(body === undefined ? {} : { body }) });
    },
  };
}

function isEventSink(reply: GenerationOutput): reply is GenerationEventSink {
  return "kind" in reply && reply.kind === "generation-event-sink";
}

export function isSseReplyWritable(reply: GenerationOutput): boolean {
  if (isEventSink(reply)) return !reply.ended;
  return !reply.raw.destroyed && !reply.raw.writableEnded && !reply.raw.writableFinished;
}

export function startSseReply(reply: GenerationOutput, extraHeaders: Record<string, string> = {}) {
  if (isEventSink(reply)) return reply.start(extraHeaders);
  // Already started when the request had to wait for packages.
  if (reply.raw.headersSent) return;
  reply.raw.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-store, no-cache, must-revalidate",
    Connection: "keep-alive",
    ...extraHeaders,
  });
}

export function startSseKeepalive(reply: GenerationOutput, intervalMs = 15_000): () => void {
  if (isEventSink(reply)) return () => {};
  const timer = setInterval(() => {
    try {
      if (isSseReplyWritable(reply)) {
        reply.raw.write(": keepalive\n\n");
      }
    } catch {
      // Ignore writes after the client disconnects.
    }
  }, intervalMs);
  timer.unref?.();
  return () => clearInterval(timer);
}

/** Outputs that have told their client how the generation ended, with a "done" or an "error" event. */
const settledOutputs = new WeakSet<GenerationOutput>();

/** What the first "error" event of an output said, also when its client was gone by then and never heard it. */
const outputErrors = new WeakMap<GenerationOutput, string>();

/**
 * False when the event was not written, and also when it was but the response's buffer is now full: a loop that
 * forwards a provider's pieces then waits with waitForOutputRoom().
 */
export function sendSseEvent(reply: GenerationOutput, payload: SsePayload): boolean {
  if (payload.type === "error" && typeof payload.data === "string" && !outputErrors.has(reply)) {
    outputErrors.set(reply, payload.data);
  }
  if (!isSseReplyWritable(reply)) return false;
  if (payload.type === "done" || payload.type === "error") settledOutputs.add(reply);
  try {
    if (isEventSink(reply)) return reply.emit(payload);
    return reply.raw.write(`data: ${JSON.stringify(payload)}\n\n`);
  } catch {
    return false;
  }
}

/**
 * The longest a reply is held for a reader that takes nothing. A sleeping phone can keep its connection open, and the
 * interface stops reading while it types out a finished message, but the reply must still finish and be saved.
 */
const STALLED_READER_MS = 30_000;

/** Responses whose reader took nothing for that long: their reply runs on, buffered here, until they take more. */
const stalledResponses = new WeakSet<FastifyReply["raw"]>();

/**
 * Waits until a response whose buffer is full has room again. The provider's stream is not read meanwhile, so the rest
 * of a reply waits at the provider and does not pile up in memory. The wait also ends when the client goes away, when
 * `signal` aborts and after `stalledMs`; it never rejects, so the caller goes on as it would have without it.
 */
export async function waitForOutputRoom(
  reply: GenerationOutput,
  signal?: AbortSignal,
  stalledMs = STALLED_READER_MS,
): Promise<void> {
  if (isEventSink(reply)) return;
  const { raw } = reply;
  if (!raw.writableNeedDrain || signal?.aborted || stalledResponses.has(raw)) return;
  await new Promise<void>((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      raw.off("drain", finish);
      raw.off("close", finish);
      signal?.removeEventListener("abort", finish);
      resolve();
    };
    const timer = setTimeout(() => {
      stalledResponses.add(raw);
      raw.once("drain", () => stalledResponses.delete(raw));
      logger.debug("[sse] The client read nothing for %d ms; its reply goes on without waiting", stalledMs);
      finish();
    }, stalledMs);
    raw.on("drain", finish);
    raw.on("close", finish);
    signal?.addEventListener("abort", finish);
  });
}

/** True once the output has carried a "done" or an "error" event. */
export function generationOutputSettled(reply: GenerationOutput): boolean {
  return settledOutputs.has(reply);
}

/** The text of the output's first "error" event, sent or not. */
export function generationOutputError(reply: GenerationOutput): string | undefined {
  return outputErrors.get(reply);
}

export function endGenerationOutput(reply: GenerationOutput): void {
  if (isEventSink(reply)) reply.finish(200);
  else reply.raw.end();
}

export function rejectGenerationOutput(reply: GenerationOutput, statusCode: number, body: unknown): unknown {
  if (isEventSink(reply)) return reply.finish(statusCode, body);
  // A stream that has started can only carry the refusal as an event.
  if (reply.raw.headersSent) {
    const { error, code } = body as { error?: unknown; code?: unknown };
    sendSseEvent(reply, { type: "error", data: error, status: statusCode, code });
    return void reply.raw.end();
  }
  return reply.status(statusCode).send(body);
}

/** Internal jobs outlive an individual viewer; only the HTTP adapter observes passive disconnects. */
export function onGenerationOutputClose(reply: GenerationOutput, listener: () => void): () => void {
  if (isEventSink(reply)) return () => {};
  reply.raw.on("close", listener);
  return () => {
    reply.raw.off("close", listener);
  };
}

export function generationOutputStarted(reply: GenerationOutput): boolean {
  return isEventSink(reply) ? reply.started : reply.raw.headersSent;
}

export function setGenerationOutputHeader(reply: GenerationOutput, name: string, value: string): void {
  if (generationOutputStarted(reply)) return;
  reply.header(name, value);
}
