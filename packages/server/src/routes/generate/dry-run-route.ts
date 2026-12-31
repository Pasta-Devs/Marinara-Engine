import type { FastifyInstance, FastifyReply } from "fastify";
import { logger } from "../../lib/logger.js";
import { yieldToEventLoop } from "../../services/llm/base-provider.js";
import { prepareDryRun } from "../../services/generation/dry-run/prepare-dry-run.js";
import { createChatsStorage } from "../../services/storage/chats.storage.js";
import { notFound } from "../../utils/not-found.js";
import { createReplyFallbackNotifier } from "./fallback-notification.js";
import { isSseReplyWritable, onGenerationOutputClose, sendSseEvent, startSseReply, waitForOutputRoom } from "./sse.js";
import { clientGoneSignal, waitForChatPackages } from "../../services/capability-packages/capability-package-gates.js";

/** Dry runs ending in an abort, which /dryRun/abort and a closed request both report as aborted. */
function isAbort(err: unknown, signal: AbortSignal): boolean {
  return signal.aborted || (!!err && typeof err === "object" && (err as { name?: unknown }).name === "AbortError");
}

/**
 * Calls the listener once the client has left, and returns how to stop watching. It watches the reply: on Node the
 * request itself closes as soon as its body is read. A client that left while the run was prepared counts too.
 */
function onClientGone(reply: FastifyReply, listener: () => void): () => void {
  const stopWatching = onGenerationOutputClose(reply, listener);
  if (!isSseReplyWritable(reply)) listener();
  return stopWatching;
}

