// Game: the party's turn (#10605): what the party members say and do after the GM's narration.
import { z } from "zod";
import {
  normalizeCharacterLookupName,
  gameRoutePartyTurnSchema,
  type GameSetupConfig,
  type GameNpc,
  TTS_SETTINGS_KEY,
  type PartyArc,
  extractLeadingThinkingBlocks,
  readReputationTags,
  stripReputationTags,
  gameBondBook,
  gameBondsAfterReplies,
} from "@marinara-engine/shared";
import {
  type ResponseAbortSignal,
  resolveConnection,
  resolveStoredGameGenerationParameters,
  createGameMainProvider,
  runGameChatComplete,
  gameGenOptions,
} from "./game-generation-runtime.js";
import { createChatsStorage } from "../storage/chats.storage.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { parseMeta, mirrorGameMessageToDiscord } from "./game-chat-records.js";
import { getStoredPartyCharacterIds, buildPartyNpcId } from "./game-party-roster.js";
import { isPartyNpcId } from "../generation/game-party-utils.js";
import { buildPartySystemPrompt } from "./party-prompts.js";
import { gameTtsEmotionIndicatorsEnabled } from "../tts-emotion-guidance.js";
import { createAppSettingsStorage } from "../storage/app-settings.storage.js";
import { listPartySprites } from "./sprite.service.js";
import type { ChatMessage } from "../llm/base-provider.js";
import { getChatGenerationTimeoutMs, isDebugAgentsEnabled } from "../../config/runtime-config.js";
import { logger, logDebugOverride } from "../../lib/logger.js";
import { describeSkippedReputation, gamePartyNames, processReputationActions } from "./reputation.service.js";
import type { DB } from "../../db/connection.js";

