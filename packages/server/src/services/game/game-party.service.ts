// Game: changes to a game's party (#10605): a character sheet redrawn, a recruit or a removal, a room player joining
// an MRPG game under way, and a Legacy game's upgrade to Classic classes.
import { z } from "zod";
import {
  gameRouteRegenerateCharacterSheetSchema,
  type GameSetupConfig,
  readPersonaFields,
  type GameNpc,
  extractLeadingThinkingBlocks,
  gameCardTemperament,
  gameRouteMarinaraJoinBodySchema,
  type MarinaraArchetype,
  normalizeGameInventoryStacks,
  gameRouteMarinaraUpgradeLegacyBodySchema,
  gameRouteRecruitPartyMemberSchema,
  storyPerson,
  experienceDressedNpc,
  worldPersonNpc,
  copyRulesetSheetForGame,
  readMarinaraStatAmounts,
  createMarinaraJoinerProgression,
  partyTemperamentFallback,
  type MarinaraPartyTemperament,
  gameRouteRemovePartyMemberSchema,
} from "@marinara-engine/shared";
import {
  type ResponseAbortSignal,
  resolveConnection,
  resolveStoredGameGenerationParameters,
  resolveGameModelAccessPolicy,
  gameGenOptions,
  createGameMainProvider,
  runGameChatComplete,
} from "./game-generation-runtime.js";
import { createChatsStorage } from "../storage/chats.storage.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { createGameStateStorage } from "../storage/game-state.storage.js";
import {
  parseMeta,
  parseChatCharacterIds,
  applyGameSegmentEditsForPrompt,
  isSessionConclusionMessage,
  parseJSON,
} from "./game-chat-records.js";
import { currentRoomGeneration } from "../multiplayer/generation-policy.js";
import {
  buildRecruitCharacterSourceCard,
  getStoredPartyCharacterIds,
  extractRecruitCharacterRpgStats,
  buildPartyNpcId,
  findGameNpcByName,
  buildNpcRecruitCharacterSourceCard,
  findExistingGameCharacterCardIndex,
  gameCardsForPrompt,
  characterNamesLikelyMatch,
  normalizeGeneratedGameCharacterCard,
  hasGeneratedGameCharacterCardContent,
  recruitPartyCopy,
  buildFallbackTrackedGameNpc,
  buildNpcPartyCard,
  mergeRecruitIntoGameMetadata,
  removeMemberFromGameMetadata,
} from "./game-party-roster.js";
import { isPartyNpcId } from "../generation/game-party-utils.js";
import { buildPartyRecruitCardPrompt } from "./gm-prompts.js";
import type { ChatMessage } from "../llm/base-provider.js";
import { stripGmCommandTags } from "./segment-edits.js";
import { getChatGenerationTimeoutMs, isDebugAgentsEnabled } from "../../config/runtime-config.js";
import { fitMessagesToModelAccessContext } from "../generation/model-access-policy.js";
import { logger, logDebugOverride } from "../../lib/logger.js";
import { withCardTemperament } from "./party-temperament.service.js";
import { GameRouteRefusal } from "./game-request-results.js";
import { assertRoomGameOperation } from "../multiplayer/game-runtime.js";
import {
  marinaraCardClassicByName as legacyUpgradeClassicPicks,
  marinaraJoinPatch,
  partyLibraryDescriptions,
} from "./marinara-card-classic.service.js";
import { normalizeCharacterLookupName } from "./name-normalization.js";
import {
  marinaraLegacyGearOffers,
  marinaraLegacyUpgradeBlock,
  marinaraLegacyNeedsTemperament,
  marinaraLegacyTemperamentPrompt,
  readMarinaraLegacyTemperaments,
  applyMarinaraLegacyUpgrade,
} from "./marinara-legacy-upgrade.service.js";
import { gamePlayerCardName } from "./skill-check-resolution.service.js";
import { selectSessionForNextStart } from "./session.service.js";
import { trimmedStringOrNull } from "../../utils/large-json.js";
import { commitGameInventoryChange } from "./game-inventory.service.js";
import {
  gameCompanions,
  gameCompanionNamed,
  companionSheetEnvelope,
  companionPartyLevel,
  companionNames,
} from "./experience-companions.service.js";
import { resolveGameRuleset, loadRulesetRegistry } from "./ruleset-registry.service.js";
import type { Journal } from "./journal.service.js";
import { buildFallbackGameCharacterCard } from "./game-party-cards.js";
import type { DB } from "../../db/connection.js";

