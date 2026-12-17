import type { FastifyInstance, FastifyRequest } from "fastify";
import { createAgentConcurrencyLimiter } from "../agents/agent-concurrency.js";
import { createChatsStorage } from "../storage/chats.storage.js";

const queues = new Map<string, { run: ReturnType<typeof createAgentConcurrencyLimiter>; pending: number }>();
const backgroundTasks = new WeakMap<FastifyRequest, Promise<unknown>[]>();
/** #10955: the Stops of requests still waiting their turn in a chat's queue, by chat and the request's `stopId`. */
const waitingStops = new Map<string, AbortController>();
const waitingKey = (chatId: string, stopId: string) => `${chatId}\n${stopId}`;

/**
 * The Stop for a request that sent `stopId` and still waits its turn in the chat's queue (#10955). Aborting it makes the
 * queue answer the request as stopped instead of running it.
 */
export function queuedGameTaskStop(chatId: string, stopId: string): AbortController | undefined {
  return waitingStops.get(waitingKey(chatId, stopId));
}

/** Keep background model work in the same queue after its initial HTTP reply. */
export function retainSequentialGameTask(request: FastifyRequest, task: Promise<unknown>) {
  backgroundTasks.get(request)?.push(task);
}

/** Coordinate only model-producing routes; saves, status reads and cancellation remain available. */
export function registerSequentialGameTasks(
  app: FastifyInstance,
  paths: string[],
  resolveChatId?: (request: FastifyRequest) => Promise<string | null>,
) {
  const chats = createChatsStorage(app.db);
  app.addHook("onRoute", (route) => {
    if (route.method !== "POST" || !paths.includes(route.url.slice(app.prefix.length))) return;
    const handler = route.handler;
    route.handler = async function runSequentialRequest(request, reply): Promise<unknown> {
      const body = request.body as { chatId?: unknown; stopId?: unknown } | null;
      const params = request.params as { chatId?: unknown };
      const chatId = resolveChatId ? await resolveChatId(request) : (params.chatId ?? body?.chatId);
      const chat = typeof chatId === "string" ? await chats.getById(chatId) : null;
      if (chat?.mode !== "game") return handler.call(this, request, reply);
      let metadata: { gameSequentialAgents?: boolean } = {};
      try {
        metadata = JSON.parse(chat.metadata || "{}");
      } catch {
        /* legacy malformed metadata */
      }
      if (metadata?.gameSequentialAgents !== true) return handler.call(this, request, reply);

      let queue = queues.get(chat.id);
      if (!queue) {
        queue = { run: createAgentConcurrencyLimiter(1), pending: 0 };
        queues.set(chat.id, queue);
      }
      queue.pending++;
      // Its own Stop finds no running generation while it waits, so it stops the request here (#10955).
      const waiting = typeof body?.stopId === "string" ? waitingKey(chat.id, body.stopId) : null;
      const stop = new AbortController();
      if (waiting) waitingStops.set(waiting, stop);
      let ownerChanged = false;
      let result: unknown;
      try {
        result = await queue.run(async () => {
          if (waiting && waitingStops.get(waiting) === stop) waitingStops.delete(waiting);
          if (reply.raw.destroyed) return;
          if (stop.signal.aborted) return reply.status(499).send({ error: "Stopped before it started." });
          if (resolveChatId && (await resolveChatId(request)) !== chat.id) {
            ownerChanged = true;
            return;
          }
          const pending: Promise<unknown>[] = [];
          backgroundTasks.set(request, pending);
          try {
            const result = await handler.call(this, request, reply);
            if (pending.length && !reply.sent) reply.send(result);
            return result;
          } finally {
            await Promise.allSettled(pending);
            backgroundTasks.delete(request);
          }
        });
      } finally {
        queue.pending--;
        if (queue.pending === 0) queues.delete(chat.id);
      }
      // A newer session may have become the owner while this request waited.
      // Release the old slot before joining its queue, so neither chat blocks the other.
      return ownerChanged ? runSequentialRequest.call(this, request, reply) : result;
    };
  });
}