export function createPartyTurn(db: DB) {
  const runPartyTurn = async (input: z.infer<typeof gameRoutePartyTurnSchema>, abortSignal: ResponseAbortSignal) => {
    const chats = createChatsStorage(db);
    const connections = createConnectionsStorage(db);
    const chars = createCharactersStorage(db);

    const chat = await chats.getById(input.chatId);
    if (!chat) throw new Error("Chat not found");

    const meta = parseMeta(chat.metadata);
    const setupConfig = meta.gameSetupConfig as GameSetupConfig | null;
    if (!setupConfig) throw new Error("No game setup config found");

    const gameActiveState = (meta.gameActiveState as string) || "exploration";
    let chatCharacterIds: string[] = [];
    try {
      chatCharacterIds =
        typeof chat.characterIds === "string"
          ? ((JSON.parse(chat.characterIds) as string[]) ?? [])
          : ((chat.characterIds as string[]) ?? []);
    } catch {
      chatCharacterIds = [];
    }
    const partyCharIds = getStoredPartyCharacterIds(meta, setupConfig, chatCharacterIds);

    // Resolve connection: explicit override → GM connection
    const { conn, baseUrl, defaultGenerationParameters } = await resolveConnection(
      connections,
      input.connectionId,
      chat,
    );
    const gameGenerationParameters = resolveStoredGameGenerationParameters(meta, defaultGenerationParameters);

    const partyCards: Array<{ name: string; card: string }> = [];
    const partyIdNamePairs: Array<{ id: string; name: string }> = [];
    const gameNpcs = (meta.gameNpcs as GameNpc[]) ?? [];
    const gameCharCards = (meta.gameCharacterCards as Array<Record<string, unknown>>) ?? [];
    const gameCardByName = new Map<string, Record<string, unknown>>();
    for (const gc of gameCharCards) {
      if (typeof gc.name === "string" && gc.name.trim()) {
        gameCardByName.set(normalizeCharacterLookupName(gc.name), gc);
      }
    }
    for (const charId of partyCharIds) {
      try {
        const charRow = await chars.getById(charId, input.chatId);
        if (!charRow) continue;
        const charData = typeof charRow.data === "string" ? JSON.parse(charRow.data) : charRow.data;
        const description = typeof charData.description === "string" ? charData.description : "";
        const card = [
          `Name: ${charData.name}`,
          description ? `Description: ${description}` : null,
          charData.personality ? `Personality: ${charData.personality}` : null,
          charData.extensions?.backstory || charData.backstory
            ? `Backstory: ${charData.extensions?.backstory || charData.backstory}`
            : null,
          charData.extensions?.appearance || charData.appearance
            ? `Appearance: ${charData.extensions?.appearance || charData.appearance}`
            : null,
        ];

        const gameCard = gameCardByName.get(normalizeCharacterLookupName(String(charData.name || "")));
        if (gameCard) {
          if (typeof gameCard.class === "string" && gameCard.class.trim()) {
            card.push(`Class: ${gameCard.class}`);
          }
          if (Array.isArray(gameCard.abilities) && gameCard.abilities.length > 0) {
            card.push(`Abilities: ${gameCard.abilities.join(", ")}`);
          }
          if (Array.isArray(gameCard.strengths) && gameCard.strengths.length > 0) {
            card.push(`Strengths: ${gameCard.strengths.join(", ")}`);
          }
          if (Array.isArray(gameCard.weaknesses) && gameCard.weaknesses.length > 0) {
            card.push(`Weaknesses: ${gameCard.weaknesses.join(", ")}`);
          }
          const extra = gameCard.extra as Record<string, unknown> | undefined;
          if (extra) {
            for (const [key, value] of Object.entries(extra)) {
              if (value === null || value === undefined || value === "") continue;
              card.push(`${key}: ${String(value)}`);
            }
          }
        }

        const resolvedCard = card.filter(Boolean).join("\n");
        partyCards.push({ name: charData.name, card: resolvedCard });
        partyIdNamePairs.push({ id: charId, name: charData.name });
      } catch {
        /* skip unresolvable characters */
      }
    }

    for (const npcId of partyCharIds) {
      if (!isPartyNpcId(npcId)) continue;
      const npc = gameNpcs.find((candidate) => buildPartyNpcId(candidate.name) === npcId);
      if (!npc) continue;
      const card = [
        `Name: ${npc.name}`,
        "Source: Tracked NPC companion, not a character-library card",
        npc.description ? `Description: ${npc.description}` : null,
        npc.location ? `Last Known Location: ${npc.location}` : null,
        npc.notes?.length ? `Notes: ${npc.notes.join("; ")}` : null,
      ];

      const gameCard = gameCardByName.get(normalizeCharacterLookupName(npc.name));
      if (gameCard) {
        if (typeof gameCard.class === "string" && gameCard.class.trim()) {
          card.push(`Class: ${gameCard.class}`);
        }
        if (Array.isArray(gameCard.abilities) && gameCard.abilities.length > 0) {
          card.push(`Abilities: ${gameCard.abilities.join(", ")}`);
        }
        if (Array.isArray(gameCard.strengths) && gameCard.strengths.length > 0) {
          card.push(`Strengths: ${gameCard.strengths.join(", ")}`);
        }
        if (Array.isArray(gameCard.weaknesses) && gameCard.weaknesses.length > 0) {
          card.push(`Weaknesses: ${gameCard.weaknesses.join(", ")}`);
        }
        const extra = gameCard.extra as Record<string, unknown> | undefined;
        if (extra) {
          for (const [key, value] of Object.entries(extra)) {
            if (value === null || value === undefined || value === "") continue;
            card.push(`${key}: ${String(value)}`);
          }
        }
      }

      partyCards.push({ name: npc.name, card: card.filter(Boolean).join("\n") });
      partyIdNamePairs.push({ id: npcId, name: npc.name });
    }

    if (partyCards.length === 0) {
      return { raw: "" };
    }

    let playerName = "Player";
    if (setupConfig.personaId) {
      try {
        const persona = (await chars.getPersona(setupConfig.personaId, input.chatId))?.data;
        if (persona) {
          playerName = persona.name || "Player";
        }
      } catch {
        /* ignore */
      }
    }
    let systemPrompt = buildPartySystemPrompt({
      ttsEmotionIndicatorsEnabled: gameTtsEmotionIndicatorsEnabled(
        await createAppSettingsStorage(db).get(TTS_SETTINGS_KEY),
      ),
      partyCards,
      playerName,
      gameActiveState,
      partyArcs: (meta.gamePartyArcs as PartyArc[]) || undefined,
      characterSprites: await listPartySprites(partyIdNamePairs),
    });

    const userPrompt = [
      `<gm_narration>`,
      input.narration,
      `</gm_narration>`,
      input.playerAction ? `\n<player_action>\n${input.playerAction}\n</player_action>` : "",
      `\nNow write the party's reactions using the [Name] [type] [expression]: format.`,
    ]
      .filter(Boolean)
      .join("\n");

    const messages: ChatMessage[] = [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ];

    const provider = await createGameMainProvider(connections, conn, baseUrl);
    const partyTurnAbortSignal = abortSignal(getChatGenerationTimeoutMs(), "Game party turn");
    const result = await runGameChatComplete(
      provider,
      messages,
      gameGenOptions(
        conn.model ?? "",
        {
          maxTokens: 8192,
          signal: partyTurnAbortSignal,
        },
        gameGenerationParameters,
        conn.provider,
      ),
      "Game party turn",
    );
    const partyTurnExtraction = extractLeadingThinkingBlocks(
      result.content || "",
      gameGenerationParameters?.customThinkingTags,
    );
    const raw = partyTurnExtraction.content;
    const requestDebug = input.debugMode === true;
    const debugOverrideEnabled = requestDebug || isDebugAgentsEnabled();
    const debugLogsEnabled = debugOverrideEnabled || logger.isLevelEnabled("debug");
    const debugLog = (message: string, ...args: any[]) => {
      logDebugOverride(debugOverrideEnabled, message, ...args);
    };
    if (partyTurnExtraction.thinking) {
      debugLog(
        "[game/party-turn] Thinking tokens (%d chars):\n%s",
        partyTurnExtraction.thinking.length,
        partyTurnExtraction.thinking,
      );
    }
    if (debugLogsEnabled) {
      debugLog("[party-turn/raw] chatId=%s model=%s chars=%d\n%s", input.chatId, conn.model ?? "", raw.length, raw);
    }

    const repActions = readReputationTags(raw).map((tag) => ({
      npcId: tag.id ?? tag.npcName,
      npcName: tag.npcName,
      action: tag.action,
      impact: tag.impact,
      reason: tag.reason,
    }));
    if (repActions.length > 0) {
      try {
        const currentNpcs = (meta.gameNpcs as GameNpc[]) ?? [];
        const { npcs: updatedNpcs, skipped } = processReputationActions(currentNpcs, repActions, {
          excludedNames: gamePartyNames(meta),
        });
        if (skipped.length) logger.info(`[party-turn] Tags that changed nobody: ${describeSkippedReputation(skipped)}`);
        // Re-read metadata to avoid clobbering concurrent scene asset updates
        const freshChat = await chats.getById(input.chatId);
        const freshMeta = freshChat ? parseMeta(freshChat.metadata) : meta;
        await chats.updateMetadata(input.chatId, { ...freshMeta, gameNpcs: updatedNpcs });
        logger.info(`[party-turn] Applied ${repActions.length} reputation change(s)`);
      } catch (err) {
        logger.warn(err, "[party-turn] Failed to apply reputation");
      }
    }

    // Bonds a party turn tells (a party turn's reply is never read again for its tags, so they are kept here).
    if (/\[bond:/i.test(raw)) {
      try {
        const freshChat = await chats.getById(input.chatId);
        const freshMeta = freshChat ? parseMeta(freshChat.metadata) : meta;
        const names = [...gamePartyNames(freshMeta), ...(playerName && playerName !== "Player" ? [playerName] : [])];
        const before = gameBondBook(freshMeta);
        const after = gameBondsAfterReplies(before, [raw], names);
        if (JSON.stringify(after) !== JSON.stringify(before)) {
          await chats.updateMetadata(input.chatId, { ...freshMeta, gameBonds: after });
          logger.info(`[party-turn] Applied bond change(s)`);
        }
      } catch (err) {
        logger.warn(err, "[party-turn] Failed to apply bonds");
      }
    }

    const cleanRaw = stripReputationTags(raw)
      .replace(/\[bond:[^[\]]*\]/gi, "")
      .trim();

    const partyMsg = await chats.createMessage({
      chatId: input.chatId,
      role: "assistant",
      characterId: null,
      content: `[party-turn]\n${cleanRaw}`,
    });
    if (partyMsg?.id && partyTurnExtraction.thinking) {
      await chats.updateMessageExtra(partyMsg.id, { thinking: partyTurnExtraction.thinking });
    }
    mirrorGameMessageToDiscord(meta, cleanRaw, "Party");

    return { raw: cleanRaw };
  };

  return { runPartyTurn };
}
