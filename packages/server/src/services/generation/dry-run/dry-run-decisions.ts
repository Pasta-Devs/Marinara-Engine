// The extension dry run (#10605): the Decision statements its prompt would ask. Normal previews only read live
// answers; an explicit diagnostic request (decisionDebug) uses its own cache, and only run mode sends Decision
// requests, never the main generation.
import {
  DECISION_PROMPT_QUESTION_LIMIT_SETTINGS_KEY,
  parseDecisionPromptQuestionLimit,
  trimmedStringOrEmpty,
  type DecisionDebugReport,
  type MacroContext,
  messageSpeakerId,
  NARRATOR_SPEAKER_NAME,
} from "@marinara-engine/shared";
import type { DB } from "../../../db/connection.js";
import { logger } from "../../../lib/logger.js";
import { isRecord, parseJsonArray } from "../../../utils/large-json.js";
import {
  DECISION_SETTINGS_KEYS,
  resolveDecisionBackend,
  type DecisionBackend,
} from "../../decision/decision-default.js";
import {
  DECISION_TIMERS_METADATA_KEY,
  decisionTurnFor,
  heldDecision,
  readDecisionTimers,
} from "../../decision/decision-timers.js";
import {
  answerPromptDecisions,
  cachedPromptDecisionAnswers,
  collectTurnDecisionTexts,
  createLorebookDecisionResolver,
  decisionModelUsable,
  latestTurnDecisionId,
  planPromptDecisions,
  promptDecisionCacheKey,
  reachableDecisionStatements,
  PromptDecisionTurnCache,
  type HeldDecisions,
  type PresetDecisionParts,
  type PromptDecisionPlan,
} from "../../decision/prompt-decisions.js";
import { createAppSettingsStorage } from "../../storage/app-settings.storage.js";
import { createConnectionsStorage } from "../../storage/connections.storage.js";
import { gameGmPromptDecisionTexts } from "../game-gm-prompt-runtime.js";