export function createGameParty(db: DB) {
  // Generates a replacement draft only. The client keeps it local until the user saves the sheet.
  const regenerateCharacterSheet = async (
    input: z.infer<typeof gameRouteRegenerateCharacterSheetSchema>,
    abortSignal: ResponseAbortSignal,
  ) => {
    const chats = createChatsStorage(db);
    const characters = createCharactersStorage(db);
    const connections = createConnectionsStorage(db);
    const stateStore = createGameStateStorage(db);

    const chat = await chats.getById(input.chatId);
    if (!chat) throw new Error("Chat not found");
    if ((chat.mode as string) !== "game") {
      throw new Error("Character sheets can only be regenerated in game mode");
    }

    const meta = parseMeta(chat.metadata);
    const setupConfig = meta.gameSetupConfig as GameSetupConfig | null;
    if (!setupConfig) throw new Error("No game setup config found");

    const requestedName = input.characterName.trim();
    const currentCards = Array.isArray(meta.gameCharacterCards)
      ? (meta.gameCharacterCards as Array<Record<string, unknown>>)
      : [];
    let targetName = requestedName;
    let targetCharacterCard = "";
    let sourceRpgStats: unknown;

    if (input.characterId.startsWith("persona:")) {
      const embeddedPersonaId = input.characterId.slice("persona:".length);
      const personaId =
        (embeddedPersonaId && !["active", "default"].includes(embeddedPersonaId) ? embeddedPersonaId : null) ??
        chat.personaId ??
        setupConfig.personaId ??
        null;
      const persona = currentRoomGeneration()
        ? null
        : personaId
          ? await characters.getPersona(personaId, input.chatId).then((row) => (row ? readPersonaFields(row) : null))
          : null;
      if (persona) {
        targetName = persona.name?.trim() || requestedName;
        targetCharacterCard = buildRecruitCharacterSourceCard({
          name: targetName,
          description: persona.description,
          personality: persona.personality,
          scenario: persona.scenario,
          backstory: persona.backstory,
          appearance: persona.appearance,
        });
        try {
          const statsData = persona.personaStats ?? null;
          if (statsData?.rpgStats?.enabled) {
            sourceRpgStats = statsData.rpgStats;
          }
        } catch {
          /* skip */
        }
      } else {
        targetCharacterCard = [
          `Name: ${targetName}`,
          setupConfig.playerGoals ? `Player goals: ${setupConfig.playerGoals}` : "",
          setupConfig.setting ? `Campaign setting: ${setupConfig.setting}` : "",
        ]
          .filter(Boolean)
          .join("\n");
      }
    } else {
      const chatCharacterIds = parseChatCharacterIds(chat.characterIds);
      const activePartyIds = new Set([
        ...getStoredPartyCharacterIds(meta, setupConfig, chatCharacterIds),
        ...chatCharacterIds,
      ]);
      if (!activePartyIds.has(input.characterId)) {
        throw new Error("The selected character is not in the active party");
      }

      const character = await characters.getById(input.characterId, input.chatId);
      if (character) {
        const data = (typeof character.data === "string" ? JSON.parse(character.data) : character.data) as Record<
          string,
          any
        >;
        targetName = typeof data.name === "string" && data.name.trim() ? data.name.trim() : requestedName;
        targetCharacterCard = buildRecruitCharacterSourceCard(data);
        sourceRpgStats = extractRecruitCharacterRpgStats(data);
      } else {
        const gameNpcs = Array.isArray(meta.gameNpcs) ? (meta.gameNpcs as GameNpc[]) : [];
        const npc =
          gameNpcs.find((candidate) => buildPartyNpcId(candidate.name) === input.characterId) ??
          findGameNpcByName(gameNpcs, requestedName);
        if (npc) {
          targetName = npc.name;
          targetCharacterCard = buildNpcRecruitCharacterSourceCard(npc);
        }
      }
    }

    const targetCardIndex = findExistingGameCharacterCardIndex(currentCards, targetName);
    const existingTargetCard = targetCardIndex >= 0 ? currentCards[targetCardIndex]! : null;
    if (!targetCharacterCard) {
      targetCharacterCard = existingTargetCard
        ? [
            `Name: ${targetName}`,
            `Current game sheet: ${JSON.stringify(gameCardsForPrompt([existingTargetCard])[0], null, 2)}`,
          ].join("\n")
        : `Name: ${targetName}`;
    }

    const gameNpcs = Array.isArray(meta.gameNpcs) ? (meta.gameNpcs as GameNpc[]) : [];
    const chatCharacterIds = parseChatCharacterIds(chat.characterIds);
    const partyIds = Array.from(
      new Set([...getStoredPartyCharacterIds(meta, setupConfig, chatCharacterIds), ...chatCharacterIds]),
    );
    const partyNames: string[] = [];
    for (const partyId of partyIds) {
      if (isPartyNpcId(partyId)) {
        const npc = gameNpcs.find((candidate) => buildPartyNpcId(candidate.name) === partyId);
        const card = currentCards.find(
          (candidate) => typeof candidate.name === "string" && buildPartyNpcId(candidate.name) === partyId,
        );
        const name = npc?.name ?? (typeof card?.name === "string" ? card.name.trim() : "");
        if (name) partyNames.push(name);
        continue;
      }
      const row = await characters.getById(partyId);
      if (!row) continue;
      try {
        const data = (typeof row.data === "string" ? JSON.parse(row.data) : row.data) as Record<string, unknown>;
        if (typeof data.name === "string" && data.name.trim()) partyNames.push(data.name.trim());
      } catch {
        // A malformed library card should not prevent regenerating a usable game sheet.
      }
    }
    if (!partyNames.some((name) => characterNamesLikelyMatch(name, targetName))) {
      partyNames.unshift(targetName);
    }
    const otherPartyCards =
      targetCardIndex >= 0 ? currentCards.filter((_, index) => index !== targetCardIndex) : currentCards;

    const latestState = await stateStore.getLatest(input.chatId);
    const previousSessionSummaries = Array.isArray(meta.gamePreviousSessionSummaries)
      ? meta.gamePreviousSessionSummaries
      : [];
    const systemPrompt = buildPartyRecruitCardPrompt({
      targetCharacterName: targetName,
      targetCharacterCard,
      currentPartyNames: Array.from(new Set(partyNames)),
      currentPartyCards:
        otherPartyCards.length > 0 ? JSON.stringify(gameCardsForPrompt(otherPartyCards), null, 2) : null,
      existingTargetCard: existingTargetCard
        ? JSON.stringify(gameCardsForPrompt([existingTargetCard])[0], null, 2)
        : null,
      worldOverview: (meta.gameWorldOverview as string) || null,
      storyArc: (meta.gameStoryArc as string) || null,
      plotTwists: Array.isArray(meta.gamePlotTwists) ? (meta.gamePlotTwists as string[]) : null,
      campaignHistory: previousSessionSummaries.length > 0 ? JSON.stringify(previousSessionSummaries, null, 2) : null,
      currentState: latestState ? JSON.stringify(latestState, null, 2) : null,
      language: setupConfig.language ?? null,
      purpose: "regenerate",
    });

    const historyMessages: ChatMessage[] = applyGameSegmentEditsForPrompt(
      await chats.listMessages(input.chatId),
      meta,
    ).flatMap((message) => {
      if (message.role === "system" || isSessionConclusionMessage(message.content)) return [];
      const content = stripGmCommandTags(message.content).trim();
      if (!content) return [];
      return [
        {
          role: message.role === "user" ? "user" : "assistant",
          content,
          contextKind: "history",
        } satisfies ChatMessage,
      ];
    });

    const { conn, baseUrl, defaultGenerationParameters } = await resolveConnection(
      connections,
      input.connectionId,
      chat,
    );
    const generationParameters = resolveStoredGameGenerationParameters(meta, defaultGenerationParameters);
    const modelAccessPolicy = resolveGameModelAccessPolicy({
      provider: conn.provider,
      model: conn.model,
      maxContext: conn.maxContext,
      parameters: generationParameters,
    });
    const requestOptions = gameGenOptions(
      conn.model,
      {
        temperature: 0.45,
        maxTokens: 1200,
        signal: abortSignal(getChatGenerationTimeoutMs(), "Game character sheet regeneration"),
        debugMode: input.debugMode || isDebugAgentsEnabled(),
      },
      generationParameters,
      conn.provider,
    );
    const regenerationMessages: ChatMessage[] = [
      { role: "system", content: systemPrompt, contextKind: "prompt" },
      ...historyMessages,
      {
        role: "user",
        content: `Regenerate only ${targetName}'s character sheet now. Return the JSON object and nothing else.`,
        contextKind: "prompt",
      },
    ];
    const fitted = fitMessagesToModelAccessContext({
      messages: regenerationMessages,
      policy: modelAccessPolicy,
      maxTokens: requestOptions.maxTokens,
    });

    const requestDebug = input.debugMode === true;
    const debugOverrideEnabled = requestDebug || isDebugAgentsEnabled();
    const debugLogsEnabled = debugOverrideEnabled || logger.isLevelEnabled("debug");
    const debugLog = (message: string, ...args: any[]) => {
      logDebugOverride(debugOverrideEnabled, message, ...args);
    };
    if (debugLogsEnabled) {
      debugLog(
        "[game/character-sheet/regenerate] Prompt for %s (%d messages, ~%d fitted tokens):\n%s",
        targetName,
        fitted.messages.length,
        fitted.estimatedTokensAfter,
        fitted.messages.map((message) => `[${message.role}] ${message.content}`).join("\n\n"),
      );
    }

    const provider = await createGameMainProvider(connections, conn, baseUrl);
    const result = await runGameChatComplete(
      provider,
      fitted.messages,
      { ...requestOptions, maxTokens: fitted.maxTokens ?? requestOptions.maxTokens },
      "Game character sheet regeneration",
    );
    const extraction = extractLeadingThinkingBlocks(result.content ?? "", generationParameters?.customThinkingTags);
    if (extraction.thinking) {
      debugLog(
        "[game/character-sheet/regenerate] Thinking tokens (%d chars):\n%s",
        extraction.thinking.length,
        extraction.thinking,
      );
    }
    if (debugLogsEnabled) {
      debugLog(
        "[game/character-sheet/regenerate] Raw response for %s (%d chars):\n%s",
        targetName,
        extraction.content.length,
        extraction.content,
      );
    }

    const parsed = parseJSON(extraction.content);
    const rawCard =
      parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : Array.isArray(parsed) && parsed[0] && typeof parsed[0] === "object"
          ? (parsed[0] as Record<string, unknown>)
          : null;
    if (!rawCard) throw new Error("The model did not return a character sheet JSON object");

    const regeneratedCard = {
      ...normalizeGeneratedGameCharacterCard(rawCard, targetName),
      name: targetName,
    };
    if (!hasGeneratedGameCharacterCardContent(regeneratedCard)) {
      throw new Error("The model returned an empty character sheet");
    }

    const preservedRpgStats =
      existingTargetCard?.rpgStats &&
      typeof existingTargetCard.rpgStats === "object" &&
      !Array.isArray(existingTargetCard.rpgStats)
        ? existingTargetCard.rpgStats
        : sourceRpgStats;
    // A sheet made again for its format keeps the temperament its character already has.
    const gameCard = withCardTemperament(
      {
        ...regeneratedCard,
        ...(preservedRpgStats ? { rpgStats: preservedRpgStats } : {}),
      },
      gameCardTemperament(existingTargetCard as Record<string, unknown> | null | undefined)
        ? undefined
        : rawCard.temperament,
      existingTargetCard as Record<string, unknown> | null | undefined,
    );

    logger.info("[game/character-sheet/regenerate] Generated draft sheet for %s in chat %s", targetName, input.chatId);
    return { characterName: targetName, gameCard };
  };

  // A room player who joins an MRPG game already under way is brought in by the Game Master
  // ([mrpg_join]): their character starts at the level it gives, with any growths and
  // stats off the norm. Only a character with no MRPG level yet: a returning player keeps the one they had.
  const joinMarinaraGame = async (input: z.infer<typeof gameRouteMarinaraJoinBodySchema>) => {
    const chats = createChatsStorage(db);
    const chat = await chats.getById(input.chatId);
    if (!chat) return new GameRouteRefusal(404, { error: "Chat not found" });
    assertRoomGameOperation(chat);
    const classicPicks = await legacyUpgradeClassicPicks(db, chat);
    let refusal: string | null = null;
    let joined: { name: string; level: number } | null = null;
    await chats.patchMetadata(input.chatId, (current) => {
      const result = marinaraJoinPatch(current, input, classicPicks.get(normalizeCharacterLookupName(input.name)));
      if (result.refusal !== undefined) {
        refusal = result.refusal;
        return {};
      }
      joined = result.joined;
      return result.patch;
    });
    if (refusal) return new GameRouteRefusal(409, { error: refusal });
    return { joined };
  };

  // What the Journal's upgrade card offers before the player confirms: the starting trees the party's
  // library cards picked (their Game Mode section), which come before a guess from the Legacy class,
  // and the MRPG piece offered for each Legacy weapon and armour they carry.
  const previewMarinaraLegacyUpgrade = async (chatId: string) => {
    const chat = await createChatsStorage(db).getById(chatId);
    if (!chat) return new GameRouteRefusal(404, { error: "Chat not found" });
    const meta = parseMeta(chat.metadata);
    const picks = await legacyUpgradeClassicPicks(db, chat);
    const trees: Record<string, MarinaraArchetype> = {};
    for (const [name, classic] of picks) if (classic.tree) trees[name] = classic.tree;
    const gear = marinaraLegacyGearOffers(
      meta,
      normalizeGameInventoryStacks(meta.gameInventory),
      await gamePlayerCardName(db, chatId, meta, chat.personaId),
    );
    return { trees, gear };
  };

  // A Legacy game's party moves to Classic classes: one class each, the secondary
  // tree from their temperament (read from their Description where the card has none), starting at the
  // top of that class. Their Legacy stats stay on their cards. Refused mid-fight.
  const upgradeMarinaraLegacy = async (
    input: z.infer<typeof gameRouteMarinaraUpgradeLegacyBodySchema>,
    abortSignal: ResponseAbortSignal,
  ) => {
    const chats = createChatsStorage(db);
    const connections = createConnectionsStorage(db);
    const chat = await chats.getById(input.chatId);
    if (!chat) return new GameRouteRefusal(404, { error: "Chat not found" });
    if ((chat.mode as string) !== "game") return new GameRouteRefusal(400, { error: "Only a game can be upgraded" });
    const meta = parseMeta(chat.metadata);
    const block = marinaraLegacyUpgradeBlock(meta);
    if (block) return new GameRouteRefusal(409, { error: block });
    // Only the session the next one starts from: an older session upgraded would be left behind when the
    // game carries on from its latest, which stays Legacy.
    const gameId = chat.groupId ?? trimmedStringOrNull(meta.gameId);
    if (gameId) {
      const next = selectSessionForNextStart(await chats.listByGroup(gameId), chat.id);
      if (next && next.id !== chat.id) {
        return new GameRouteRefusal(409, {
          error: "Upgrade from the game's latest session: this one is an older session.",
        });
      }
    }

    // Temperaments the cards don't have yet are read from the Descriptions, as a new card's would be.
    const needed = marinaraLegacyNeedsTemperament(meta);
    let read = new Map<string, import("@marinara-engine/shared").CombatPartyTemperament>();
    let readFailed = false;
    if (needed.length) {
      try {
        const descriptions = await partyLibraryDescriptions(db, chat);
        const prompt = marinaraLegacyTemperamentPrompt(needed, descriptions);
        const { conn, baseUrl, defaultGenerationParameters } = await resolveConnection(
          connections,
          input.connectionId,
          chat,
        );
        const generationParameters = resolveStoredGameGenerationParameters(meta, defaultGenerationParameters);
        const requestOptions = gameGenOptions(
          conn.model,
          {
            temperature: 0.2,
            maxTokens: 600,
            signal: abortSignal(getChatGenerationTimeoutMs(), "Classic upgrade temperaments"),
          },
          generationParameters,
          conn.provider,
        );
        const provider = await createGameMainProvider(connections, conn, baseUrl);
        const result = await runGameChatComplete(
          provider,
          [
            { role: "system", content: prompt.system, contextKind: "prompt" },
            { role: "user", content: prompt.user, contextKind: "prompt" },
          ],
          requestOptions,
          "Classic upgrade temperaments",
        );
        const extraction = extractLeadingThinkingBlocks(result.content ?? "", generationParameters?.customThinkingTags);
        read = readMarinaraLegacyTemperaments(parseJSON(extraction.content));
      } catch (error) {
        // A party member the model couldn't read gets the game's drawn temperament, and the player is told.
        readFailed = true;
        logger.warn(error, "[game/marinara/upgrade-legacy] Reading temperaments failed for chat %s", input.chatId);
      }
    }
    const classic = await legacyUpgradeClassicPicks(db, chat);
    const playerCard = await gamePlayerCardName(db, input.chatId, meta, chat.personaId);
    let outcome: ReturnType<typeof applyMarinaraLegacyUpgrade> | null = null;
    // The cards, the setup and the swapped gear are saved in one write, with the bags' own bookkeeping.
    await commitGameInventoryChange(db, input.chatId, (stacks, current) => {
      outcome = applyMarinaraLegacyUpgrade(current, {
        gameId: input.chatId,
        members: input.members,
        read,
        classic,
        at: new Date().toISOString(),
        gear: { stacks, playerCard, ...(input.gear ? { accepted: input.gear } : {}) },
      });
      if (!("patch" in outcome)) return { stacks, journal: [], value: null };
      return { stacks: outcome.stacks ?? stacks, journal: [], metadata: outcome.patch, value: null };
    });
    const done = outcome as ReturnType<typeof applyMarinaraLegacyUpgrade> | null;
    if (!done) return new GameRouteRefusal(500, { error: "The upgrade did not run" });
    if ("refusal" in done) return new GameRouteRefusal(409, { error: done.refusal });
    logger.info(
      "[game/marinara/upgrade-legacy] Upgraded %d party members in chat %s",
      done.upgraded.length,
      input.chatId,
    );
    return { upgraded: done.upgraded, ...(readFailed ? { temperamentReadFailed: true } : {}) };
  };

  // Adds a library character or tracked NPC to the active game party.
  const recruitPartyMember = async (
    input: z.infer<typeof gameRouteRecruitPartyMemberSchema>,
    abortSignal: ResponseAbortSignal,
  ) => {
    const chats = createChatsStorage(db);
    const chars = createCharactersStorage(db);
    const connections = createConnectionsStorage(db);
    const stateStore = createGameStateStorage(db);

    const chat = await chats.getById(input.chatId);
    if (!chat) throw new Error("Chat not found");
    if ((chat.mode as string) !== "game") throw new Error("Party recruitment is only available in game mode");

    const meta = parseMeta(chat.metadata);
    const setupConfig = meta.gameSetupConfig as GameSetupConfig | null;
    if (!setupConfig) throw new Error("No game setup config found");

    const requestedName = input.characterName.trim();
    const requestedLookup = normalizeCharacterLookupName(requestedName);
    const chatCharacterIds = parseChatCharacterIds(chat.characterIds);
    // The library plus the chat's own cards: a cast card moved to Personas is still recognised (#10015).
    const allCharacters = await chars.listIncluding(chatCharacterIds);
    const parsedCharacters = allCharacters.flatMap((row) => {
      try {
        const data = (typeof row.data === "string" ? JSON.parse(row.data) : row.data) as Record<string, any>;
        const name = typeof data.name === "string" ? data.name.trim() : "";
        if (!name) return [];
        return [{ row, data, name, lookup: normalizeCharacterLookupName(name) }];
      } catch {
        return [];
      }
    });

    // An Experience's companions (1.347): one the party takes in joins with their sheet. While the
    // Experience has companions, only they (and the player's own library characters) may join.
    const companions = await gameCompanions(db, chat.id, meta);
    const pinnedRuleset = meta.gameRuleset != null ? resolveGameRuleset(meta, await loadRulesetRegistry()) : null;
    const companion = companions
      ? gameCompanionNamed(companions, requestedName, pinnedRuleset?.status === "ok" ? pinnedRuleset.definition : null)
      : null;
    const currentPartyIds = getStoredPartyCharacterIds(meta, setupConfig, chatCharacterIds);
    const gameNpcs = (meta.gameNpcs as GameNpc[]) ?? [];
    const trackedNpc = findGameNpcByName(gameNpcs, requestedName);
    if (input.copyOf) {
      return recruitPartyCopy({
        chats,
        stateStore,
        chat,
        meta,
        setupConfig,
        chatCharacterIds,
        currentPartyIds,
        requestedName,
        trackedNpc,
        copyOf: input.copyOf.trim(),
        condition: input.condition?.trim() || undefined,
      });
    }
    // An NPC met this session may not be tracked yet, but the journal's NPC log already has them.
    const journalNpcLog = (meta.gameJournal as Journal | null)?.npcLog;
    const gameHasOwnCharacter =
      trackedNpc !== null ||
      (Array.isArray(journalNpcLog) &&
        journalNpcLog.some(
          (entry) =>
            typeof entry?.npcName === "string" && normalizeCharacterLookupName(entry.npcName) === requestedLookup,
        ));

    // A library card is matched by its exact name only. A partial match imported unrelated cards,
    // like a "Samantha" card for an NPC named Sam (#7324).
    const sameNameCards = parsedCharacters.filter((candidate) => candidate.lookup === requestedLookup);
    const partyCards = parsedCharacters.filter((candidate) => currentPartyIds.includes(candidate.row.id));
    const cardInParty = partyCards.find((candidate) => candidate.lookup === requestedLookup);
    let matches: typeof sameNameCards;
    // Someone of this name already in the party stays the only one, even when a stale choice is answered.
    // An Experience's companion (1.347) joins as themselves, never as a library card.
    if (companion) {
      matches = [];
    } else if (cardInParty) {
      matches = [cardInParty];
    } else if (trackedNpc && currentPartyIds.includes(buildPartyNpcId(trackedNpc.name))) {
      matches = [];
    } else if (input.characterId !== undefined) {
      // The player's answer to the card choice below; null keeps the game's own character.
      matches = sameNameCards.filter((candidate) => candidate.row.id === input.characterId);
      if (input.characterId !== null && matches.length === 0) {
        throw new Error(`No character card named "${requestedName}" matches that choice.`);
      }
    } else if (sameNameCards.length > 1 || (sameNameCards.length === 1 && gameHasOwnCharacter)) {
      // More than one character has this name, so the player picks. Nothing changes until they do.
      return {
        sessionChat: chat,
        added: false,
        characterName: trackedNpc?.name ?? requestedName,
        cardCreated: false,
        cardChoices: sameNameCards.map(({ row, data, name }) => ({
          id: row.id,
          name,
          title: row.comment?.trim() || null,
          avatarPath: row.avatarPath ?? null,
          avatarCrop: data.extensions?.avatarCrop ?? null,
          // The character library's preview text, so cards without a title or avatar can still be told apart.
          summary:
            [data.summary, data.creator_notes, data.description, data.personality]
              .map((value) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim() : ""))
              .find(Boolean)
              ?.slice(0, 200) ?? null,
        })),
      };
    } else if (sameNameCards.length > 0 || trackedNpc) {
      matches = sameNameCards;
    } else {
      // A shortened name for someone already in the party ("Kael" for "Kael Stormborn") is that member.
      const partyMembers = partyCards.filter((candidate) => characterNamesLikelyMatch(candidate.name, requestedName));
      matches = partyMembers.length === 1 ? partyMembers : [];
    }

    if (companions && !companion && matches.length === 0) {
      throw new Error(`${requestedName} is not one of this Experience's companions, so cannot join the party.`);
    }

    let npcRecruit =
      matches.length === 0 ? (companion ? findGameNpcByName(gameNpcs, companion.name) : trackedNpc) : null;
    const companionPerson = companion && !npcRecruit ? storyPerson(companions!.world, companion.person) : undefined;
    const fallbackTrackedNpc =
      matches.length === 0 && !npcRecruit
        ? companionPerson
          ? experienceDressedNpc(worldPersonNpc(companions!.world, companionPerson), companions!.people)
          : buildFallbackTrackedGameNpc(requestedName)
        : null;
    if (fallbackTrackedNpc) {
      npcRecruit = fallbackTrackedNpc;
      logger.info(
        '[game/party/recruit] Created fallback tracked NPC "%s" for mid-session party recruit in chat %s',
        requestedName,
        input.chatId,
      );
    }

    const recruit = matches[0] ?? null;
    const characterById = new Map(parsedCharacters.map((candidate) => [candidate.row.id, candidate.name] as const));
    const currentCards = (meta.gameCharacterCards as Array<Record<string, unknown>>) ?? [];
    const recruitId = recruit ? recruit.row.id : buildPartyNpcId(npcRecruit!.name);
    const recruitName = recruit ? recruit.name : npcRecruit!.name;
    const existingCardIndex = findExistingGameCharacterCardIndex(currentCards, recruitName);
    const alreadyInParty = currentPartyIds.includes(recruitId);
    if (alreadyInParty && existingCardIndex >= 0) {
      return {
        sessionChat: chat,
        added: false,
        characterName: recruitName,
        cardCreated: false,
      };
    }

    const fallbackCard = recruit
      ? buildFallbackGameCharacterCard(recruit.data, recruit.name)
      : buildNpcPartyCard(npcRecruit!);
    const recruitRpgStats = recruit ? extractRecruitCharacterRpgStats(recruit.data) : undefined;
    // In a game on a ruleset a recruit joins the way the party did at setup: with a copy of the
    // library card's starting build, or a blank sheet (an NPC has no library card to copy from).
    // A companion joins with their own build for the party's level (1.347).
    const recruitRulesetSheet =
      pinnedRuleset?.status === "ok" && companion?.sheet
        ? companionSheetEnvelope(
            pinnedRuleset.definition,
            companion.sheet,
            companionPartyLevel(pinnedRuleset.definition, currentCards, companion.sheet, companionNames(companions!)),
          )
        : pinnedRuleset?.status === "ok"
          ? copyRulesetSheetForGame(
              pinnedRuleset.definition,
              recruit?.data.extensions?.rulesetSheets?.[pinnedRuleset.definition.id],
            )
          : undefined;
    const recruitSourceCard = recruit
      ? buildRecruitCharacterSourceCard(recruit.data)
      : buildNpcRecruitCharacterSourceCard(npcRecruit!);
    let nextCard: Record<string, unknown> = {
      ...fallbackCard,
      ...(recruitRpgStats ? { rpgStats: recruitRpgStats } : {}),
      ...(recruitRulesetSheet ? { rulesetSheet: recruitRulesetSheet } : {}),
    };

    if (existingCardIndex >= 0) {
      nextCard = currentCards[existingCardIndex]!;
    }

    if (existingCardIndex < 0) {
      try {
        const { conn, baseUrl, defaultGenerationParameters } = await resolveConnection(
          connections,
          input.connectionId,
          chat,
        );
        const provider = await createGameMainProvider(connections, conn, baseUrl);
        const generationParameters = resolveStoredGameGenerationParameters(meta, defaultGenerationParameters);
        const latestState = await stateStore.getLatest(input.chatId);
        const recentMessages = applyGameSegmentEditsForPrompt(await chats.listMessages(input.chatId), meta);
        const recentTranscript = recentMessages
          .filter((message) => message.role !== "system")
          .slice(-12)
          .map((message) => {
            const cleaned = stripGmCommandTags(message.content ?? "");
            return cleaned ? `[${message.role}] ${cleaned}` : null;
          })
          .filter((entry): entry is string => Boolean(entry))
          .join("\n\n");
        const currentState = latestState
          ? JSON.stringify(
              {
                date: latestState.date,
                time: latestState.time,
                location: latestState.location,
                weather: latestState.weather,
                presentCharacters: latestState.presentCharacters
                  ? typeof latestState.presentCharacters === "string"
                    ? JSON.parse(latestState.presentCharacters)
                    : latestState.presentCharacters
                  : [],
              },
              null,
              2,
            )
          : null;
        const currentPartyNames = currentPartyIds
          .map((id) => {
            const characterName = characterById.get(id);
            if (characterName) return characterName;
            if (!isPartyNpcId(id)) return null;
            const npc = gameNpcs.find((candidate) => buildPartyNpcId(candidate.name) === id);
            if (npc?.name) return npc.name;
            const card = currentCards.find((candidate) => {
              const cardName = typeof candidate.name === "string" ? candidate.name.trim() : "";
              return cardName && buildPartyNpcId(cardName) === id;
            });
            return typeof card?.name === "string" ? card.name.trim() : null;
          })
          .filter((name): name is string => Boolean(name));
        const prompt = buildPartyRecruitCardPrompt({
          targetCharacterName: recruitName,
          targetCharacterCard: recruitSourceCard,
          currentPartyNames,
          currentPartyCards: currentCards.length > 0 ? JSON.stringify(gameCardsForPrompt(currentCards), null, 2) : null,
          worldOverview: (meta.gameWorldOverview as string) || null,
          storyArc: (meta.gameStoryArc as string) || null,
          plotTwists: (meta.gamePlotTwists as string[]) || null,
          currentState,
          recentTranscript,
          language: setupConfig.language ?? null,
        });

        const recruitAbortSignal = abortSignal(getChatGenerationTimeoutMs(), "Game party recruit card");
        const result = await runGameChatComplete(
          provider,
          [
            { role: "system", content: prompt },
            { role: "user", content: `Create the recruited companion card for ${recruitName} now.` },
          ],
          gameGenOptions(
            conn.model,
            { temperature: 0.6, maxTokens: 1200, signal: recruitAbortSignal },
            generationParameters,
            conn.provider,
          ),
          "Game party recruit card",
        );
        const recruitExtraction = extractLeadingThinkingBlocks(
          result.content ?? "",
          generationParameters?.customThinkingTags,
        );
        const cardContent = recruitExtraction.content;
        if (recruitExtraction.thinking) {
          logger.debug(
            "[game/party/recruit] Thinking tokens (%d chars):\n%s",
            recruitExtraction.thinking.length,
            recruitExtraction.thinking,
          );
        }
        const parsed = parseJSON(cardContent);
        const rawCard =
          parsed && typeof parsed === "object" && !Array.isArray(parsed)
            ? (parsed as Record<string, unknown>)
            : Array.isArray(parsed) && parsed[0] && typeof parsed[0] === "object"
              ? (parsed[0] as Record<string, unknown>)
              : null;
        if (rawCard) {
          nextCard = withCardTemperament(
            {
              ...normalizeGeneratedGameCharacterCard(rawCard, recruitName),
              ...(recruitRpgStats ? { rpgStats: recruitRpgStats } : {}),
              ...(recruitRulesetSheet ? { rulesetSheet: recruitRulesetSheet } : {}),
            },
            rawCard.temperament,
          );
        }
      } catch (error) {
        logger.warn(error, "[game/party/recruit] Failed to generate recruit card, using fallback");
      }
    }

    // A late joiner in a game on MRPG classes comes in at the level the Game Master gave (level 1 when it
    // named none), with any growths and stats it set off the norm.
    if (
      existingCardIndex < 0 &&
      !nextCard.marinara &&
      (setupConfig as { marinaraClasses?: unknown } | null)?.marinaraClasses === true &&
      meta.gameRuleset == null
    ) {
      const classicPicks = await legacyUpgradeClassicPicks(db, chat);
      const growths = readMarinaraStatAmounts(input.mrpg?.growths);
      const stats = readMarinaraStatAmounts(input.mrpg?.stats);
      nextCard = {
        ...nextCard,
        marinara: createMarinaraJoinerProgression({
          gameId: chat.id,
          card: nextCard as unknown as Parameters<typeof createMarinaraJoinerProgression>[0]["card"],
          temperament: (gameCardTemperament(nextCard)?.initial ??
            partyTemperamentFallback(chat.id, recruitName)) as MarinaraPartyTemperament,
          ...(classicPicks.get(normalizeCharacterLookupName(recruitName))
            ? { classic: classicPicks.get(normalizeCharacterLookupName(recruitName))! }
            : {}),
          terms: {
            ...(input.mrpg?.level ? { level: input.mrpg.level } : {}),
            ...(growths ? { growths } : {}),
            ...(stats ? { stats } : {}),
          },
        }),
      };
    }

    // Merge this recruit into the freshest committed party/cards/setup-config from inside the
    // patchMetadata updater, not the pre-LLM `meta` snapshot. The recruit-card LLM call above can
    // take several seconds, and a concurrent /party/recruit or /party/remove on the same chat may
    // commit during that window. Re-reading gamePartyCharacterIds / gameCharacterCards /
    // gameSetupConfig from the queue-serialized `current` metadata keeps that concurrent change
    // from being reverted by this blob-level write (#2627, residual concurrency facet of #2613).
    // The denormalized characterIds mirror rides in the same patchMetadataWithCharacterIds critical
    // section as the metadata patch, so both are written under the per-chat queue and the returned
    // chat reflects both — a concurrent party op can neither interleave between the two writes nor
    // leave characterIds out of sync with the queued-final gamePartyCharacterIds.
    // `added` reflects the fresh party state inside the queue, not the pre-LLM `alreadyInParty`
    // snapshot, so a concurrent recruit of the same member during the LLM window is reported honestly.
    let added = false;
    const updatedSession = await chats.patchMetadataWithCharacterIds(chat.id, (current) => {
      const {
        patch,
        mergedChatCharacterIds,
        added: didAdd,
      } = mergeRecruitIntoGameMetadata({
        current,
        recruitId,
        recruitName,
        nextCard,
        existingCardIndex,
        fallbackSetupConfig: setupConfig,
        chatCharacterIds,
        npcToTrack: fallbackTrackedNpc,
      });
      added = didAdd;
      return { metadata: patch, characterIds: mergedChatCharacterIds };
    });
    if (!updatedSession) throw new Error("Failed to update game session");

    return {
      sessionChat: updatedSession,
      added,
      characterName: recruitName,
      cardCreated: existingCardIndex < 0,
    };
  };

  // Removes a character from this game party only. Library characters are never deleted or mutated here.
  const removePartyMember = async (input: z.infer<typeof gameRouteRemovePartyMemberSchema>) => {
    const chats = createChatsStorage(db);
    const chars = createCharactersStorage(db);

    const chat = await chats.getById(input.chatId);
    if (!chat) throw new Error("Chat not found");
    if ((chat.mode as string) !== "game") throw new Error("Party removal is only available in game mode");

    const meta = parseMeta(chat.metadata);
    const setupConfig = meta.gameSetupConfig as GameSetupConfig | null;
    if (!setupConfig) throw new Error("No game setup config found");

    let chatCharacterIds: string[] = [];
    try {
      chatCharacterIds =
        typeof chat.characterIds === "string"
          ? ((JSON.parse(chat.characterIds) as string[]) ?? [])
          : ((chat.characterIds as string[]) ?? []);
    } catch {
      chatCharacterIds = [];
    }

    const currentPartyIds = getStoredPartyCharacterIds(meta, setupConfig, chatCharacterIds);
    if (currentPartyIds.length === 0) {
      throw new Error("There are no party members to remove");
    }

    // By id: a party member moved to the persona library is still in the party (#10015).
    const allCharacters = await chars.getByIds(currentPartyIds);
    const charactersById = new Map(
      allCharacters.flatMap((row) => {
        try {
          const data = (typeof row.data === "string" ? JSON.parse(row.data) : row.data) as Record<string, any>;
          const name = typeof data.name === "string" ? data.name.trim() : "";
          return name ? [[row.id, { row, name, lookup: normalizeCharacterLookupName(name) }] as const] : [];
        } catch {
          return [];
        }
      }),
    );

    const requestedName = input.characterName.trim();
    const requestedLookup = normalizeCharacterLookupName(requestedName);
    const gameNpcs = (meta.gameNpcs as GameNpc[]) ?? [];
    const currentCards = (meta.gameCharacterCards as Array<Record<string, unknown>>) ?? [];
    const currentParty = currentPartyIds.flatMap((id) => {
      const character = charactersById.get(id);
      return character ? [{ id, ...character }] : [];
    });
    for (const id of currentPartyIds) {
      if (!isPartyNpcId(id)) continue;
      const npc = gameNpcs.find((candidate) => buildPartyNpcId(candidate.name) === id);
      const card = currentCards.find((candidate) => {
        const cardName = typeof candidate.name === "string" ? candidate.name.trim() : "";
        return cardName && buildPartyNpcId(cardName) === id;
      });
      const name = npc?.name ?? (typeof card?.name === "string" ? card.name.trim() : "");
      if (!name) continue;
      currentParty.push({ id, row: null as never, name, lookup: normalizeCharacterLookupName(name) });
    }

    let matches = currentParty.filter((candidate) => candidate.lookup === requestedLookup);
    if (matches.length === 0 && requestedLookup.length >= 3) {
      matches = currentParty.filter(
        (candidate) =>
          candidate.lookup.includes(requestedLookup) ||
          (candidate.lookup.length >= 3 && requestedLookup.includes(candidate.lookup)),
      );
    }
    if (matches.length === 0) {
      throw new Error(`Character "${requestedName}" is not currently in the party`);
    }
    if (matches.length > 1) {
      throw new Error(`Character "${requestedName}" is ambiguous. Use the exact character name.`);
    }

    const removed = matches[0]!;
    // Apply the prune against the freshest committed party inside the patchMetadata updater rather than
    // the request-time snapshot, so a concurrent /party/recruit (or another /party/remove) committed
    // during this handler is not reverted by a stale blob write. gameCharacterCards is left untouched —
    // removing a member never deletes its card — which also preserves a concurrent recruit's freshly
    // added card (#2627, residual concurrency facet of #2613).
    // The characterIds mirror rides in the same patchMetadataWithCharacterIds critical section as the
    // metadata patch, so both writes are serialized under the per-chat queue and the returned chat
    // reflects both.
    const updatedSession = await chats.patchMetadataWithCharacterIds(chat.id, (current) => {
      const { patch, mergedChatCharacterIds } = removeMemberFromGameMetadata({
        current,
        removedId: removed.id,
        fallbackSetupConfig: setupConfig,
        chatCharacterIds,
      });
      return { metadata: patch, characterIds: mergedChatCharacterIds };
    });
    if (!updatedSession) throw new Error("Failed to update game session");

    return {
      sessionChat: updatedSession,
      removed: true,
      characterName: removed.name,
    };
  };

  return {
    regenerateCharacterSheet,
    joinMarinaraGame,
    previewMarinaraLegacyUpgrade,
    upgradeMarinaraLegacy,
    recruitPartyMember,
    removePartyMember,
  };
}
