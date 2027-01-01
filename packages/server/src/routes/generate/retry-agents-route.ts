import type { FastifyInstance } from "fastify";
import { createChatsStorage } from "../../services/storage/chats.storage.js";
import type { MusicPlayerSource } from "@marinara-engine/shared";
import { createReplyFallbackNotifier } from "./fallback-notification.js";
import { parseIllustratorPromptReviewOverride } from "../../services/image/illustrator-prompt-review.js";
import { isSseReplyWritable, rejectGenerationOutput, sendSseEvent, startSseKeepalive, startSseReply } from "./sse.js";
import {
  isExclusiveIllustratorRetryTarget,
  parseIllustratorRetryTargets,
} from "../../services/generation/illustrator-retry-targets.js";
import { type ActiveAgentRun, createAgentRetryRunner } from "../../services/generation/agent-retry/run-agent-retry.js";
import {
  createTrackerBackfillRunner,
  parseTrackerBackfillRequest,
} from "../../services/generation/agent-retry/tracker-backfill.js";
import {
  clientGoneSignal,
  holdGeneration,
  waitForChatPackages,
} from "../../services/capability-packages/capability-package-gates.js";

// Moved to services/generation/agent-retry; kept here for the routes that import it from this file.
export type { ActiveAgentRun } from "../../services/generation/agent-retry/run-agent-retry.js";

/** The most people one manual illustration can name, and the longest name. */
const ILLUSTRATOR_CHARACTER_NAMES_MAX = 12;
const ILLUSTRATOR_CHARACTER_NAME_MAX_LENGTH = 100;

/**
 * The names `/illustrate characters="…"` picked, trimmed and de-duplicated. `undefined` when none were given; `null`
 * (a 400) when the value is not a list of at most 12 non-empty strings of at most 100 characters.
 */
export function parseIllustratorCharacterNames(raw: unknown): string[] | undefined | null {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw) || raw.length > ILLUSTRATOR_CHARACTER_NAMES_MAX) return null;
  const names: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== "string") return null;
    const name = entry.trim();
    if (!name || name.length > ILLUSTRATOR_CHARACTER_NAME_MAX_LENGTH) return null;
    if (!names.some((existing) => existing.toLowerCase() === name.toLowerCase())) names.push(name);
  }
  return names.length > 0 ? names : undefined;
}

/**
 * A Guided CYOA re-roll's direction, trimmed and bounded like `illustratorRequest`. `undefined` when none was typed;
 * `null` (a 400) when the value is not a string or the retry re-rolls anything besides the CYOA choices, because an
 * agent batched with CYOA shares its prompt and would read the guidance too.
 */
export function parseCyoaGuidance(raw: unknown, agentTypes: readonly string[]): string | undefined | null {
  if (raw === undefined) return undefined;
  if (typeof raw !== "string" || agentTypes.length !== 1 || agentTypes[0] !== "cyoa") return null;
  return raw.trim().slice(0, 2000) || undefined;
}

