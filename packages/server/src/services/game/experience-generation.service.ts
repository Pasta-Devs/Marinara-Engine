// Game: an Experience's model turn (#10605).
import { resolveExperienceStateGameType } from "./experience-state.service.js";
import { z } from "zod";
import {
  gameRouteExperienceGenerationSchema,
  type GameSetupConfig,
  readPersonaFields,
  extractLeadingThinkingBlocks,
} from "@marinara-engine/shared";
import {
  type ResponseAbortSignal,
  resolveConnection,
  resolveStoredGameGenerationParameters,
  resolveGameModelAccessPolicy,
  createGameMainProvider,
  gameAssetGenerationLocks,
  acquireGameAssetGenerationLock,
  gameGenOptions,
  runGameChatComplete,
  runGameChatStream,
  EXPERIENCE_GENERATION_MIN_OUTPUT_TOKENS,
  isLikelyTruncatedJsonResponse,
} from "./game-generation-runtime.js";
import { createChatsStorage } from "../storage/chats.storage.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { GameRouteRefusal } from "./game-request-results.js";
import { parseMeta, parseChatCharacterIds, parseJSON } from "./game-chat-records.js";
import { type LorebookScanResult, processLorebooks } from "../lorebook/index.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { getStoredPartyCharacterIds } from "./game-party-roster.js";
import { buildPromptMacroContext, setLorebookEntryCounts, resolveMacrosWithVariableSnapshot } from "../prompt/index.js";
import { resolveLorebookScopeExclusions } from "../lorebook/game-lorebook-scope.js";
import { logger, logDebugOverride } from "../../lib/logger.js";
import type { ChatMessage } from "../llm/base-provider.js";
import { getChatGenerationTimeoutMs, isDebugAgentsEnabled } from "../../config/runtime-config.js";
import { clampGenerationMaxOutputTokens } from "../generation/output-token-limits.js";
import { fitMessagesToModelAccessContext } from "../generation/model-access-policy.js";
import type { DB } from "../../db/connection.js";

