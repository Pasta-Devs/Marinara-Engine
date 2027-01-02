// Routes: Generation (SSE Streaming with Tool Use + Agent Pipeline)
import type { FastifyInstance } from "fastify";
import { generateRequestSchema } from "@marinara-engine/shared";
import { registerSequentialGameTasks } from "../services/game/sequential-tasks.js";
import {
  createGenerationRunner,
  stopGeneration,
  type GenerationFailure,
  type GenerationRunner,
} from "../services/generation/run-generation.js";
import { heldChatIds, isGenerationHeld } from "../services/capability-packages/capability-package-gates.js";
import { registerParameterPreviewRoute } from "./generate/parameter-preview-route.js";
import { registerDryRunRoute } from "./generate/dry-run-route.js";
import { registerRawRoute } from "./generate/raw-route.js";
import { registerRetryAgentsRoute, type ActiveAgentRun } from "./generate/retry-agents-route.js";
import { asPersonAction } from "../services/llm/providers/claude-subscription/installed-cli.js";

export interface GenerateRouteOptions {
  onRunnerReady?: (runner: GenerationRunner) => void;
}

export async function generateRoutes(app: FastifyInstance, options: GenerateRouteOptions = {}) {
  const pendingTranslations = new Map<string, number>();
  const lastFailures = new Map<string, GenerationFailure>();
  registerSequentialGameTasks(app, ["/", "/retry-agents"]);

  type ActiveGeneration = ActiveAgentRun;
  const activeGenerations =
    (app as unknown as { activeGenerations?: Map<string, ActiveGeneration> }).activeGenerations ??
    new Map<string, ActiveGeneration>();
  // Shared with sibling routes like activeGenerations: deleting a swipe cancels agents still working for it (#9999).
  const activeAgentRuns =
    (app as unknown as { activeAgentRuns?: Map<string, Set<ActiveGeneration>> }).activeAgentRuns ??
    new Map<string, Set<ActiveGeneration>>();
  const activeCustomLorebookReadBehindRuns = new Set<string>();

  const runGeneration = createGenerationRunner(app.db, {
    activeGenerations,
    activeAgentRuns,
    activeCustomLorebookReadBehindRuns,
    pendingTranslations,
    lastFailures,
  });

  /**
   * POST /api/generate
   * Streams AI generation via Server-Sent Events.
   */
  app.post("/", async (req, reply) => {
    const input = generateRequestSchema.parse(req.body);
    // A message a person sent may download Claude Code for Claude (Subscription); an autonomous one may not.
    return input.autonomous ? runGeneration(input, reply) : asPersonAction(() => runGeneration(input, reply));
  });
  options.onRunnerReady?.(runGeneration);

  // Expose the active generation registry for status/abort routes and other
  // external consumers that read the decorated Fastify property.
  if (!app.hasDecorator("activeGenerations")) app.decorate("activeGenerations", activeGenerations);
  if (!app.hasDecorator("activeAgentRuns")) app.decorate("activeAgentRuns", activeAgentRuns);

  /**
   * GET /api/generate/status/:chatId
   * Lets clients recover from passive mobile/browser stream disconnects by
   * waiting until the server-side generation has finished saving. `failure`
   * says why the chat's last generation failed (#11882); a client shows it
   * only for its own `stopId`.
   */
  app.get<{ Params: { chatId: string } }>("/status/:chatId", async (req) => {
    const failure = lastFailures.get(req.params.chatId);
    return {
      active:
        activeGenerations.has(req.params.chatId) ||
        isGenerationHeld(req.params.chatId) ||
        (activeAgentRuns.get(req.params.chatId)?.size ?? 0) > 0,
      translating: pendingTranslations.has(req.params.chatId),
      ...(failure && { failure }),
    };
  });

  /**
   * POST /api/generate/skip-delay
   * Reply now (`characterId`) or Reply all (no `characterId`): ends the running Conversation reply's presence wait
   * early without cancelling it, so the characters still waiting keep their replies (#10413). `skipped` is false when
   * the chat has no running reply.
   */
  app.post("/skip-delay", async (req, reply) => {
    const body = req.body as { chatId?: unknown; characterId?: unknown } | null;
    const chatId = typeof body?.chatId === "string" ? body.chatId : "";
    if (!chatId) return reply.status(400).send({ error: "chatId is required" });
    const presenceSkips = activeGenerations.get(chatId)?.presenceSkips;
    if (!presenceSkips) return reply.send({ skipped: false });
    presenceSkips.skip(typeof body?.characterId === "string" && body.characterId ? body.characterId : null);
    return reply.send({ skipped: true });
  });

  /**
   * POST /api/generate/abort
   * Explicitly abort an in-progress generation for a given chat. A `stopId` names the generation the Stop was pressed
   * for (#10955): a Stop that arrives after that one ended leaves the chat's next generation running. Without one, the
   * Stop stops whatever generation the chat runs. A `stopId` also finds a request still waiting its turn in the chat's
   * Game queue, which is then answered as stopped instead of run. `all: true` in place of a chat stops every chat's
   * generation, for a caller that has no open chat, such as the Home Assistant integration's button (#12009).
   */
  app.post("/abort", async (req, reply) => {
    const body = req.body as { chatId?: string; all?: unknown; agentsOnly?: boolean; stopId?: unknown };
    const registries = { activeGenerations, activeAgentRuns };
    if (body?.all === true) {
      const chatIds = new Set([...activeGenerations.keys(), ...activeAgentRuns.keys(), ...heldChatIds()]);
      const stops = await Promise.all([...chatIds].map((chatId) => stopGeneration(registries, chatId, {})));
      const count = stops.reduce((total, stop) => total + (stop.aborted ? stop.count : 0), 0);
      return reply.send(count > 0 ? { aborted: true, count } : { aborted: false, reason: "No active generation" });
    }
    const chatId = body?.chatId;
    if (!chatId) return reply.status(400).send({ error: "chatId is required" });
    return reply.send(await stopGeneration(registries, chatId, body));
  });

  await registerParameterPreviewRoute(app);
  await registerDryRunRoute(app);
  await registerRawRoute(app);
  await registerRetryAgentsRoute(app, activeCustomLorebookReadBehindRuns, activeAgentRuns);
}