export async function registerDryRunRoute(app: FastifyInstance) {
  const chats = createChatsStorage(app.db);

  // Track active dry-runs so extensions can abort in-flight requests.
  // Keyed by runId to avoid colliding with normal /generate's chatId-keyed map.
  const activeDryRuns = new Map<string, { abortController: AbortController; chatId: string }>();

  /**
   * POST /api/generate/dryRun/abort
   * Abort an in-progress dry run by runId.
   */
  app.post("/dryRun/abort", async (req, reply) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const runId = typeof body.runId === "string" ? body.runId : "";
    if (!runId) return reply.status(400).send({ error: "runId is required" });

    const entry = activeDryRuns.get(runId);
    if (!entry) return reply.send({ aborted: false, reason: "No active dry run for this runId" });

    // Optional safety: if chatId is provided, require it match.
    const chatId = typeof body.chatId === "string" ? body.chatId : "";
    if (chatId && chatId !== entry.chatId) {
      return reply.status(400).send({ error: "chatId does not match the active dry run" });
    }

    logger.info("[dryRun/abort] Explicit abort requested: runId=%s chatId=%s", runId, entry.chatId);
    entry.abortController.abort();
    activeDryRuns.delete(runId);
    return reply.send({ aborted: true });
  });

  /**
   * POST /api/generate/dryRun
   * Runs the generation pipeline without side effects (services/generation/dry-run/prepare-dry-run.ts).
   *
   * Response:
   * - If streaming=false (default): JSON { content: string }
   * - If streaming=true: SSE stream of {type:"token"} then {type:"result"} then {type:"done"}
   * - If returnPrompt=true: JSON { prompt, parameters }, the prompt the request would send
   *
   * Impersonate (same semantics as POST /api/generate with impersonate: true):
   * - Set impersonate: true to generate the user's next in-character line without persisting anything.
   * - userMessage is optional *direction* only (not added as a chat history turn); matches the main route.
   */
  app.post("/dryRun", async (req, reply) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const chatId = typeof body.chatId === "string" ? body.chatId : "";
    if (!chatId) return reply.status(400).send({ error: "chatId is required" });

    const saved = await chats.getById(chatId);
    if (!saved) return notFound(reply, "Chat not found");
    const chat = await waitForChatPackages(app.db, saved, clientGoneSignal(reply));
    if (chat === false) return reply.hijack();
    if (!chat) return notFound(reply, "Chat not found");

    const streaming = body.streaming === true;
    const returnPrompt = body.returnPrompt === true;
    if (
      body.decisionDebug !== undefined &&
      ((body.decisionDebug !== "inspect" && body.decisionDebug !== "run") || !returnPrompt || streaming)
    ) {
      return reply
        .status(400)
        .send({ error: "Decision debugging requires inspect or run with returnPrompt and without streaming." });
    }

    const prepared = await prepareDryRun(
      app.db,
      { chat, body, returnPrompt, decisionDebugMode: body.decisionDebug as "inspect" | "run" | undefined },
      {
        onFallback: createReplyFallbackNotifier(reply),
        onClientClose: (listener) =>
          reply.raw.once("close", () => {
            if (!reply.raw.writableEnded) listener();
          }),
      },
    );
    if ("error" in prepared) {
      if (prepared.status === 404) return notFound(reply, prepared.error);
      // Only Advanced Memory preparation fails with 500; a streamed run reports it on the stream.
      if (prepared.status === 500 && streaming && !returnPrompt) {
        startSseReply(reply, { "X-Accel-Buffering": "no" });
        sendSseEvent(reply, { type: "error", data: prepared.error });
        sendSseEvent(reply, { type: "done", data: "" });
        reply.raw.end();
        return;
      }
      return reply.status(prepared.status).send({ error: prepared.error });
    }

    // Prompt preview mode: return the exact prompt shape that would be sent.
    if (prepared.preview) return reply.send(prepared.preview);

    if (streaming) {
      const abortController = new AbortController();
      const runId = crypto.randomUUID();
      activeDryRuns.set(runId, { abortController, chatId });

      const onClose = () => {
        abortController.abort();
        activeDryRuns.delete(runId);
      };
      const stopWatchingClient = onClientGone(reply, onClose);

      startSseReply(reply, { "X-Accel-Buffering": "no" });
      sendSseEvent(reply, { type: "dryrun_started", data: { runId } });

      // SSE keepalive: prevent proxy timeouts while waiting for first token.
      const keepaliveTimer = setInterval(() => {
        try {
          if (!reply.raw.destroyed) reply.raw.write(": keepalive\n\n");
        } catch {
          // Connection already closed — ignore
        }
      }, 15_000);

      const STREAM_CHUNK = 6;
      const STREAM_CHUNK_YIELD_EVERY = 64;
      let chunksSinceYield = 0;
      let full = "";
      const sendTokenTextChunked = async (text: string) => {
        for (let i = 0; i < text.length; i += STREAM_CHUNK) {
          const room = sendSseEvent(reply, { type: "token", data: text.slice(i, i + STREAM_CHUNK) });
          if (!room) await waitForOutputRoom(reply, abortController.signal);
          chunksSinceYield += 1;
          if (chunksSinceYield % STREAM_CHUNK_YIELD_EVERY === 0) {
            await yieldToEventLoop();
          }
        }
      };
      const onToken = async (chunk: string) => {
        full += chunk;
        await sendTokenTextChunked(chunk);
      };

      try {
        const result = await prepared.complete(abortController.signal, onToken);

        if (result.content && !full.endsWith(result.content)) {
          await onToken(result.content);
        }

        sendSseEvent(reply, { type: "result", data: { content: full || result.content || "" } });
        sendSseEvent(reply, { type: "done", data: "" });
      } catch (err) {
        if (isAbort(err, abortController.signal)) {
          sendSseEvent(reply, { type: "aborted", data: "" });
          sendSseEvent(reply, { type: "done", data: "" });
          return;
        }
        logger.error(err, "[dryRun] Streaming generation failed");
        const message = err instanceof Error ? err.message : "Dry run generation failed";
        sendSseEvent(reply, { type: "error", data: message });
        sendSseEvent(reply, { type: "done", data: "" });
      } finally {
        stopWatchingClient();
        activeDryRuns.delete(runId);
        clearInterval(keepaliveTimer);
        reply.raw.end();
      }
      return;
    }

    // Non-streaming mode (default): allow aborts via runId, just like streaming.
    // Extensions can either:
    // - Provide `runId` in the request body, or
    // - Read it from the `x-dryrun-runid` response header and then call /dryRun/abort.
    const abortController = new AbortController();
    const providedRunId = typeof body.runId === "string" ? body.runId.trim() : "";
    const runId = providedRunId || crypto.randomUUID();
    activeDryRuns.set(runId, { abortController, chatId });

    const onClose = () => {
      abortController.abort();
      activeDryRuns.delete(runId);
    };
    const stopWatchingClient = onClientGone(reply, onClose);

    reply.header("x-dryrun-runid", runId);

    try {
      const result = await prepared.complete(abortController.signal);

      return reply.send({
        content: (result.content ?? "").trimEnd(),
        runId,
      });
    } catch (err) {
      if (isAbort(err, abortController.signal)) {
        return reply.send({ aborted: true, runId });
      }
      logger.error(err, "[dryRun] Generation failed");
      const message = err instanceof Error ? err.message : "Dry run generation failed";
      return reply.status(500).send({ error: message, runId });
    } finally {
      stopWatchingClient();
      activeDryRuns.delete(runId);
    }
  });
}