export function createExperienceGeneration(db: DB) {
  const generateExperience = async (
    chatId: string,
    input: z.infer<typeof gameRouteExperienceGenerationSchema>,
    abortSignal: ResponseAbortSignal,
  ) => {
    const chats = createChatsStorage(db);
    const connections = createConnectionsStorage(db);
    const chat = await chats.getById(chatId);
    if (!chat) return new GameRouteRefusal(404, { error: "Chat not found" });
    const gameType = resolveExperienceStateGameType(chat);
    if (!gameType) {
      return new GameRouteRefusal(409, {
        error: "This chat has no game-surface Experience, so it cannot run experience generation",
      });
    }

    const meta = parseMeta(chat.metadata);
    const { conn, baseUrl, defaultGenerationParameters } = await resolveConnection(
      connections,
      input.connectionId,
      chat,
    );
    const gameGenerationParameters = resolveStoredGameGenerationParameters(meta, defaultGenerationParameters);
    const modelAccessPolicy = resolveGameModelAccessPolicy({
      provider: conn.provider,
      model: conn.model,
      maxContext: conn.maxContext,
      parameters: gameGenerationParameters,
    });
    const provider = await createGameMainProvider(connections, conn, baseUrl);

    // Player-selected lorebook entries
    // Default-off. Absent or empty runs nothing at all — no storage read, no
    // macro context, no append — so the messages below stay the ones this
    // route has always sent and every existing package is unaffected.
    //
    // Non-empty resolves the player's own per-entry picks through the same
    // machinery /setup's opening-scene block uses (:6691), because a
    // package-side re-assembly would silently disagree with the Engine's own
    // lore in the same chat. The package selects; the server assembles.
    // Entries are named by id and the storage layer still refuses a disabled
    // entry, a disabled book and an effectively-disabled folder, so a picker
    // cannot smuggle anything past the safeguards.
    //
    // This same flag decides whether the reply carries the lorebook key; the
    // protocol note at the return site is the whole of that contract.
    const lorebookSelectionRequested = (input.lorebookEntryIds?.length ?? 0) > 0;
    let lorebookContext: string | undefined;
    let lorebookSkippedEntries: LorebookScanResult["budgetSkippedEntries"] = [];
    let lorebookIncludedEntries = 0;
    if (lorebookSelectionRequested) {
      const characters = createCharactersStorage(db);
      const experienceSetupConfig = (meta.gameSetupConfig as GameSetupConfig | null) ?? null;
      const lorePersonaId = chat.personaId || experienceSetupConfig?.personaId || null;
      const lorePersona = lorePersonaId
        ? await characters.getPersona(lorePersonaId, chatId).then((row) => (row ? readPersonaFields(row) : null))
        : null;
      const lorePersonaFields = {
        example: lorePersona?.mesExample ?? "",
        description: lorePersona?.description ?? "",
        personality: lorePersona?.personality ?? "",
        backstory: lorePersona?.backstory ?? "",
        appearance: lorePersona?.appearance ?? "",
        publicFace: lorePersona?.publicFace ?? "",
        scenario: lorePersona?.scenario ?? "",
      };
      const loreChatCharacterIds = parseChatCharacterIds(chat.characterIds);
      const loreCharacterIds = experienceSetupConfig
        ? getStoredPartyCharacterIds(meta, experienceSetupConfig, loreChatCharacterIds)
        : loreChatCharacterIds;
      const lorePromptMacroContext = await buildPromptMacroContext({
        db: db,
        characterIds: loreCharacterIds,
        personaName: lorePersona?.name ?? "User",
        personaDescription: lorePersonaFields.description,
        personaFields: lorePersonaFields,
        variables: {},
        chatId: chatId,
        lastGenerationType: "game_setup",
        idleDuration: "0 seconds",
      });
      let loreMacroLimitExceeded = false;
      const resolveLoreMacrosForFinal = (value: string, lorebookEntryCounts?: Readonly<Record<string, number>>) => {
        setLorebookEntryCounts(lorePromptMacroContext, lorebookEntryCounts);
        const macroBudget = { expansions: 0, exceeded: false };
        // Allow expansions that can fit the configured window, while retaining
        // bounded allocation and the resolver's recursion/count safeguards.
        const resolved = resolveMacrosWithVariableSnapshot(value, lorePromptMacroContext, {
          maxMacroOutputLength: Math.max(value.length, (modelAccessPolicy.effectiveMaxContext ?? 50_000) * 4),
          macroBudget,
        });
        loreMacroLimitExceeded ||= macroBudget.exceeded;
        return resolved;
      };
      const loreScopeExclusions = resolveLorebookScopeExclusions("game", meta);
      const lorebookResult = await processLorebooks(db, [], null, {
        chatId: chatId,
        characterIds: loreCharacterIds,
        personaId: lorePersonaId,
        excludedLorebookIds: loreScopeExclusions.excludedLorebookIds,
        excludedSourceAgentIds: loreScopeExclusions.excludedSourceAgentIds,
        entryStateOverrides: (meta.entryStateOverrides ?? meta.lorebookEntryStateOverrides) as
          Record<string, { ephemeral?: number | null; enabled?: boolean }> | undefined,
        forcedEntryIds: input.lorebookEntryIds,
        // The selection is exact. Without this the ordinary scope-based scan runs
        // beside it and every global book — plus anything bound to the party, the
        // persona or the chat — joins in, constants first, with no messages needed
        // to activate them. That is right for a chat turn and wrong here: the
        // player ticked a list, the readout reconciles against that list, and
        // unpicked content would also spend the budget the list needs.
        forcedEntriesOnly: true,
        // ScanOptions defaults these to ["chat"], which would silently refuse
        // an entry its author filtered to game_setup — the player would tick a
        // settlement and never learn why the world had not heard of it.
        generationTriggers: ["game_setup", "game"],
        // A ticked entry is a selection, not a dice roll: probability: 25 would
        // otherwise drop it three times in four, silently and unreproducibly.
        // Every other gate still bites, including enabled and the filters.
        ignoreForcedEntryProbability: true,
        resolveContent: resolveLoreMacrosForFinal,
      });
      if (loreMacroLimitExceeded) {
        return new GameRouteRefusal(422, {
          code: "context_limit",
          truncated: false,
          error:
            "A selected lorebook entry exceeds the macro expansion limit for this world-generation request. Choose a larger-context connection or shorten its macros; no partial lore was sent.",
        });
      }
      const combinedLore = [
        lorebookResult.worldInfoBefore,
        ...lorebookResult.depthEntries.map((entry) => entry.content),
        lorebookResult.worldInfoAfter,
        ...Object.values(lorebookResult.outlets),
      ]
        .map((part) => part.trim())
        .filter(Boolean)
        .join("\n\n");
      lorebookSkippedEntries = lorebookResult.budgetSkippedEntries;
      lorebookIncludedEntries = lorebookResult.totalEntries;
      if (combinedLore) {
        lorebookContext = combinedLore;
        logger.info(
          "[game/experience-generation] Injecting %d selected lorebook entries (%d skipped by budget)",
          lorebookResult.totalEntries,
          lorebookSkippedEntries.length,
        );
      } else {
        // An answered selection that kept nothing is a real outcome the reply now
        // reports as includedEntries: 0, so it gets a line of its own rather than
        // reading as "the lore block never ran" in the log.
        logger.info(
          "[game/experience-generation] Selection of %d lorebook entries produced no content (%d reported by budget)",
          input.lorebookEntryIds?.length ?? 0,
          lorebookSkippedEntries.length,
        );
      }
    }

    const baseMessages: ChatMessage[] = [
      {
        role: "system",
        // The system slot, never userContent: the lore must not compete with the
        // player's own preferences against that field's separate 8,000 cap. The
        // append happens AFTER gameRouteExperienceGenerationSchema.parse because only the
        // server can resolve macros, so the lore never passes the 16,000-char
        // `instructions` cap — the completed prompt is checked against model context.
        content: lorebookContext
          ? `${input.instructions}\n\n## Lorebook entries selected for this world\n\n${lorebookContext}`
          : input.instructions,
      },
      {
        role: "user",
        content:
          `${input.userContent}\n\nREMEMBER: Output ONLY the requested JSON object — no prose, no markdown fences.`.trim(),
      },
    ];

    // Fast-fail when the chat's generation lock is held (a storyboard or
    // asset run can hold it for many minutes): parking here would consume a
    // five-minute socket per request and then surface as an opaque 500. The
    // has() check races the acquire by a tick at worst; the park it leaves
    // behind is then bounded by the other caller's own watchdog.
    if (gameAssetGenerationLocks.has(chatId)) {
      return new GameRouteRefusal(
        409,
        { error: "This chat already has a generation in flight. Try again shortly.", code: "chat_busy" },
        { "Retry-After": "15" },
      );
    }
    const signal = abortSignal(getChatGenerationTimeoutMs(), "Experience generation");
    const release = await acquireGameAssetGenerationLock(chatId, signal);
    try {
      const options = gameGenOptions(
        conn.model ?? "",
        { stream: false, maxTokens: 2048, signal },
        gameGenerationParameters,
        conn.provider,
      );
      options.maxTokens = clampGenerationMaxOutputTokens({
        provider: conn.provider,
        model: conn.model ?? "",
        maxTokens: options.maxTokens!,
        maxTokensOverride:
          input.maxTokens != null && conn.maxTokensOverride != null
            ? Math.min(input.maxTokens, conn.maxTokensOverride)
            : (input.maxTokens ?? conn.maxTokensOverride ?? null),
      });
      const maxTokens = options.maxTokens;
      // Set AFTER gameGenOptions (its suppressModelParameters branch drops
      // unknown overrides). Providers under that policy may STILL drop
      // response_format at their own layer — for them the prompt + tolerant
      // parser are the contract, which is also true of Anthropic and the
      // local sidecar by design. The FLAT json_schema form is the universal
      // donor shape: the OpenAI chat-completions normalizer re-nests it, the
      // Responses path consumes it as-is, and Google reads `.schema` first.
      options.responseFormat = input.schema
        ? { type: "json_schema", name: input.schemaName, schema: input.schema, strict: input.strictSchema }
        : { type: "json_object" };

      const debugLogsEnabled = input.debugMode || isDebugAgentsEnabled() || logger.isLevelEnabled("debug");
      const debugLog = (message: string, ...args: unknown[]) => {
        logDebugOverride(input.debugMode || isDebugAgentsEnabled(), message, ...args);
      };
      if (debugLogsEnabled) {
        debugLog(
          "[debug/game/experience-generation] chatId=%s model=%s gameType=%s maxTokens=%d strict=%s responseFormat=%s",
          chatId,
          conn.model ?? "",
          gameType,
          maxTokens,
          input.strictSchema,
          JSON.stringify(options.responseFormat),
        );
      }

      // Worst case THREE upstream calls per request: attempt 1 buffered, an
      // empty-buffered streamed rescue (attempt 1 only), and one repair
      // round-trip. The rate-limit class is sized with that fan-out in mind.
      const runAttempt = async (attemptMessages: ChatMessage[], allowStreamedRescue: boolean) => {
        if (debugLogsEnabled) {
          for (const message of attemptMessages) {
            debugLog("[debug/game/experience-generation] %s message:\n%s", message.role, message.content);
          }
        }
        const result = await runGameChatComplete(provider, attemptMessages, options, "Experience generation");
        let extraction = extractLeadingThinkingBlocks(
          result.content || "",
          gameGenerationParameters?.customThinkingTags,
        );
        let raw = extraction.content;
        let finishReason: string | null = result.finishReason ?? null;
        if (!raw.trim() && allowStreamedRescue) {
          // Some provider/model combos return empty content on the buffered
          // path (scene-wrap precedent). The streamed collection has no
          // reliable finish reason — the discarded buffered one must not be
          // allowed to condemn a complete streamed reply as truncated.
          logger.warn("[game/experience-generation] Empty buffered response, retrying with streamed collection");
          const streamed = await runGameChatStream(
            provider,
            attemptMessages,
            options,
            "Experience generation streamed retry",
          );
          extraction = extractLeadingThinkingBlocks(streamed, gameGenerationParameters?.customThinkingTags);
          raw = extraction.content;
          finishReason = null;
        }
        if (debugLogsEnabled) {
          debugLog(
            "[debug/game/experience-generation] raw response (%d chars, finishReason=%s):\n%s",
            raw.length,
            finishReason ?? "null",
            raw,
          );
        }
        return { raw, finishReason };
      };

      // Honor deliberately small package/connection caps; reject only context-induced collapse.
      const minimumOutputTokens = Math.min(EXPERIENCE_GENERATION_MIN_OUTPUT_TOKENS, maxTokens);
      let attemptMessages = baseMessages;
      let lastRaw = "";
      let lastFinishReason: string | null = null;
      for (let attempt = 1; attempt <= 2; attempt++) {
        const fit = fitMessagesToModelAccessContext({
          messages: attemptMessages,
          policy: modelAccessPolicy,
          maxTokens: options.maxTokens,
          responseFormat: options.responseFormat,
        });
        // This one-shot prompt has no disposable history. Dropping its system
        // tail would silently discard lore the player explicitly selected.
        const availableOutputTokens: number = fit.maxTokens ?? options.maxTokens ?? maxTokens;
        if (fit.trimmed || availableOutputTokens < minimumOutputTokens) {
          return new GameRouteRefusal(422, {
            code: "context_limit",
            truncated: false,
            error:
              availableOutputTokens < minimumOutputTokens
                ? `The world-generation selection leaves only ${availableOutputTokens} tokens for the answer; at least ${minimumOutputTokens} are needed. Choose a larger-context connection, fewer lore entries, or shorter instructions.`
                : lorebookSelectionRequested
                  ? "The selected lorebook entries and world-generation instructions exceed this connection's context window. Choose a larger-context connection, fewer lore entries, or shorter instructions."
                  : "The world-generation instructions exceed this connection's context window. Choose a larger-context connection or shorten the instructions.",
            estimatedInputTokens: fit.estimatedTokensBefore,
            inputBudget: fit.inputBudget,
            availableOutputTokens,
            minimumOutputTokens,
          });
        }
        options.maxTokens = availableOutputTokens;
        debugLog(
          "[debug/game/experience-generation] attempt=%d fittedMaxTokens=%d inputTokens=%d",
          attempt,
          availableOutputTokens,
          fit.estimatedTokensBefore,
        );
        let raw: string;
        let finishReason: string | null;
        try {
          ({ raw, finishReason } = await runAttempt(attemptMessages, attempt === 1));
        } catch (error) {
          // A provider rejection (strict-schema refusal, 4xx, network) is a
          // degradation case for the package, not a server fault — but a
          // client abort/timeout stays a plain error.
          if (signal.aborted) throw error;
          const message = error instanceof Error ? error.message : String(error);
          logger.warn(error, "[game/experience-generation] Provider call failed: %s", message);
          return new GameRouteRefusal(422, {
            error: `The model provider rejected the request: ${message}`,
            code: "provider_error",
            truncated: false,
          });
        }
        lastRaw = raw;
        lastFinishReason = finishReason;
        // The authoritative cut signal is checked BEFORE the parse: the
        // tolerant parser happily repairs a cut-off reply by closing its
        // containers, which would hand the package a silently amputated
        // document as ok:true — and there is no host-side semantic validator
        // behind this route to catch that. The heuristic container scan is
        // only consulted when the parse fails, so its rare false positives
        // on unusual-but-complete output cannot 422 a parseable reply.
        if (finishReason === "length") {
          return new GameRouteRefusal(422, {
            error:
              "The model's JSON was cut off before it finished. Choose a larger-context connection, reduce the selected content, or increase the output limit if the context has room.",
            truncated: true,
            raw: raw.slice(0, 20_000),
            finishReason,
          });
        }
        try {
          const data = parseJSON(raw);
          // PROTOCOL — the lorebook key is a PRESENCE contract, not a content
          // one: it is on every reply to a request that carried a non-empty
          // lorebookEntryIds, and off every reply to one that did not. Key
          // present means THIS ENGINE ANSWERED THE SELECTION. Key absent means
          // this Engine predates the feature, and means nothing else.
          //
          // A selection where nothing survived therefore answers
          // { includedEntries: 0, skippedEntries: [...] } instead of going quiet.
          // Emitting only when something survived made those two cases the same
          // bytes on the wire, and the package half reads that shape as "every id
          // was refused" — a console warning plus a line stored with the seal
          // forever, on an Engine that had simply never been asked.
          //
          // skippedEntries is whatever skip records the gates happened to
          // produce, and is NOT a census of the refusals: it is the Engine's own
          // budget diagnostic (which is why a package reads it rather than
          // computing a second count that would disagree), and every gate that
          // runs BEFORE the budget leaves no record behind — a disabled entry, a
          // book storage refuses, an id that no longer exists. Those are visible
          // only as absence from includedEntries. includedEntries is the number
          // that always holds, and included + skipped is the whole selection only
          // when the budget was the only thing that bound.
          return lorebookSelectionRequested
            ? {
                ok: true,
                data,
                lorebook: {
                  includedEntries: lorebookIncludedEntries,
                  skippedEntries: lorebookSkippedEntries.map((entry) => ({
                    id: entry.id,
                    name: entry.name,
                    lorebookName: entry.lorebookName,
                    estimatedTokens: entry.estimatedTokens,
                    blockedBy: entry.blockedBy,
                  })),
                },
              }
            : { ok: true, data };
        } catch {
          if (isLikelyTruncatedJsonResponse(raw, finishReason ?? undefined)) {
            return new GameRouteRefusal(422, {
              error:
                "The model's JSON was cut off before it finished. Choose a larger-context connection, reduce the selected content, or increase the output limit if the context has room.",
              truncated: true,
              raw: raw.slice(0, 20_000),
              finishReason,
            });
          }
          if (attempt === 1) {
            // Repair round-trip: showing the model its own bad output plus a
            // correction converges far better than a blind re-run.
            attemptMessages = [
              ...baseMessages,
              { role: "assistant", content: raw.slice(0, 4_000) },
              {
                role: "user",
                content:
                  "That response was not the requested JSON. Reply again with ONLY the corrected JSON object — no prose, no fences.",
              },
            ];
          }
        }
      }
      // The package degrades to its own defaults; hand it the raw text so it
      // can log or salvage, never a hand-repair dialog (this is not a wizard).
      return new GameRouteRefusal(422, {
        error: "The model did not return parseable JSON",
        truncated: false,
        raw: lastRaw.slice(0, 20_000),
        finishReason: lastFinishReason,
      });
    } finally {
      release();
    }
  };

  return { generateExperience };
}
