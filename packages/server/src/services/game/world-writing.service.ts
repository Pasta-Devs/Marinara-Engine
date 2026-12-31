// Game: the world wizard's model calls (#10605): a setting kit, a world's brief and the places the player's lore
// states. Nothing is stored; each answer goes back to the wizard.
import {
  type ResponseAbortSignal,
  resolveConnection,
  mergeStoredGenerationParameters,
  createGameMainProvider,
  gameGenOptions,
  runGameChatComplete,
  GAME_SETUP_DEFAULT_OUTPUT_TOKENS,
} from "./game-generation-runtime.js";
import { logDebugOverride, logger } from "../../lib/logger.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import type { ChatMessage, ChatOptions, ChatCompletionResult } from "../llm/base-provider.js";
import { clampGenerationMaxOutputTokens } from "../generation/output-token-limits.js";
import { getChatGenerationTimeoutMs } from "../../config/runtime-config.js";
import { formatInitialGameGmConnectionError } from "./initial-game-setup.js";
import {
  extractLeadingThinkingBlocks,
  gameRouteWorldKitWriteSchema,
  gameRouteWorldBriefWriteSchema,
  gameRouteWorldCanonReadSchema,
} from "@marinara-engine/shared";
import { parseJSON } from "./game-chat-records.js";
import { z } from "zod";
import { buildWorldKitWritingPrompt, readWrittenWorldKit, worldKitRepairPrompt } from "./world-kit-writer.js";
import { GameRouteRefusal } from "./game-request-results.js";
import {
  buildWorldBriefPrompt,
  readWrittenWorldBrief,
  worldBriefRepairPrompt,
  loreBatches,
  buildWorldCanonPrompt,
  mergeWorldCanon,
} from "./world-brief-writer.js";
import { createLorebooksStorage } from "../storage/lorebooks.storage.js";
import { userMessageWithTexts } from "../generation/prompt-texts.js";
import type { DB } from "../../db/connection.js";

/** At most this many lore batches are read for one world; the wizard is told how many entries were left. */
const WORLD_CANON_MAX_BATCHES = 8;