export async function registerRetryAgentsRoute(
  app: FastifyInstance,
  activeCustomLorebookReadBehindRuns: Set<string>,
  activeAgentRuns: Map<string, Set<ActiveAgentRun>>,
) {
  const runAgentRetry = createAgentRetryRunner(app.db, activeCustomLorebookReadBehindRuns);
  const runTrackerBackfill = createTrackerBackfillRunner(app.db, activeCustomLorebookReadBehindRuns);

  app.post<{
    Body: {
      chatId: string;
      agentTypes: string[];
      streaming?: boolean;
      debugMode?: boolean;
      /** Background currently displayed on the active chat surface. */
      currentBackground?: string | null;
      /** Serialize Roleplay Illustrator provider calls when enabled. */
      queueImageGenerationRequests?: boolean;
      /** Pause a manual Illustrator retry after prompt compilation so the client can review it. */
      reviewImagePromptsBeforeSend?: boolean;
      /** Override prompt modes for this retry without changing the chat's saved selections. */
      agentPromptTemplateIds?: unknown;
      /** Resume a reviewed Illustrator retry without running the Illustrator LLM a second time. */
      illustratorPromptReviewOverride?: unknown;
      /** Limit an Illustrator retry to visual jobs that failed in the original run. */
      illustratorRetryTargets?: unknown;
      /** Draw the Illustrator picture only, never a clip: Roleplay /video animates it afterwards. */
      illustratorStillOnly?: boolean;
      /** Inclusive stored-message IDs selected by /illustrate range=N-M. */
      illustratorMessageRange?: unknown;
      /** Scene guidance from /illustrate template=…: the manual prompt writer depicts it. */
      illustratorRequest?: unknown;
      /** Who /illustrate characters="…" picked: the manual prompt writer depicts only these people. */
      illustratorCharacterNames?: unknown;
      /** Force image generation for retried custom image agents' results (snapshot button, #4682). */
      forceImageGeneration?: boolean;
      lorebookKeeperBackfill?: boolean;
      customLorebookBackfill?: boolean;
      /** When set, scope history and game state to this assistant message (as at original generation), not the latest turn. */
      forMessageId?: string;
      /**
       * Prose for Beholder to read instead of the chat's recent messages: the operator typing a
       * correction ("her sword is broken") rather than waiting for the story to say it. It runs
       * through this route so it inherits connection resolution, the local model slot, prompt
       * selection and the state merge.
       */
      beholderDirective?: string;
      musicPlayerSource?: MusicPlayerSource;
      musicPlayerEnabled?: boolean;
      /** Secret Plot re-run mode: full = refresh arc+turn data, turn_only = preserve arc and refresh only turn guidance. */
      secretPlotRerollMode?: "full" | "turn_only";
      /** The player's direction for a Guided CYOA re-roll. */
      cyoaGuidance?: unknown;
      /** Let these built-in trackers read the chat from old to new and save the state at its end (#11942). */
      trackerBackfill?: unknown;
    };
  }>("/retry-agents", async (request, reply) => {
    const {
      chatId,
      agentTypes,
      streaming = true,
      debugMode = false,
      currentBackground: requestedCurrentBackground,
      queueImageGenerationRequests = true,
      reviewImagePromptsBeforeSend = false,
      agentPromptTemplateIds,
      illustratorPromptReviewOverride: rawIllustratorPromptReviewOverride,
      illustratorRetryTargets: rawIllustratorRetryTargets,
      illustratorStillOnly = false,
      illustratorMessageRange,
      illustratorRequest: rawIllustratorRequest,
      illustratorCharacterNames: rawIllustratorCharacterNames,
      forceImageGeneration = false,
      lorebookKeeperBackfill = false,
      customLorebookBackfill = false,
      forMessageId,
      beholderDirective,
      musicPlayerSource = "spotify",
      musicPlayerEnabled = true,
      secretPlotRerollMode,
      cyoaGuidance: rawCyoaGuidance,
      trackerBackfill: rawTrackerBackfill,
    } = request.body;
    const illustratorPromptReviewOverride = rawIllustratorPromptReviewOverride
      ? parseIllustratorPromptReviewOverride(rawIllustratorPromptReviewOverride)
      : null;
    const illustratorRetryTargets = parseIllustratorRetryTargets(rawIllustratorRetryTargets);
    if (!chatId || !agentTypes?.length) {
      return reply.status(400).send({ error: "chatId and agentTypes are required" });
    }
    if (rawIllustratorPromptReviewOverride && !illustratorPromptReviewOverride) {
      return reply.status(400).send({ error: "Invalid Illustrator prompt review override" });
    }
    if (illustratorRetryTargets === null) {
      return reply.status(400).send({ error: "Invalid Illustrator retry targets" });
    }
    if (illustratorRetryTargets && !agentTypes.includes("illustrator")) {
      return reply.status(400).send({ error: "Illustrator retry targets require an Illustrator retry" });
    }
    if (typeof illustratorStillOnly !== "boolean" || (illustratorStillOnly && !agentTypes.includes("illustrator"))) {
      return reply.status(400).send({ error: "illustratorStillOnly requires an Illustrator retry" });
    }
    // Trimmed and bounded once, here, so neither call site has to remember to.
    const sanitisedDirective =
      typeof beholderDirective === "string" && beholderDirective.trim()
        ? beholderDirective.trim().slice(0, 2000)
        : undefined;

    if (customLorebookBackfill && (agentTypes.length !== 1 || lorebookKeeperBackfill || forMessageId)) {
      return reply.status(400).send({ error: "Custom lorebook backfill requires exactly one custom agent" });
    }
    const isManualIllustratorBackgroundRequest = isExclusiveIllustratorRetryTarget(
      illustratorRetryTargets,
      "background",
    );
    const isManualIllustratorImageRequest = isExclusiveIllustratorRetryTarget(illustratorRetryTargets, "illustration");

    if (
      illustratorMessageRange !== undefined &&
      (!Array.isArray(illustratorMessageRange) ||
        illustratorMessageRange.length !== 2 ||
        !illustratorMessageRange.every((id) => typeof id === "string" && id.trim()) ||
        agentTypes.length !== 1 ||
        agentTypes[0] !== "illustrator" ||
        !isManualIllustratorImageRequest ||
        forMessageId ||
        lorebookKeeperBackfill ||
        customLorebookBackfill)
    ) {
      return reply.status(400).send({ error: "Invalid Illustrator message range" });
    }
    if (
      rawIllustratorRequest !== undefined &&
      (typeof rawIllustratorRequest !== "string" || !isManualIllustratorImageRequest)
    ) {
      return reply.status(400).send({ error: "Invalid Illustrator request" });
    }
    // Trimmed and bounded like beholderDirective.
    const illustratorRequest =
      typeof rawIllustratorRequest === "string" ? rawIllustratorRequest.trim().slice(0, 2000) || undefined : undefined;
    const illustratorCharacterNames = parseIllustratorCharacterNames(rawIllustratorCharacterNames);
    if (
      illustratorCharacterNames === null ||
      (illustratorCharacterNames && (!isManualIllustratorImageRequest || illustratorPromptReviewOverride))
    ) {
      return reply.status(400).send({ error: "Invalid Illustrator character names" });
    }
    const cyoaGuidance = parseCyoaGuidance(rawCyoaGuidance, agentTypes);
    if (cyoaGuidance === null) {
      return reply.status(400).send({ error: "Invalid CYOA guidance" });
    }
    const trackerBackfill = parseTrackerBackfillRequest(rawTrackerBackfill, agentTypes);
    if (trackerBackfill === null || (trackerBackfill && (forMessageId || lorebookKeeperBackfill))) {
      return reply.status(400).send({ error: "Invalid tracker backfill" });
    }
    const runRequest: typeof runAgentRetry = trackerBackfill
      ? (options, run) => runTrackerBackfill(options, run, trackerBackfill)
      : runAgentRetry;

    const gatedChat = await createChatsStorage(app.db).getById(chatId);
    // As while it runs: a disconnect cancels a retry, except one of the Illustrator alone.
    const gateSignal = agentTypes.every((agentType) => agentType === "illustrator")
      ? undefined
      : clientGoneSignal(reply);
    if (gatedChat) {
      const held = holdGeneration(chatId, undefined, true);
      const signal = gateSignal ? AbortSignal.any([gateSignal, held.signal]) : held.signal;
      let stopKeepalive: (() => void) | undefined;
      try {
        const chat = await waitForChatPackages(app.db, gatedChat, signal, { agentTypes }, (packages) => {
          startSseReply(reply, { "X-Accel-Buffering": "no" });
          sendSseEvent(reply, { type: "packages_starting", data: { packages } });
          stopKeepalive ??= startSseKeepalive(reply);
        });
        if (stopKeepalive) sendSseEvent(reply, { type: "packages_starting", data: { packages: [] } });
        if (chat === false || held.signal.aborted) {
          // Stop was pressed; a client that left has nothing to read.
          if (reply.raw.destroyed) return reply.hijack();
          return rejectGenerationOutput(reply, 499, { error: "Stopped before it started." });
        }
      } catch (error) {
        if (!stopKeepalive) throw error;
        return rejectGenerationOutput(reply, 503, { error: (error as Error).message });
      } finally {
        stopKeepalive?.();
        held.release();
      }
    }

    startSseReply(reply, { "X-Accel-Buffering": "no" });

    // Illustrator saves its output to the chat even if the mobile tab disappears.
    // Explicit Stop still cancels through activeAgentRuns; other retries retain
    // their existing disconnect cancellation.
    const preserveIllustratorOnDisconnect = agentTypes.every((agentType) => agentType === "illustrator");
    const abortController = new AbortController();
    const notifyFallback = createReplyFallbackNotifier(reply);
    const onFallback: typeof notifyFallback = (notice) => {
      if (!abortController.signal.aborted) notifyFallback(notice);
    };
    const activeAgentRun: ActiveAgentRun = {
      abortController,
      backendUrl: null,
      messageId: null,
      swipeIndex: null,
      targetPending: true,
    };
    const runs = activeAgentRuns.get(chatId) ?? new Set<ActiveAgentRun>();
    runs.add(activeAgentRun);
    activeAgentRuns.set(chatId, runs);
    const generationId = crypto.randomUUID();
    const customLorebookReadBehindRunKeys = new Set<string>();
    let clientDisconnected = false;
    const stopSseKeepalive = startSseKeepalive(reply);
    const onClientClose = () => {
      clientDisconnected = true;
      if (!preserveIllustratorOnDisconnect) abortController.abort();
    };
    reply.raw.on("close", onClientClose);

    try {
      await runRequest(
        {
          chatId,
          agentTypes,
          streaming,
          debugMode,
          requestedCurrentBackground,
          queueImageGenerationRequests,
          reviewImagePromptsBeforeSend,
          agentPromptTemplateIds,
          illustratorPromptReviewOverride,
          illustratorRetryTargets,
          illustratorStillOnly,
          illustratorMessageRange,
          illustratorRequest,
          illustratorCharacterNames,
          forceImageGeneration,
          lorebookKeeperBackfill,
          customLorebookBackfill,
          forMessageId,
          beholderDirective: sanitisedDirective,
          musicPlayerSource,
          musicPlayerEnabled,
          secretPlotRerollMode,
          cyoaGuidance,
          isManualIllustratorBackgroundRequest,
          isManualIllustratorImageRequest,
        },
        {
          reply,
          requestBody: request.body as unknown as Record<string, unknown>,
          abortController,
          activeAgentRun,
          onFallback,
          generationId,
          customLorebookReadBehindRunKeys,
        },
      );
    } catch (err) {
      if (abortController.signal.aborted) return;
      const message =
        err instanceof Error
          ? (err as { cause?: unknown }).cause instanceof Error
            ? `${err.message}: ${(err as { cause?: Error }).cause!.message}`
            : err.message
          : "Agent retry failed";
      sendSseEvent(reply, { type: "error", data: message });
    } finally {
      const activeRunsForChat = activeAgentRuns.get(chatId);
      activeRunsForChat?.delete(activeAgentRun);
      if (activeRunsForChat?.size === 0) activeAgentRuns.delete(chatId);
      for (const runKey of customLorebookReadBehindRunKeys) {
        activeCustomLorebookReadBehindRuns.delete(runKey);
      }
      stopSseKeepalive();
      reply.raw.off("close", onClientClose);
      if (!clientDisconnected && isSseReplyWritable(reply)) {
        reply.raw.end();
      }
    }
  });
}