export async function prepareDryRunDecisions(
  db: DB,
  args: {
    chatId: string;
    chatMode: string;
    chatMeta: Record<string, unknown>;
    chatMessages: ReadonlyArray<{ id?: unknown; content?: unknown }>;
    debugMode: "inspect" | "run" | undefined;
    /** Runs the listener when the client goes away first, which cancels a decision test. */
    onClientClose: (listener: () => void) => void;
    macroContext: MacroContext;
    personaName: string;
    personaDescription: string;
    profilesById: ReadonlyMap<string, { name: string }>;
    /** The preset's sections and choices, when the preset assembles this prompt. */
    preset: (PresetDecisionParts & { choices: Record<string, string | string[]> }) | undefined;
    /** The selected preset, for its Conversation and Game prompts. */
    presetRecord: Record<string, unknown> | null;
    promptParts: Record<string, unknown> | null;
    activeChatSummary: string | null;
    /** The status bar effects the prompt's tracker block will show, as written. */
    personaStatEffects: readonly string[];
  },
) {
  const { chatId, chatMode, chatMeta, chatMessages, macroContext: promptMacroContext, promptParts } = args;
  const decisionSettings = createAppSettingsStorage(db);
  const connections = createConnectionsStorage(db);
  const decisionDebugMode = args.debugMode;
  const decisionUnanswered = new Set<string>();
  // Statements past the per-turn limit, which generation would not ask either.
  const decisionDropped = new Set<string>();
  const decisionLimit = parseDecisionPromptQuestionLimit(
    await decisionSettings.get(DECISION_PROMPT_QUESTION_LIMIT_SETTINGS_KEY),
  );
  let decisionPlanKeys: string[] = [];
  let decisionSlotsUsed = 0;
  // Sticky and cooldown (#6582): the timers as they stand this turn, read and never saved.
  const previewDecisionTimers = readDecisionTimers(chatMeta[DECISION_TIMERS_METADATA_KEY]);
  const previewDecisionTurn = decisionTurnFor(previewDecisionTimers, latestTurnDecisionId(chatMessages));
  const heldDecisions: HeldDecisions = (kind, key, modifiers) =>
    heldDecision(previewDecisionTimers, previewDecisionTurn, kind, key, modifiers?.every, modifiers?.lasts);
  const decisionLocalSetting = await decisionSettings.get(DECISION_SETTINGS_KEYS.localDefault);
  const decisionConnection = await connections.getDefaultForDecision();
  const decisionConnectionId = decisionConnection?.id ?? null;
  // The cache key uses the setting as generation does; the report says whether it can serve.
  const decisionModelId = decisionLocalSetting ?? decisionConnectionId;
  const decisionModelSet = decisionModelUsable(decisionLocalSetting, decisionConnectionId);
  const decisionCacheKey = promptDecisionCacheKey(chatId, latestTurnDecisionId(chatMessages), decisionModelId);
  const decisionDebug: DecisionDebugReport | undefined = decisionDebugMode
    ? {
        mode: decisionDebugMode,
        createdAt: new Date().toISOString(),
        turnId: latestTurnDecisionId(chatMessages),
        model: decisionLocalSetting ?? decisionConnection?.model ?? null,
        results: [],
        requests: [],
      }
    : undefined;
  const testCache = decisionDebug ? new PromptDecisionTurnCache(1) : undefined;
  let testBackend: DecisionBackend | null | undefined;
  // Includes cold local startup, but cannot leave an abandoned test running forever.
  const testAbort = decisionDebug ? new AbortController() : undefined;
  if (testAbort) args.onClientClose(() => testAbort.abort());
  const testSignal = testAbort ? AbortSignal.any([testAbort.signal, AbortSignal.timeout(180_000)]) : undefined;
  const answerPreviewDecisions = async (plan: PromptDecisionPlan) => {
    if (!decisionDebug) return cachedPromptDecisionAnswers(plan, decisionCacheKey);
    if (testBackend === undefined && plan.decisions.some((decision) => !decision.held)) {
      try {
        testBackend = await resolveDecisionBackend(
          {
            getLocalDefault: async () => decisionLocalSetting,
            getThinkingPreGeneration: async () =>
              (await decisionSettings.get(DECISION_SETTINGS_KEYS.thinkingPreGeneration)) === "true",
            getDefaultConnection: async () => decisionConnection,
            getConnectionWithKey: (id) => connections.getWithKey(id),
            inspection: decisionDebug,
          },
          testSignal,
        );
      } catch (error) {
        logger.warn(error, "[decision] Could not prepare the selected model for inspection");
        testBackend = null;
      }
    }
    return answerPromptDecisions({
      plan,
      backend: testBackend ?? null,
      inspection: decisionDebug,
      cache: testCache,
      cacheKey: decisionCacheKey,
      chatId,
      // An explicit test can wait for reasoning without changing the live pre-reply policy.
      afterReply: decisionDebugMode === "run",
      messages: chatMessages.map((message: any) => ({
        role: message.role,
        name:
          message.role === "user"
            ? args.personaName
            : (args.profilesById.get(messageSpeakerId(message) ?? "")?.name ?? NARRATOR_SPEAKER_NAME),
        content: typeof message.content === "string" ? message.content : "",
      })),
      // Timers are read above, but test results never advance or save them.
    });
  };
  {
    const texts = collectTurnDecisionTexts({
      // The same sources generation plans from: preset sections only outside
      // Conversation and Game, where the conversation prompt takes their place.
      preset: args.preset,
      ctx: promptMacroContext,
      extra: [
        // Prompt parts assemble this text and their extension blocks in place of the
        // preset's sections, so those are what they plan from.
        ...(promptParts && typeof promptParts.presetText === "string" ? [promptParts.presetText] : []),
        ...(promptParts
          ? parseJsonArray(promptParts.extensionBlocks).flatMap((block) =>
              // Only system blocks are assembled, so only they are planned.
              isRecord(block) && block.role === "system" && typeof block.content === "string" ? [block.content] : [],
            )
          : []),
        args.personaDescription,
        args.activeChatSummary,
        chatMeta.groupScenarioText,
        ...(chatMode === "conversation"
          ? [
              typeof chatMeta.customSystemPrompt === "string" && chatMeta.customSystemPrompt.trim()
                ? chatMeta.customSystemPrompt
                : trimmedStringOrEmpty(args.presetRecord?.conversationPrompt),
            ]
          : []),
        // Resolved in the same macro pass as the prompt.
        chatMeta.authorNotes,
        ...args.personaStatEffects,
        ...(chatMode === "game"
          ? gameGmPromptDecisionTexts(chatMeta, trimmedStringOrEmpty(args.presetRecord?.gamePrompt))
          : []),
      ],
    });
    const plan = planPromptDecisions(
      [{ texts, ctx: promptMacroContext, reachable: reachableDecisionStatements(texts, promptMacroContext) }],
      decisionLimit,
      { held: heldDecisions },
    );
    for (const statement of plan.dropped) decisionDropped.add(statement);
    decisionPlanKeys = plan.decisions.map((decision) => decision.key);
    decisionSlotsUsed = plan.decisions.filter((decision) => !decision.held).length;
    // Always an object, so answers for activating lorebook entries merge into it.
    promptMacroContext.decisions = {
      ...(plan.decisions.length > 0 ? await answerPreviewDecisions(plan) : {}),
      unanswered: decisionUnanswered,
    };
  }
  // Lorebook entries activated by a decision (#6570) read the answers this turn
  // already has. The preview never asks, and reports the statements it had none for.
  const lorebookDecisions = createLorebookDecisionResolver({
    macroContext: promptMacroContext,
    // Spent as generation spends it, so the preview drops what generation would.
    limit: Math.max(0, decisionLimit - decisionSlotsUsed),
    freeKeys: new Set(decisionPlanKeys),
    answer: answerPreviewDecisions,
    onUnanswered: (statement) => decisionUnanswered.add(statement),
    onDropped: (statement) => decisionDropped.add(statement),
    held: heldDecisions,
  });
  return { decisionDebug, decisionUnanswered, decisionDropped, decisionModelSet, lorebookDecisions };
}