export function createWorldWriting(db: DB) {
  /**
   * One worldgen model call (kits, briefs and canon): the prompt, the reply read as JSON and
   * checked, and, when it does not hold together, the reasons sent back once. A failed connection is
   * answered the way world setup answers it. The prompt and reply are logged in debug mode. A closed
   * request still stops the call: the wizard's drafts are saved nowhere.
   */
  const askWorldModel = async <T>(args: {
    abortSignal: ResponseAbortSignal;
    connectionId?: string;
    debugMode?: boolean;
    /** The route, for the log: "world-kit". */
    route: string;
    /** The watchdog's name for the call: "Setting kit". */
    title: string;
    /** `texts` are the parts of `user` that give way when the window is too small for all of it. */
    prompt: { system: string; user: string; texts?: string[] };
    notJson: string;
    read: (data: unknown) => { ok: true; value: T } | { ok: false; issues: string[] };
    repair: (issues: string[]) => string;
    /** Room for the reply; a brief with its name lists needs more than a kit. */
    maxTokens?: number;
    /** The game's own generation settings, over the connection's (`gameRouteWorldKitWriteSchema`). */
    generationParameters?: unknown;
  }): Promise<{ ok: true; value: T } | { ok: false; status: number; error?: string; issues: string[] }> => {
    const debugLog = (message: string, ...rest: any[]) => logDebugOverride(args.debugMode === true, message, ...rest);
    const connections = createConnectionsStorage(db);
    const {
      conn,
      baseUrl,
      defaultGenerationParameters: connectionParameters,
    } = await resolveConnection(connections, args.connectionId, null);
    // The setup's reasoning effort, not the connection's, as world setup itself sends it.
    const defaultGenerationParameters = mergeStoredGenerationParameters(
      connectionParameters,
      args.generationParameters,
    );
    const provider = await createGameMainProvider(connections, conn, baseUrl);
    const messages: ChatMessage[] = [
      { role: "system", content: args.prompt.system },
      userMessageWithTexts(args.prompt.user, args.prompt.texts ?? []),
    ];
    const overrides: Partial<ChatOptions> = {
      temperature: 0.7,
      maxTokens: clampGenerationMaxOutputTokens({
        provider: conn.provider,
        model: conn.model,
        maxTokens: args.maxTokens ?? 8192,
        maxTokensOverride: conn.maxTokensOverride,
      }),
      signal: args.abortSignal(getChatGenerationTimeoutMs(), args.title),
    };
    if (!defaultGenerationParameters?.reasoningEffort) {
      overrides.reasoningEffort = undefined;
      overrides.enableThinking = false;
    }
    const options = gameGenOptions(conn.model, overrides, defaultGenerationParameters, conn.provider);
    let issues: string[] = [];
    for (let attempt = 1; attempt <= 2; attempt++) {
      for (const message of messages) {
        debugLog(`[game/${args.route}] [%s] (%d chars):\n%s`, message.role, message.content.length, message.content);
      }
      let result: ChatCompletionResult;
      try {
        result = await runGameChatComplete(
          provider,
          messages,
          options,
          attempt === 1 ? args.title : `${args.title} retry`,
        );
      } catch (error) {
        const failure = formatInitialGameGmConnectionError(error);
        logger.warn(error, "[game/%s] GM connection failed", args.route);
        return { ok: false, status: failure.statusCode, error: failure.message, issues: [] };
      }
      const text = extractLeadingThinkingBlocks(
        result.content ?? "",
        defaultGenerationParameters?.customThinkingTags,
      ).content;
      debugLog(`[game/${args.route}] Response (%d chars):\n%s`, text.length, text);
      let data: unknown = null;
      try {
        data = parseJSON(text);
      } catch {
        /* refused below */
      }
      const read = data === null ? { ok: false as const, issues: [args.notJson] } : args.read(data);
      if (read.ok) return read;
      issues = read.issues;
      logger.warn("[game/%s] Refused on attempt %d: %s", args.route, attempt, issues.join("; "));
      messages.push({ role: "assistant", content: text }, { role: "user", content: args.repair(issues) });
    }
    return { ok: false, status: 422, issues };
  };

  // The model writes a setting kit from the player's own setting. Nothing is stored:
  // the kit goes back to the wizard, where the player can change any word before the game starts.
  // A kit that does not hold together is sent back once with the reasons, then refused with them.
  const writeWorldKit = async (
    input: z.infer<typeof gameRouteWorldKitWriteSchema>,
    abortSignal: ResponseAbortSignal,
  ) => {
    const written = await askWorldModel({
      abortSignal,
      connectionId: input.connectionId,
      debugMode: input.debugMode,
      generationParameters: input.generationParameters,
      route: "world-kit",
      title: "Setting kit",
      prompt: buildWorldKitWritingPrompt(input),
      notJson: "kit: The reply was not JSON",
      read: (data) => {
        const read = readWrittenWorldKit(data);
        return read.ok ? { ok: true, value: read.kit } : read;
      },
      repair: worldKitRepairPrompt,
    });
    if (written.ok) return { kit: written.value };
    return new GameRouteRefusal(written.status, {
      error: written.error ?? "The model could not write a valid setting kit.",
      issues: written.issues,
    });
  };

  // The model writes a world's brief: what exists, in the kit's words, around the
  // places read from the player's lore, which it keeps exactly. Nothing is stored here either: the
  // wizard previews the compiled world and the brief is stored with the game.
  const writeWorldBrief = async (
    input: z.infer<typeof gameRouteWorldBriefWriteSchema>,
    abortSignal: ResponseAbortSignal,
  ) => {
    const canon = input.canon ?? [];
    const canonEvents = input.canonEvents ?? [];
    const written = await askWorldModel({
      abortSignal,
      connectionId: input.connectionId,
      debugMode: input.debugMode,
      generationParameters: input.generationParameters,
      route: "world-brief",
      title: "World brief",
      maxTokens: GAME_SETUP_DEFAULT_OUTPUT_TOKENS,
      prompt: buildWorldBriefPrompt({ ...input, canon, canonEvents, strict: input.grounding === "strict" }),
      notJson: "brief: The reply was not JSON",
      read: (data) => {
        const read = readWrittenWorldBrief(input.kit, data, canon, canonEvents, input.canonEnvironments ?? []);
        return read.ok ? { ok: true, value: { brief: read.brief, repairs: read.repairs } } : read;
      },
      repair: worldBriefRepairPrompt,
    });
    if (written.ok) return written.value;
    return new GameRouteRefusal(written.status, {
      error: written.error ?? "The model could not write a valid world brief.",
      issues: written.issues,
    });
  };

  // The places the player's lore states, read in batches and each linked to the entries
  // that state it. The lorebooks are only read, never changed.
  const readWorldCanon = async (
    input: z.infer<typeof gameRouteWorldCanonReadSchema>,
    abortSignal: ResponseAbortSignal,
  ) => {
    const wanted = input.entryIds ? new Set(input.entryIds) : null;
    const lorebooks = createLorebooksStorage(db);
    // Only what play would read: an off lorebook, folder or entry states nothing, and agent lore reads as the active
    // swipes read it (#9999).
    const rows = (await lorebooks.withActiveSwipes(
      await lorebooks.listEntriesByLorebooks(input.lorebookIds),
    )) as unknown as Array<{
      id: string;
      name?: string | null;
      content?: string | null;
    }>;
    const eligible = new Set(
      (
        await lorebooks.listEligibleEntriesByIds(
          rows.map((entry) => entry.id),
          { unlimited: true },
        )
      ).map((entry) => entry.id),
    );
    const entries = rows
      .filter((entry) => eligible.has(entry.id) && (!wanted || wanted.has(entry.id)) && (entry.content ?? "").trim())
      .map((entry) => ({ id: entry.id, name: entry.name ?? "", content: entry.content ?? "" }));
    if (entries.length === 0) {
      return new GameRouteRefusal(400, { error: "These lorebooks have no entries to read.", issues: [] });
    }
    const batches = loreBatches(entries).slice(0, WORLD_CANON_MAX_BATCHES);
    const read: unknown[] = [];
    for (const [index, batch] of batches.entries()) {
      const answer = await askWorldModel({
        abortSignal,
        connectionId: input.connectionId,
        debugMode: input.debugMode,
        generationParameters: input.generationParameters,
        route: "world-canon",
        title: `Lore reading ${index + 1}`,
        prompt: buildWorldCanonPrompt(input.kit, batch),
        notJson: "places: The reply was not JSON",
        read: (data) =>
          data && typeof data === "object" && Array.isArray((data as { places?: unknown }).places)
            ? { ok: true, value: data }
            : { ok: false, issues: ['places: Return {"places": [...]}'] },
        repair: worldBriefRepairPrompt,
      });
      if (!answer.ok) {
        return new GameRouteRefusal(answer.status, {
          error: answer.error ?? "The model could not read the lore's places.",
          issues: answer.issues,
        });
      }
      read.push(answer.value);
    }
    const merged = mergeWorldCanon(input.kit, read, new Set(batches.flat().map((entry) => entry.id)));
    return {
      ...merged,
      entriesRead: batches.flat().length,
      entriesLeft: entries.length - batches.flat().length,
    };
  };

  return { writeWorldKit, writeWorldBrief, readWorldCanon };
}
