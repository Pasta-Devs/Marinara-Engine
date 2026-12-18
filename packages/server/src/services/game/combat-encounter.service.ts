// The work behind the combat encounter routes: setting a fight up, a turn of a model-run fight, and its summary.
import type {
  EncounterInitRequest,
  EncounterActionRequest,
  EncounterSummaryRequest,
  CombatActionResult,
  CombatItemEffect,
  CombatAiHints,
  RulesetDefinition,
} from "@marinara-engine/shared";
import {
  TTS_SETTINGS_KEY,
  gameInventoryFightLines,
  normalizeGameInventoryStacks,
  rulesetCombatStyle,
  gameWorldElementSet,
  WORLD_DEFAULT_BATTLEFIELDS,
  gameWorldBattlefields,
  worldSceneForPlace,
  normalizeGameDifficulty,
  tacticalBattlefieldSetupSchema,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { debugJson, logger, logDebugOverride } from "../../lib/logger.js";
import { resolveVisibleGameStateAnchor } from "../../routes/generate/generate-route-utils.js";
import { createChatsStorage } from "../storage/chats.storage.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { createAppSettingsStorage } from "../storage/app-settings.storage.js";
import { createGameStateStorage, parseStoredRulesetLive } from "../storage/game-state.storage.js";
import { createLorebooksStorage } from "../storage/lorebooks.storage.js";
import { createAgentsStorage } from "../storage/agents.storage.js";
import { createLLMProvider } from "../llm/provider-registry.js";
import type { ChatMessage } from "../llm/base-provider.js";
import { resolveStoredChatOptions, resolveStoredMaxTokens } from "../generation/generation-parameters.js";
import {
  withAlwaysOnThinkingHeadroom,
  withConnectionThinkingHeadroom,
} from "../generation/agent-generation-parameters.js";
import { gameTtsEmotionIndicatorsEnabled } from "../tts-emotion-guidance.js";
import { loadCharacterTrackerFieldsOff } from "../agents/agent-tracker-context.js";
import { roomCharacterNames } from "../multiplayer/fight-players.js";
import { resolveGameConnection as resolveEncounterConnection } from "./connection.service.js";
import { loadGameFightItems } from "./game-inventory.service.js";
import { cardsWithFreshTemperaments, keepPartyTemperaments } from "./party-temperament.service.js";
import {
  latestStoryFight,
  storyFightBlueprintEnemies,
  blueprintEnemiesWithBoss,
  storyFightOpponents,
  storyFightPromptText,
} from "./story-fight.service.js";
import { loadRulesetRegistry, resolveGameRuleset } from "./ruleset-registry.service.js";
import { gameRulesetCardsAway } from "./ruleset-sheet-turn.service.js";
import { validateTacticalEncounterBlueprint } from "./tactical-battlefield.service.js";
import { combatBlueprintCutOff, encounterBlueprintSchema, parseJSON } from "./combat-encounter-blueprint.js";
import {
  buildCharacterContext,
  buildGameStateContext,
  buildPersonaContext,
  loadSpellbookContext,
  readChatMeta,
  roomPersonaContext,
  withRoomCharacters,
  withStandIn,
} from "./combat-encounter-context.js";
import {
  buildActionPrompt,
  buildInitPrompt,
  buildSummaryPrompt,
  encounterReturningNames,
  encounterRulesetBrief,
  marinaraEncounterBrief,
  type EncounterRulesetBrief,
} from "./combat-encounter-prompts.js";
import {
  dungeonFightPromptText,
  dungeonFoesHere,
  dungeonSiteHere,
  dungeonSiteReplies,
  gameDay,
} from "./dungeon-spawns.service.js";
import { loadGameWorld } from "./game-world.service.js";
import {
  regionFightEnemies,
  regionFightMenu,
  regionFightPlan,
  regionFightPromptText,
  regionSpawnGame,
} from "./region-spawns.service.js";

const COMBAT_BLUEPRINT_OUTPUT_TOKENS = 12000;
/** Reasoning efforts the blueprint call turns down to medium. */
const COMBAT_BLUEPRINT_EFFORT_CAPPED = new Set(["high", "xhigh", "max"]);

function fallbackActionResult(input: EncounterActionRequest): CombatActionResult {
  return {
    combatStats: {
      party: input.combatStats.party,
      enemies: input.combatStats.enemies,
    },
    playerActions: input.playerActions ?? { attacks: [], items: [] },
    enemyActions: [],
    partyActions: [],
    narrative: "",
  };
}

/** What an encounter request answers: the status and the body its route sends. */
export interface EncounterAnswer {
  status: number;
  body: unknown;
}

const toAnswer = (body: unknown, status = 200): EncounterAnswer => ({ status, body });

export function createCombatEncounters(db: DB) {
  const chats = createChatsStorage(db);
  const connections = createConnectionsStorage(db);
  const chars = createCharactersStorage(db);
  const gsStorage = createGameStateStorage(db);
  const lbStorage = createLorebooksStorage(db);

  // INIT
  // One fight setup at a time for a chat: a second request while one is running, from
  // the chat opened again or another tab, waits for it and gets the same answer instead of asking the
  // model again, which may take minutes.
  const settingUp = new Map<string, Promise<EncounterAnswer>>();
  function setUpEncounter(body: EncounterInitRequest): Promise<EncounterAnswer> {
    const chatId = typeof body?.chatId === "string" ? body.chatId : "";
    let pending = chatId ? settingUp.get(chatId) : undefined;
    if (!pending) {
      const running = initEncounter(body);
      pending = running;
      if (chatId) {
        settingUp.set(chatId, running);
        void running
          .finally(() => {
            if (settingUp.get(chatId) === running) settingUp.delete(chatId);
          })
          .catch(() => {});
      }
    }
    return pending;
  }

  async function initEncounter(body: EncounterInitRequest): Promise<EncounterAnswer> {
    const { chatId, connectionId, settings, spellbookId, debugMode } = body;
    const debugLog = (message: string, ...args: unknown[]) => {
      logDebugOverride(debugMode === true, message, ...args);
    };

    // Every refusal is logged with its reason: a setup that fails is otherwise silent on the server,
    // and the screen shows only that it failed.
    const refuse = (body: { error: string; reason?: string }, status = 502, err?: unknown) => {
      logger.warn(err ?? {}, "[game/combat:init] chatId=%s refused: %s", chatId || "(none)", body.error);
      return toAnswer(body, status);
    };
    if (!chatId || !settings) {
      return refuse({ error: "Missing required fields: chatId, settings" }, 400);
    }

    try {
      const chat = await chats.getById(chatId);
      if (!chat) return refuse({ error: "Chat not found" }, 404);

      const { conn, baseUrl } = await resolveEncounterConnection(connections, connectionId, chat);
      const provider = createLLMProvider(
        conn.provider,
        baseUrl,
        conn.apiKey,
        conn.maxContext,
        conn.openrouterProvider,
        conn.maxTokensOverride,
        conn.claudeFastMode === "true",
        conn.treatAsLocalEndpoint === "true",
        conn.defaultParameters,
        conn.id,
      );

      const characterIds: string[] = JSON.parse(chat.characterIds as string);
      const characterCtx = await buildCharacterContext(chars, characterIds, chat.id);
      const identity = await buildPersonaContext(
        chars,
        chat.personaId ?? null,
        chat.mode,
        chat.personaCharacterId,
        chat.id,
      );
      let chatMeta: Record<string, unknown> | null = null;
      if (typeof chat.metadata === "string") {
        try {
          chatMeta = JSON.parse(chat.metadata) as Record<string, unknown>;
        } catch {
          chatMeta = null;
        }
      } else {
        chatMeta = (chat.metadata as Record<string, unknown> | null) ?? null;
      }
      // A room this Engine hosts sets its fight up around the players' own characters: the host plays
      // theirs, and every other player's is in the party (the guest's
      // character was left out of the fight, so the guest had nobody to place or command).
      const room = roomCharacterNames(chatMeta);
      const { personaName, personaCtx } = room?.host
        ? roomPersonaContext(room.host, room.others)
        : withStandIn(identity, chatMeta);
      // The game's ruleset, read once: it may name the combat styles its games play (1.379), and a fight
      // it resolves gets its brief below.
      const resolvedRuleset =
        chatMeta?.gameRuleset != null ? resolveGameRuleset(chatMeta, await loadRulesetRegistry()) : null;
      const combatStyle = rulesetCombatStyle(
        resolvedRuleset?.status === "ok" ? resolvedRuleset.definition : null,
        (chatMeta?.gameCombatStyle as string | undefined) ??
          ((chatMeta?.gameSetupConfig as Record<string, unknown> | undefined)?.combatStyle as string | undefined),
      );
      const setupConfig = chatMeta?.gameSetupConfig as Record<string, unknown> | undefined;
      const tacticalBattlefieldResult =
        combatStyle === "tactical" && setupConfig?.tacticalBattlefield !== undefined
          ? tacticalBattlefieldSetupSchema.safeParse(setupConfig.tacticalBattlefield)
          : null;
      if (tacticalBattlefieldResult && !tacticalBattlefieldResult.success) {
        const issue = tacticalBattlefieldResult.error.issues[0];
        return refuse(
          { error: `Stored tactical battlefield settings are invalid: ${issue?.message ?? "invalid settings"}` },
          400,
        );
      }
      const gameStateCtx = await buildGameStateContext(
        gsStorage,
        chatId,
        personaName,
        chatMeta,
        await loadCharacterTrackerFieldsOff(createAgentsStorage(db)),
      );
      const spellbookCtx = await loadSpellbookContext(lbStorage, spellbookId);

      // Get recent chat messages for history
      const chatMessages = await chats.listMessages(chatId);
      const depth = settings.historyDepth || 8;
      const recentMsgs: ChatMessage[] = chatMessages.slice(-depth).map((m: any) => ({
        role: (m.role === "narrator" ? "system" : m.role) as "user" | "assistant" | "system",
        content: m.content as string,
      }));

      // A game with no ruleset, or one whose ruleset does not resolve its own fights, is asked for
      // exactly the blueprint it was asked for before any of this existed.
      let rulesetBrief: EncounterRulesetBrief | null = null;
      const items = { guess: true, ruleset: [] as string[] };
      let fightRuleset: { definition: RulesetDefinition; packageId: string | null } | null = null;
      if (chatMeta && resolvedRuleset?.status === "ok") {
        const resolved = resolvedRuleset;
        fightRuleset = { definition: resolved.definition, packageId: resolved.packageId };
        // The player's latest words and the Game Master's, for the bestiary creatures they name.
        const latest = (role: string) =>
          [...chatMessages].reverse().find((message: { role?: unknown }) => message.role === role)?.content as
            string | undefined;
        const liveRow = await gsStorage.getForGeneration(chatId, {
          preferLatestVisible: true,
          visibleAnchor: resolveVisibleGameStateAnchor(chatMessages),
        });
        rulesetBrief = await encounterRulesetBrief(
          resolved.definition,
          resolved.packageId,
          {
            cards: chatMeta.gameCharacterCards,
            difficulty: normalizeGameDifficulty(setupConfig?.difficulty),
            // As the checks count it: a persona called by a shorter name than its card ("Lethariel" for
            // "Lethariel Moonwhisper") is still in the party it budgets for.
            away: await gameRulesetCardsAway(db, chatId, resolved.definition, chatMeta, chat.personaId),
            live: parseStoredRulesetLive(liveRow?.rulesetLive),
          },
          [latest("user"), latest("assistant")],
        );
        const returning = encounterReturningNames(chatMeta.gameReturningFoes);
        if (rulesetBrief && returning.length) rulesetBrief.returning = returning;
        items.guess = resolved.definition.items?.native !== false;
        if (resolved.definition.items) {
          items.ruleset = gameInventoryFightLines(normalizeGameInventoryStacks(chatMeta.gameInventory)).flatMap(
            (line) => (line.item ? [line.name] : []),
          );
        }
      }
      // Region spawns (Overworld): the land's own foes, at the land's levels; never in a story's own fight.
      const storyFightFirst = await latestStoryFight(db, chatId, chatMeta);
      const regionGame =
        !fightRuleset && !storyFightFirst
          ? regionSpawnGame(
              await loadGameWorld(db, chatId, chatMeta),
              chatMeta,
              (chatMessages as Array<{ role: string; content: string }>)
                .filter((message) => message.role === "assistant")
                .map((message) => message.content),
            )
          : null;
      const regionPlan = regionGame
        ? regionFightPlan(
            regionGame,
            chatMessages as Array<{ role: string; content: string; extra?: unknown }>,
            chatMeta?.gameRegionWalkFought,
          )
        : null;
      const marinaraBrief = marinaraEncounterBrief(chatMeta, setupConfig, !!fightRuleset);
      const prompt = buildInitPrompt(
        personaName,
        personaCtx,
        characterCtx,
        recentMsgs,
        gameStateCtx,
        spellbookCtx,
        combatStyle === "tactical",
        tacticalBattlefieldResult?.success ? tacticalBattlefieldResult.data : undefined,
        rulesetBrief,
        items,
        gameWorldElementSet(chatMeta),
        gameWorldBattlefields(chatMeta),
        gameTtsEmotionIndicatorsEnabled(await createAppSettingsStorage(db).get(TTS_SETTINGS_KEY)),
        marinaraBrief && regionGame && regionPlan
          ? { menu: regionFightMenu(regionGame, regionPlan), region: regionFightPromptText(regionGame, regionPlan) }
          : marinaraBrief,
      );
      // A fight the story set (Capability API 1.343): its opponents are the story's, never the model's.
      // Creatures the ruleset doesn't have are refused (and logged); with none left, the model picks them.
      const storyFight = storyFightFirst;
      const storyRoster = storyFight
        ? await storyFightOpponents(storyFight, fightRuleset?.definition.combat ? fightRuleset : null)
        : null;
      const storyOpponents = storyRoster?.opponents.length ? storyRoster.opponents : null;
      if (storyFight && storyRoster) {
        prompt.push({ role: "user", content: storyFightPromptText(storyFight, storyRoster.opponents) });
      }
      // A fight in a dungeon area (dungeon spawns): the place decides who fights, and the Engine fights them.
      if (!storyFight && !fightRuleset && chatMeta) {
        const site = dungeonSiteHere({
          meta: chatMeta,
          setup: setupConfig,
          world: await loadGameWorld(db, chatId, chatMeta),
          replies: await dungeonSiteReplies(db, chatId, chatMeta),
        });
        const held = site ? dungeonFoesHere(site, gameDay(chatMeta)) : null;
        if (site && held) prompt.push({ role: "user", content: dungeonFightPromptText(site, held.foes) });
      }
      debugLog(
        "[debug/game/combat:init] request chatId=%s model=%s historyMessages=%d settings=%s",
        chatId,
        conn.model ?? "",
        recentMsgs.length,
        JSON.stringify(settings),
      );
      debugLog("[debug/game/combat:init] prompt messages:\n%s", debugJson(prompt));

      const storedOptions = resolveStoredChatOptions(conn.defaultParameters, conn.provider, conn.model);
      // A connection's Max tokens is sized for story replies, and a whole battle's JSON cut off at
      // 4096 tokens cannot be read (playtest), so the setup asks for at least its own budget. The
      // connection's hard cap (maxTokensOverride) still clamps it in the provider.
      const visibleMaxTokens = Math.max(
        resolveStoredMaxTokens(conn.defaultParameters, COMBAT_BLUEPRINT_OUTPUT_TOKENS),
        COMBAT_BLUEPRINT_OUTPUT_TOKENS,
      );
      // One call for the blueprint, thinking at medium effort at most: it is structured output, and a
      // long think at a high effort spends the room the blueprint needs (playtest: 16000 tokens at
      // xhigh left about 6000 for a 20000-character answer). Asked again once with thinking off when
      // the answer was cut off before it finished.
      const ask = async (reasoningEffort: typeof storedOptions.reasoningEffort) => {
        const thinking = !!reasoningEffort && reasoningEffort !== "none";
        const maxTokens = withConnectionThinkingHeadroom({
          provider: conn.provider,
          model: conn.model ?? "",
          maxTokens: visibleMaxTokens,
          reasoningEffort: thinking ? reasoningEffort : null,
          maxTokensOverride: conn.maxTokensOverride,
        });
        const answer = await provider.chatComplete(prompt, {
          model: conn.model,
          ...storedOptions,
          ...(reasoningEffort !== undefined ? { reasoningEffort } : {}),
          temperature: storedOptions.temperature ?? 0.8,
          enableThinking: thinking,
          maxTokens,
        });
        const cutOff = combatBlueprintCutOff(answer.finishReason, answer.content);
        logger.info(
          "[game/combat:init] chatId=%s model=%s reasoning=%s maxTokens=%d finish=%s chars=%d outputTokens=%s%s",
          chatId,
          conn.model ?? "",
          thinking ? reasoningEffort : "off",
          maxTokens,
          answer.finishReason,
          answer.content?.length ?? 0,
          answer.usage?.completionTokens ?? "unknown",
          cutOff ? " (cut off)" : "",
        );
        return { answer, cutOff };
      };
      const effort = storedOptions.reasoningEffort;
      let asked = await ask(effort && COMBAT_BLUEPRINT_EFFORT_CAPPED.has(effort) ? "medium" : effort);
      if (asked.cutOff && effort && effort !== "none") asked = await ask("none");
      const result = asked.answer;
      debugLog(
        "[debug/game/combat:init] raw response chatId=%s model=%s chars=%d\n%s",
        chatId,
        conn.model ?? "",
        result.content?.length ?? 0,
        result.content ?? "",
      );
      if (asked.cutOff) {
        return refuse({
          error:
            "The fight's setup was cut off before it finished: the model ran out of room to answer. Retry, or raise this connection's Max tokens.",
          reason: "cut-off",
        });
      }

      if (!result.content) {
        return refuse({ error: "No response from AI" });
      }

      let combatState: Record<string, unknown>;
      try {
        combatState = parseJSON(result.content) as Record<string, unknown>;
      } catch {
        return refuse({ error: "AI returned invalid JSON" });
      }

      if (!combatState?.party || !combatState?.enemies) {
        return refuse({ error: "Invalid combat data returned by AI" });
      }
      const aiBlueprint = encounterBlueprintSchema.safeParse(combatState);
      if (!aiBlueprint.success)
        return refuse({ error: `Invalid combat AI data: ${aiBlueprint.error.issues[0]?.message}` });
      combatState = aiBlueprint.data;
      if (room) combatState = { ...combatState, party: withRoomCharacters(combatState.party, room.others) };
      if (storyOpponents?.length) {
        combatState = {
          ...combatState,
          enemies: storyFightBlueprintEnemies(
            storyOpponents,
            (combatState.enemies as Array<Record<string, unknown>>) ?? [],
            rulesetBrief !== null,
          ),
        };
      }
      // The board follows the place the Game Master described, not the open plains it named or a word
      // that is no scene (an iron arena and an underground cistern were
      // fought on Plains boards).
      {
        const notes =
          combatState.styleNotes && typeof combatState.styleNotes === "object"
            ? (combatState.styleNotes as Record<string, unknown>)
            : {};
        const named = typeof notes.environmentType === "string" ? notes.environmentType : "";
        const scene = worldSceneForPlace(
          gameWorldBattlefields(chatMeta) ?? WORLD_DEFAULT_BATTLEFIELDS,
          named,
          typeof combatState.environment === "string" ? combatState.environment : "",
        );
        if (scene && scene !== named) {
          logger.info("[game/combat:init] chatId=%s scene %s laid out as %s", chatId, named || "(none)", scene);
          combatState = { ...combatState, styleNotes: { ...notes, environmentType: scene } };
        }
      }
      {
        const enemies = (combatState.enemies as Array<Record<string, unknown>>) ?? [];
        const bossed = blueprintEnemiesWithBoss(combatState.visuals, enemies);
        const made = bossed.find((one, index) => one.boss && !enemies[index]!.boss);
        if (made) {
          combatState = { ...combatState, enemies: bossed };
          logger.info("[game/combat:init] chatId=%s boss fight with no boss marked: %s is the boss", chatId, made.name);
        }
      }
      // The land's own foes (region spawns): a walk's meeting is exactly what was rolled; other unnamed foes
      // take the land's levels. Kept once fought, so the same meeting is never fought twice.
      if (regionGame && regionPlan && !storyOpponents?.length) {
        combatState = {
          ...combatState,
          enemies: regionFightEnemies(
            regionGame,
            regionPlan,
            (combatState.enemies as Array<Record<string, any>>) ?? [],
            `${chatId}:${chatMessages.length}`,
          ),
          ...(regionPlan.met ? { encounterKind: "chance" } : {}),
        };
        if (regionPlan.walkId) {
          const walkId = regionPlan.walkId;
          await chats.patchMetadata(chatId, () => ({ gameRegionWalkFought: walkId }));
        }
      }
      // Classic Marinara classes: each enemy's bestiary family and tier, and the fight's own difficulty,
      // ride on the enemy as `marinara` for the fight's start to read.
      if (!fightRuleset && setupConfig?.marinaraClasses === true) {
        const tiers = ["minion", "standard", "elite", "boss"];
        const encounter = ["easy", "normal", "hard", "deadly"].includes(String(combatState.encounterDifficulty))
          ? String(combatState.encounterDifficulty)
          : undefined;
        // A chance encounter may turn up a rare treasure foe; the story may also find one itself.
        const chance = combatState.encounterKind === "chance";
        const treasure = combatState.treasure === true;
        combatState = {
          ...combatState,
          enemies: ((combatState.enemies as Array<Record<string, unknown>>) ?? []).map((enemy) => {
            const tier = tiers.includes(String(enemy.tier)) ? String(enemy.tier) : undefined;
            const family = typeof enemy.family === "string" && enemy.family.trim() ? enemy.family.trim() : undefined;
            // A foe of the land (region spawns) keeps the level the land gave it.
            const { regionFoe, ...unit } = enemy as Record<string, unknown> & {
              regionFoe?: { familyId?: string; tier?: string; level: number };
            };
            const level = regionFoe?.level;
            return {
              ...unit,
              marinara: {
                ...(family
                  ? {
                      family: {
                        familyId: family,
                        ...(tier ? { tier } : {}),
                        ...(level !== undefined ? { level } : {}),
                      },
                    }
                  : {}),
                ...(regionFoe ? { region: true, level } : {}),
                ...(tier ? { tier } : {}),
                ...(encounter ? { encounter } : {}),
                ...(chance ? { chance: true } : {}),
                ...(treasure ? { treasure: true } : {}),
              },
            };
          }),
        };
      }
      if (combatStyle === "tactical") {
        const tacticalResult = validateTacticalEncounterBlueprint(combatState);
        if (!tacticalResult.ok) {
          return refuse({ error: `AI returned invalid tactical combat data: ${tacticalResult.error}` });
        }
        combatState = tacticalResult.blueprint as Record<string, unknown>;
      }
      // The ruleset's items do what their `use` says, and what the model guessed for them anyway, or for
      // anything while the ruleset turns Game Mode's own items off, is dropped.
      if (chatMeta?.gameRuleset != null) {
        const guessed = Array.isArray(combatState.itemEffects) ? (combatState.itemEffects as CombatItemEffect[]) : [];
        combatState = { ...combatState, itemEffects: (await loadGameFightItems(db, chatMeta, guessed)).effects };
      }
      // Each party member fights with their own temperament, kept from fight to fight; one whose card has none yet keeps the one this fight read for them from now on.
      const keptTemperaments = keepPartyTemperaments(
        Array.isArray(combatState.party)
          ? (combatState.party as Array<{ name?: unknown; aiHints?: CombatAiHints }>)
          : [],
        Array.isArray(chatMeta?.gameCharacterCards)
          ? (chatMeta.gameCharacterCards as Array<Record<string, unknown>>)
          : [],
        chatId,
      );
      combatState = { ...combatState, party: keptTemperaments.party };
      debugLog("[debug/game/combat:init] parsed response:\n%s", debugJson(combatState));
      logger.info(
        "[game/combat:init] chatId=%s ready: party=%d enemies=%d",
        chatId,
        Array.isArray(combatState.party) ? combatState.party.length : 0,
        Array.isArray(combatState.enemies) ? combatState.enemies.length : 0,
      );

      await chats.patchMetadata(
        chatId,
        (current) => {
          const cards = Array.isArray(current.gameCharacterCards)
            ? (current.gameCharacterCards as Array<Record<string, unknown>>)
            : [];
          const written = cardsWithFreshTemperaments(cards, keptTemperaments.fresh);
          return written.changed
            ? { encounterActive: true, gameCharacterCards: written.cards }
            : { encounterActive: true };
        },
        { touchUpdatedAt: false },
      );

      return toAnswer({ combatState });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      return refuse({ error: `Encounter init failed: ${message}` }, 500, err);
    }
  }

  async function runEncounterAction(body: EncounterActionRequest): Promise<EncounterAnswer> {
    const { chatId, connectionId, action, combatStats, playerActions, encounterLog, settings, spellbookId } = body;

    try {
      const chat = await chats.getById(chatId);
      if (!chat) return toAnswer({ error: "Chat not found" }, 404);

      const { conn, baseUrl } = await resolveEncounterConnection(connections, connectionId, chat);
      const provider = createLLMProvider(
        conn.provider,
        baseUrl,
        conn.apiKey,
        conn.maxContext,
        conn.openrouterProvider,
        conn.maxTokensOverride,
        conn.claudeFastMode === "true",
        conn.treatAsLocalEndpoint === "true",
        conn.defaultParameters,
        conn.id,
      );

      const characterIds: string[] = JSON.parse(chat.characterIds as string);
      const characterCtx = await buildCharacterContext(chars, characterIds, chat.id);
      const { personaName, personaCtx } = withStandIn(
        await buildPersonaContext(chars, chat.personaId ?? null, chat.mode, chat.personaCharacterId, chat.id),
        readChatMeta(chat.metadata),
      );
      const spellbookCtx = await loadSpellbookContext(lbStorage, spellbookId);

      const chatMessages = await chats.listMessages(chatId);
      const depth = settings.historyDepth || 8;
      const recentMsgs: ChatMessage[] = chatMessages.slice(-depth).map((m: any) => ({
        role: (m.role === "narrator" ? "system" : m.role) as "user" | "assistant" | "system",
        content: m.content as string,
      }));

      const prompt = buildActionPrompt(
        personaName,
        personaCtx,
        characterCtx,
        recentMsgs,
        action,
        combatStats,
        playerActions,
        encounterLog ?? [],
        settings.combatNarrative,
        spellbookCtx,
      );

      const storedOptions = resolveStoredChatOptions(conn.defaultParameters, conn.provider, conn.model);
      const result = await provider.chatComplete(prompt, {
        model: conn.model,
        ...storedOptions,
        temperature: storedOptions.temperature ?? 0.8,
        enableThinking: !!storedOptions.reasoningEffort && storedOptions.reasoningEffort !== "none",
        maxTokens: withAlwaysOnThinkingHeadroom({
          provider: conn.provider,
          model: conn.model ?? "",
          maxTokens: resolveStoredMaxTokens(conn.defaultParameters, 8192),
          reasoningEffort: storedOptions.reasoningEffort,
          maxTokensOverride: conn.maxTokensOverride,
        }),
      });

      if (!result.content) {
        return toAnswer({ result: fallbackActionResult(body), invalid: true });
      }

      let actionResult: Record<string, unknown>;
      try {
        actionResult = parseJSON(result.content) as Record<string, unknown>;
      } catch {
        return toAnswer({ result: fallbackActionResult(body), invalid: true });
      }

      if (!actionResult?.combatStats) {
        return toAnswer({ result: fallbackActionResult(body), invalid: true });
      }

      // Validate that party/enemies are actual arrays — AI may return null, a string, or omit them
      const cs = actionResult.combatStats as Record<string, unknown>;
      if (!Array.isArray(cs.party)) cs.party = combatStats.party;
      if (!Array.isArray(cs.enemies)) cs.enemies = combatStats.enemies;

      // Sanitize playerActions — AI may return attacks/items as strings or omit them
      if (actionResult.playerActions && typeof actionResult.playerActions === "object") {
        const pa = actionResult.playerActions as Record<string, unknown>;
        if (!Array.isArray(pa.attacks)) pa.attacks = playerActions?.attacks ?? [];
        if (!Array.isArray(pa.items)) pa.items = playerActions?.items ?? [];
      }

      // Ensure enemyActions / partyActions are arrays
      if (!Array.isArray(actionResult.enemyActions)) actionResult.enemyActions = [];
      if (!Array.isArray(actionResult.partyActions)) actionResult.partyActions = [];

      // Ensure narrative is a string
      if (typeof actionResult.narrative !== "string") actionResult.narrative = "";

      return toAnswer({ result: actionResult });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      return toAnswer({ error: `Encounter action failed: ${message}` }, 500);
    }
  }

  /** `cancelled` is read once the summary is written, as the route always read its request's signal. */
  async function summarizeEncounter(body: EncounterSummaryRequest, cancelled: () => boolean): Promise<EncounterAnswer> {
    const { chatId, connectionId, encounterLog, result: combatResult, settings } = body;

    try {
      const chat = await chats.getById(chatId);
      if (!chat) return toAnswer({ error: "Chat not found" }, 404);

      const { conn, baseUrl } = await resolveEncounterConnection(connections, connectionId, chat);
      const provider = createLLMProvider(
        conn.provider,
        baseUrl,
        conn.apiKey,
        conn.maxContext,
        conn.openrouterProvider,
        conn.maxTokensOverride,
        conn.claudeFastMode === "true",
        conn.treatAsLocalEndpoint === "true",
        conn.defaultParameters,
        conn.id,
      );

      const characterIds: string[] = JSON.parse(chat.characterIds as string);
      const characterCtx = await buildCharacterContext(chars, characterIds, chat.id);
      const { personaName, personaCtx } = withStandIn(
        await buildPersonaContext(chars, chat.personaId ?? null, chat.mode, chat.personaCharacterId, chat.id),
        readChatMeta(chat.metadata),
      );

      const prompt = buildSummaryPrompt(
        personaName,
        personaCtx,
        characterCtx,
        encounterLog,
        combatResult,
        settings.summaryNarrative,
      );

      const storedOptions = resolveStoredChatOptions(conn.defaultParameters, conn.provider, conn.model);
      const result = await provider.chatComplete(prompt, {
        model: conn.model,
        ...storedOptions,
        temperature: storedOptions.temperature ?? 0.9,
        enableThinking: !!storedOptions.reasoningEffort && storedOptions.reasoningEffort !== "none",
        maxTokens: withAlwaysOnThinkingHeadroom({
          provider: conn.provider,
          model: conn.model ?? "",
          maxTokens: resolveStoredMaxTokens(conn.defaultParameters, 8192),
          reasoningEffort: storedOptions.reasoningEffort,
          maxTokensOverride: conn.maxTokensOverride,
        }),
      });

      if (!result.content) {
        return toAnswer({ error: "No response from AI for summary" }, 502);
      }

      const summary = result.content.replace(/\[FIGHT CONCLUDED\]\s*/i, "").trim();

      // #9117: the window was closed, or its request dropped, while the summary was written: it is not added, and the
      // chat is left as a fight that ended, not one still marked in progress.
      if (cancelled()) {
        await chats.patchMetadata(chatId, { encounterActive: false }, { touchUpdatedAt: false }).catch(() => undefined);
        return toAnswer({ error: "Summary cancelled" }, 499);
      }

      // Save the summary as a narrator message (not attributed to a specific character)
      const msg = await chats.createMessage({
        chatId,
        role: "assistant",
        characterId: null,
        content: summary,
      });

      await chats.patchMetadata(chatId, { encounterActive: false }, { touchUpdatedAt: false });

      return toAnswer({ summary, messageId: msg?.id ?? "" });
    } catch (err) {
      // #9117: the fight this summary belongs to is over either way; a failed write leaves the chat marked in
      // progress otherwise, and the next attempt would find a fight that never ended (Dottore LOW).
      await chats.patchMetadata(chatId, { encounterActive: false }, { touchUpdatedAt: false }).catch(() => undefined);
      const message = err instanceof Error ? err.message : "Unknown error";
      return toAnswer({ error: `Encounter summary failed: ${message}` }, 500);
    }
  }

  return { setUpEncounter, runEncounterAction, summarizeEncounter };
}
