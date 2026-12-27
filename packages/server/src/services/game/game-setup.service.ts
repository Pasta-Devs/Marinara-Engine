// Game: making a game (#10605): the new game's chat, the world setup model call and its JSON repair, and the start.
// They answer through a GenerationOutput, so a Game room drives them as the routes do.
import {
  type RPGStatsConfig,
  type GameSetupConfig,
  readPersonaFields,
  type RulesetDefinition,
  type GameMap,
  normalizeRpgStatPools,
  copyRulesetSheetForGame,
  type GameNpc,
  gameRouteCreateGameSchema,
  resolveGameSpatialMapDraftOptions,
  type RulesetRef,
  isCommunityRulesetId,
  rulesetLayerSelectionIssues,
  rulesetAllowsCombatStyle,
  rulesetCombatStyles,
  type GameIntro,
  BUILT_IN_AGENT_IDS,
  STORYBOARD_AGENT_ID,
  experiencePeopleLore,
  createLorebookEntrySchema,
  resolveGameImageDynamicPromptEnabled,
  isJsonRecord,
  gameRouteSetupSchema,
  gameIntroFor,
  readGameIntro,
  gameStoryFromMetadata,
  readGameIntroChoice,
  resolveGameStoryStyle,
  resolveGameViolenceLevel,
  resolveGameContentBoundaries,
  gameWorldKitFromMetadata,
  extractLeadingThinkingBlocks,
  gameRouteJsonRepairApplySchema,
  gameRouteGameStartSchema,
} from "@marinara-engine/shared";
import { type StoredChatRecord, parseMeta, parseJSON, parseChatCharacterIds } from "./game-chat-records.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { resolveGameRuleset, loadRulesetRegistry, createRulesetRef } from "./ruleset-registry.service.js";
import { logger, logDebugOverride } from "../../lib/logger.js";
import { normalizeCharacterLookupName } from "./name-normalization.js";
import {
  currentRoomGeneration,
  roomHostIdentity,
  roomRosterPrompt,
  resolveRoomGenerationPolicy,
} from "../multiplayer/generation-policy.js";
import { sanitizeGameHudWidgets, normalizeHudWidgetValues } from "./session-conclusion.js";
import {
  buildInitialGameMapPatch,
  resolveInitialMapLocationName,
  HIERARCHICAL_MAPS_AGENT_ID,
  resolveGameStartWorldMapPatch,
} from "./world-map-mode.js";
import { findCharAvatarFuzzy } from "./npc-avatar-utils.js";
import { normalizeGeneratedGameCharacterCard } from "./game-party-roster.js";
import { withCardTemperament } from "./party-temperament.service.js";
import { gameSetupBlueprintSchema, validateGameSetupPayload } from "./game-setup-blueprint.js";
import { z } from "zod";
import { createChatsStorage } from "../storage/chats.storage.js";
import { type CreateGameRequest, assertRoomGameOperation, type SetupGameRequest } from "../multiplayer/game-runtime.js";
import { type GenerationOutput, rejectGenerationOutput, createGenerationEventSink } from "../../routes/generate/sse.js";
import { validationDetails } from "../../middleware/error-handler.js";
import { isOverworldGamesEnabled, getChatGenerationTimeoutMs } from "../../config/runtime-config.js";
import { normalizeStoryboardKeyframeCount } from "./game-storyboards.js";
import { getCustomAgentImportPolicy } from "../agents/custom-agent-import-policy.service.js";
import { gameStyleWorldIssue, readNewGameWorld, saveGameWorldSnapshot, loadGameWorld } from "./game-world.service.js";
import { type MapPack, readMapPack, mapPackLockIssue } from "./map-pack.service.js";
import { capabilityPackageManager } from "../capability-packages/package-manager.service.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { resolveInitialGameGmConnectionId, formatInitialGameGmConnectionError } from "./initial-game-setup.js";
import {
  type StoredGenerationParameters,
  parseStoredGenerationParameters,
  mergeStoredGenerationParameters,
  snapshotInitialSetupConnection,
  resolveConnection,
  createGameMainProvider,
  resolveStoredGameGenerationParameters,
  GAME_SETUP_DEFAULT_OUTPUT_TOKENS,
  createResponseAbortTracker,
  gameGenOptions,
  runGameChatComplete,
  isLikelyTruncatedJsonResponse,
  isLengthFinishReason,
} from "./game-generation-runtime.js";
import { createGameWorldSnapshotsStorage } from "../storage/game-world-snapshots.storage.js";
import { createLorebooksStorage } from "../storage/lorebooks.storage.js";
import type { ActiveAgentRun } from "../../routes/generate/retry-agents-route.js";
import {
  GameRouteRefusal,
  sendJsonRepairError,
  buildJsonRepairPayload,
  sendGameSetupApplyError,
} from "./game-request-results.js";
import { chats as chatsTable } from "../../db/schema/index.js";
import { now } from "../../utils/id-generator.js";
import { eq } from "../../db/file-query.js";
import { buildPromptMacroContext, resolveMacrosWithVariableSnapshot, setLorebookEntryCounts } from "../prompt/index.js";
import { resolveLorebookScopeExclusions } from "../lorebook/game-lorebook-scope.js";
import { processLorebooks } from "../lorebook/index.js";
import type { ChatMessage, ChatOptions, ChatCompletionResult } from "../llm/base-provider.js";
import { buildSetupPrompt } from "./gm-prompts.js";
import { clampGenerationMaxOutputTokens } from "../generation/output-token-limits.js";
import { createGameMetaLoaders } from "./game-meta-loaders.js";
import type { DB } from "../../db/connection.js";

export function createGameSetup(db: DB, getActiveGenerations: () => Map<string, ActiveAgentRun> | undefined) {
  const { loadGameAvatarLookup, buildHydratedGameMeta } = createGameMetaLoaders(db);

  type SetupRpgContext = {
    partyRpgStats: Record<string, RPGStatsConfig>;
    personaRpgStats: RPGStatsConfig | null;
    personaName: string | null;
  };

  const loadSetupRpgContext = async (
    chat: NonNullable<StoredChatRecord>,
    setupConfig: GameSetupConfig,
  ): Promise<SetupRpgContext> => {
    const characters = createCharactersStorage(db);
    const partyRpgStats: SetupRpgContext["partyRpgStats"] = {};
    for (const pcId of setupConfig.partyCharacterIds) {
      const pc = await characters.getById(pcId);
      if (!pc) continue;
      const data = typeof pc.data === "string" ? JSON.parse(pc.data) : pc.data;
      if (data.extensions?.rpgStats?.enabled) {
        partyRpgStats[data.name] = data.extensions.rpgStats;
      }
    }

    let personaRpgStats: SetupRpgContext["personaRpgStats"] = null;
    let personaName: string | null = null;
    if (chat.personaId || setupConfig.personaId) {
      const persona = await characters
        .getPersona(chat.personaId || setupConfig.personaId!, chat.id)
        .then((row) => (row ? readPersonaFields(row) : null));
      if (persona) {
        personaName = persona.name;
        try {
          const statsData = persona.personaStats ?? null;
          if (statsData?.rpgStats?.enabled) {
            personaRpgStats = statsData.rpgStats;
          }
        } catch {
          /* skip */
        }
      }
    }

    return { partyRpgStats, personaRpgStats, personaName };
  };

  /** The party's and the persona's stored sheets for the game's pinned ruleset, by normalized
   *  name, which is how a generated card is matched to its source everywhere else in setup. Null
   *  when the game has no ruleset or the install cannot honour the pin. Read here, once, so both
   *  setup entry points copy sheets the same way. */
  const loadSetupRulesetSheets = async (
    chatId: string,
    chatPersonaId: string | null,
    meta: Record<string, unknown>,
    setupConfig: GameSetupConfig | null,
    /** The chat's own members, which may hold some the setup's party never named: one added from
     *  the Characters panel before the world was created. */
    chatCharacterIds: readonly string[] = [],
  ): Promise<{ definition: RulesetDefinition; stored: Map<string, unknown>; names: Map<string, string> } | null> => {
    if (meta.gameRuleset == null) return null;
    // loadRulesetRegistry never throws (a failed read is an empty registry) and resolving is pure,
    // so an install that cannot honour the pin arrives here as a status, not as an exception.
    const pinned = resolveGameRuleset(meta, await loadRulesetRegistry());
    if (pinned.status !== "ok") {
      logger.warn("[game/setup] Chat %s is pinned to a ruleset that is not available; no sheets were copied", chatId);
      return null;
    }
    const rulesetId = pinned.definition.id;
    const characters = createCharactersStorage(db);
    const stored = new Map<string, unknown>();
    // Each sheet's character as named, so one the setup left out can still be given a card.
    const names = new Map<string, string>();
    const members = new Set([
      ...(setupConfig?.partyCharacterIds ?? []),
      ...chatCharacterIds.filter((id) => !id.startsWith("npc:")),
    ]);
    for (const pcId of members) {
      const pc = await characters.getById(pcId);
      if (!pc) continue;
      try {
        const data = typeof pc.data === "string" ? JSON.parse(pc.data) : pc.data;
        const sheet = data?.extensions?.rulesetSheets?.[rulesetId];
        if (typeof data?.name !== "string" || !data.name.trim()) continue;
        // Every member is named, so one the setup left out still gets a card, on a blank sheet
        // where they have none of their own.
        names.set(normalizeCharacterLookupName(data.name), data.name);
        if (sheet) stored.set(normalizeCharacterLookupName(data.name), sheet);
      } catch {
        /* an unreadable card simply has no sheet to copy */
      }
    }
    const personaId = chatPersonaId || setupConfig?.personaId;
    const persona = currentRoomGeneration()
      ? null
      : personaId
        ? await characters.getPersona(personaId, chatId).then((row) => (row ? readPersonaFields(row) : null))
        : null;
    if (persona) {
      try {
        const stats = persona.personaStats ?? null;
        const sheet = stats?.rulesetSheets?.[rulesetId];
        // The persona is the player, so its sheet wins a name it shares with a party member.
        if (sheet) {
          stored.set(normalizeCharacterLookupName(persona.name), sheet);
          names.set(normalizeCharacterLookupName(persona.name), persona.name);
        }
      } catch {
        /* skip */
      }
    }
    return { definition: pinned.definition, stored, names };
  };

  const applyGameSetupPayload = async (args: {
    chatId: string;
    chatPersonaId: string | null;
    chatCharacterIds: string[];
    meta: Record<string, unknown>;
    setupData: Record<string, unknown>;
    rpgContext: SetupRpgContext;
    /** Runs right before the world is saved; a throw saves nothing. */
    beforeSave?: () => void;
  }) => {
    const { chatId, meta, setupData, rpgContext } = args;
    const setupConfig = (meta.gameSetupConfig as GameSetupConfig | null) ?? null;
    const customHudWidgets = sanitizeGameHudWidgets(setupConfig?.customHudWidgets);
    const updates: Record<string, unknown> = { ...meta, gameSessionStatus: "ready" };
    let generatedStartingMap: GameMap | null = null;
    if (setupData.worldOverview) updates.gameWorldOverview = setupData.worldOverview as string;
    if (setupData.storyArc) updates.gameStoryArc = setupData.storyArc as string;
    if (setupData.plotTwists) updates.gamePlotTwists = setupData.plotTwists as string[];

    // Persist LLM-generated art style into the setup config for consistent image generation.
    if (setupData.artStylePrompt && typeof setupData.artStylePrompt === "string") {
      const generatedArtStylePrompt = setupData.artStylePrompt.trim().slice(0, 500);
      const cfgCopy = {
        ...(updates.gameSetupConfig as Record<string, unknown>),
        artStylePrompt: generatedArtStylePrompt,
        generatedArtStylePrompt,
        useCampaignArtStyle: true,
      };
      updates.gameSetupConfig = cfgCopy;
    }
    if (setupData.startingMap) {
      const raw = setupData.startingMap as Record<string, unknown>;
      const regions = (raw.regions as Array<Record<string, unknown>>) ?? [];
      if (regions.length > 0) {
        const nodes = regions.map((r, i) => {
          const angle = (2 * Math.PI * i) / regions.length - Math.PI / 2;
          const radius = 35;
          return {
            id: (r.id as string) || `region_${i + 1}`,
            emoji:
              r.type === "town"
                ? "🏘️"
                : r.type === "wilderness"
                  ? "🌲"
                  : r.type === "dungeon"
                    ? "🏰"
                    : r.type === "building"
                      ? "🏛️"
                      : r.type === "camp"
                        ? "⛺"
                        : "📍",
            label: (r.name as string) || `Region ${i + 1}`,
            x: Math.round(50 + radius * Math.cos(angle)),
            y: Math.round(50 + radius * Math.sin(angle)),
            discovered: (r.discovered as boolean) ?? i === 0,
            description: (r.description as string) || undefined,
          };
        });
        const edgeSet = new Set<string>();
        const edges: Array<{ from: string; to: string }> = [];
        for (const r of regions) {
          const id = (r.id as string) || "";
          const connected = (r.connectedTo as string[]) ?? [];
          for (const target of connected) {
            const key = [id, target].sort().join("→");
            if (!edgeSet.has(key)) {
              edgeSet.add(key);
              edges.push({ from: id, to: target });
            }
          }
        }
        const map: GameMap = {
          type: "node",
          name: (raw.name as string) || "Starting Area",
          description: (raw.description as string) || "",
          nodes,
          edges,
          partyPosition: nodes[0]?.id || "region_1",
        };
        generatedStartingMap = map;
      } else {
        generatedStartingMap = raw as unknown as GameMap;
      }
    }
    if (generatedStartingMap) {
      Object.assign(updates, buildInitialGameMapPatch(updates, setupConfig, generatedStartingMap));
    }
    if (setupData.startingNpcs) {
      const charAvatarByName = await loadGameAvatarLookup(meta, args.chatCharacterIds);

      const usedNpcNames = new Set<string>();
      const uniqueNpcName = (rawName: string, fallbackName: string) => {
        const base = rawName.trim() || fallbackName;
        let candidate = base;
        let suffix = 2;
        while (usedNpcNames.has(candidate.toLowerCase())) {
          candidate = `${base} ${suffix}`;
          suffix += 1;
        }
        usedNpcNames.add(candidate.toLowerCase());
        return candidate;
      };

      const npcs = Array.from(setupData.startingNpcs as unknown[]).map((value, i) => {
        const n = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
        const rawName = typeof n.name === "string" ? n.name : "";
        const name = uniqueNpcName(rawName, `NPC ${i + 1}`);
        const description = typeof n.description === "string" ? n.description : "";
        return {
          id: crypto.randomUUID(),
          name,
          emoji: typeof n.emoji === "string" && n.emoji ? n.emoji : "🧑",
          description,
          descriptionSource: description ? "model" : undefined,
          gender: typeof n.gender === "string" ? n.gender : null,
          pronouns: typeof n.pronouns === "string" ? n.pronouns : null,
          location:
            typeof n.location === "string" && n.location
              ? resolveInitialMapLocationName(generatedStartingMap, n.location)
              : "Unknown",
          reputation: typeof n.reputation === "number" ? n.reputation : 0,
          notes: [] as string[],
          avatarUrl: findCharAvatarFuzzy(name, charAvatarByName) ?? undefined,
        };
      });
      updates.gameNpcs = npcs;
    }

    if (setupData.partyArcs && Array.isArray(setupData.partyArcs)) {
      const arcs = (setupData.partyArcs as Array<Record<string, unknown>>)
        .map((a) => ({
          name: (a.name as string) || "",
          arc: (a.arc as string) || "",
          goal: (a.goal as string) || "",
        }))
        .filter((a) => a.name && a.arc);
      if (arcs.length > 0) updates.gamePartyArcs = arcs;
    }

    const setupSheets =
      meta.gameRuleset != null
        ? await loadSetupRulesetSheets(chatId, args.chatPersonaId, meta, setupConfig, args.chatCharacterIds)
        : null;
    if ((setupData.characterCards && Array.isArray(setupData.characterCards)) || (setupSheets?.names.size ?? 0) > 0) {
      const rulesetSheets = setupSheets;
      const generated = Array.isArray(setupData.characterCards)
        ? (setupData.characterCards as Array<Record<string, unknown>>)
        : [];
      // A party member with a sheet the Game Master's setup left out still gets a card, or their
      // sheet would never reach the game.
      const carded = new Set(
        generated.flatMap((card) => (typeof card.name === "string" ? [normalizeCharacterLookupName(card.name)] : [])),
      );
      const missing = [...(rulesetSheets?.names ?? new Map<string, string>())]
        .filter(([key]) => !carded.has(key))
        .map(([, name]) => ({ name }) as Record<string, unknown>);
      const cards = [...generated, ...missing]
        .map((c) => {
          const name = (c.name as string) || "";
          const normalizedCard = normalizeGeneratedGameCharacterCard(c, name);
          const normalizedCardName = normalizeCharacterLookupName(name);
          const charStats =
            rpgContext.partyRpgStats[name] ??
            Object.entries(rpgContext.partyRpgStats).find(
              ([partyName]) => normalizeCharacterLookupName(partyName) === normalizedCardName,
            )?.[1] ??
            null;
          const isPersona =
            rpgContext.personaName && normalizedCardName === normalizeCharacterLookupName(rpgContext.personaName);
          const rpg = isPersona ? rpgContext.personaRpgStats : charStats;
          return withCardTemperament(
            {
              ...normalizedCard,
              rpgStats: rpg
                ? {
                    attributes: rpg.attributes,
                    hp: { value: rpg.hp.max, max: rpg.hp.max },
                    pools: normalizeRpgStatPools(rpg),
                  }
                : undefined,
              // The game's own copy of the starting build, or a blank one, so every card has a sheet.
              ...(rulesetSheets
                ? {
                    rulesetSheet: copyRulesetSheetForGame(
                      rulesetSheets.definition,
                      rulesetSheets.stored.get(normalizedCardName),
                    ),
                  }
                : {}),
            },
            c.temperament,
          );
        })
        .filter((c) => c.name);
      if (cards.length > 0) updates.gameCharacterCards = cards;
    }

    if (setupData.blueprint) {
      const blueprintSchema = gameSetupBlueprintSchema;

      const normalizeStatBlocks = (widgets: Array<{ type: string; config: Record<string, unknown> }>) => {
        for (const w of widgets) {
          if (w.type === "stat_block" && w.config.stats) {
            const raw = w.config.stats;
            if (Array.isArray(raw)) {
              w.config.stats = raw.map((s: Record<string, unknown>) => ({
                name: String((s as Record<string, unknown>).name ?? (s as Record<string, unknown>).key ?? ""),
                value: (s as Record<string, unknown>).value ?? 0,
              }));
            } else if (typeof raw === "object" && raw !== null) {
              w.config.stats = Object.entries(raw as Record<string, unknown>).map(([k, v]) => ({
                name: k,
                value: v ?? 0,
              }));
            }
          }
        }
      };
      const parsed = blueprintSchema.safeParse(setupData.blueprint);
      if (parsed.success) {
        normalizeStatBlocks(parsed.data.hudWidgets);
        normalizeHudWidgetValues(parsed.data.hudWidgets);
        updates.gameBlueprint = parsed.data;
      } else {
        // Last-ditch recovery: keep the user's HUD widgets even if campaignPlan
        // or other sections of the blueprint are malformed. Without this, a
        // single bad field anywhere drops the whole widget set and Start Game
        // proceeds with no HUD — a confusing failure mode for the user.
        logger.warn(
          { issues: parsed.error.issues },
          "[game/setup] blueprintSchema validation failed; attempting hudWidgets-only recovery",
        );
        const hudOnly = z.object({ hudWidgets: blueprintSchema.shape.hudWidgets }).safeParse({
          hudWidgets: (setupData.blueprint as { hudWidgets?: unknown })?.hudWidgets,
        });
        if (hudOnly.success && hudOnly.data.hudWidgets.length > 0) {
          normalizeStatBlocks(hudOnly.data.hudWidgets);
          normalizeHudWidgetValues(hudOnly.data.hudWidgets);
          updates.gameBlueprint = { hudWidgets: hudOnly.data.hudWidgets };
        }
      }
    }

    if (customHudWidgets.length > 0) {
      const currentBlueprint =
        updates.gameBlueprint && typeof updates.gameBlueprint === "object" && !Array.isArray(updates.gameBlueprint)
          ? (updates.gameBlueprint as Record<string, unknown>)
          : {};
      updates.gameBlueprint = { ...currentBlueprint, hudWidgets: customHudWidgets };
      updates.gameWidgetState = customHudWidgets;
      const currentSetupConfig =
        updates.gameSetupConfig &&
        typeof updates.gameSetupConfig === "object" &&
        !Array.isArray(updates.gameSetupConfig)
          ? (updates.gameSetupConfig as Record<string, unknown>)
          : (setupConfig ?? {});
      updates.gameSetupConfig = {
        ...currentSetupConfig,
        enableCustomWidgets: true,
        customHudWidgets,
      };
    }

    const hydratedUpdates = await buildHydratedGameMeta(chatId, updates);
    // The Journal may have changed or reset the GM voice during setup. Leave it to the queued chat metadata.
    delete hydratedUpdates.gameGmVoice;
    args.beforeSave?.();
    await createChatsStorage(db).patchMetadata(chatId, hydratedUpdates);

    return {
      setup: setupData,
      worldOverview: (setupData.worldOverview as string) || null,
      gameNpcs: (hydratedUpdates.gameNpcs as GameNpc[] | undefined) ?? [],
    };
  };

  const executeCreateGame = async (input: CreateGameRequest, reply: GenerationOutput) => {
    logger.info("[game/create] Received request");
    const parsed = gameRouteCreateGameSchema.safeParse(input);
    if (!parsed.success) {
      const [issue] = validationDetails(parsed.error.issues);
      return rejectGenerationOutput(reply, 400, {
        error: `Invalid game setup: ${issue?.message ?? "invalid settings"}`,
      });
    }
    const parsedCreateGameInput = parsed.data;
    // Overworld games are locked on this server (MARINARA_OVERWORLD_GAMES): a game with a setting kit or a
    // world is refused, so only Classic games are made.
    if (
      !isOverworldGamesEnabled() &&
      (parsedCreateGameInput.setupConfig.worldKit ||
        parsedCreateGameInput.setupConfig.world ||
        parsedCreateGameInput.setupConfig.gameStyle === "overworld")
    ) {
      return rejectGenerationOutput(reply, 403, {
        error: "Overworld games are not available on this server yet.",
        code: "overworld_locked",
      });
    }
    const { name, connectionId, promptPresetId, chatId, preferences, shareLabels } = parsedCreateGameInput;
    const normalizedSpatialMapDraftOptions =
      parsedCreateGameInput.setupConfig.spatialMapDraftSize !== undefined ||
      parsedCreateGameInput.setupConfig.spatialMapTargetLocationCount !== undefined
        ? resolveGameSpatialMapDraftOptions(
            parsedCreateGameInput.setupConfig.spatialMapDraftSize,
            parsedCreateGameInput.setupConfig.spatialMapTargetLocationCount,
          )
        : null;
    const selectedPromptPresetId = promptPresetId || parsedCreateGameInput.setupConfig.promptPresetId || null;
    const customHudWidgets = sanitizeGameHudWidgets(parsedCreateGameInput.setupConfig.customHudWidgets);
    const gameSystemPrompt = parsedCreateGameInput.setupConfig.gameSystemPrompt?.trim() || null;
    const gameSpecialInstructions = parsedCreateGameInput.setupConfig.gameSpecialInstructions?.trim() || null;
    const storyboardKeyframeCount = normalizeStoryboardKeyframeCount(
      parsedCreateGameInput.setupConfig.gameStoryboardKeyframeCount,
    );
    const storyboardIllustrationsPreference =
      parsedCreateGameInput.setupConfig.gameStoryboardAutoIllustrationsEnabled !== false;
    const storyboardsEnabledPreference = parsedCreateGameInput.setupConfig.gameStoryboardsEnabled !== false;
    const visualGenerationEnabled =
      parsedCreateGameInput.setupConfig.enableSpriteGeneration === true ||
      parsedCreateGameInput.setupConfig.gameStoryboardAutoIllustrationsEnabled === true ||
      parsedCreateGameInput.setupConfig.gameStoryboardAutoGenerationEnabled === true;
    const storyboardIllustrationsEnabled =
      storyboardsEnabledPreference &&
      visualGenerationEnabled &&
      (storyboardIllustrationsPreference ||
        parsedCreateGameInput.setupConfig.gameStoryboardAutoGenerationEnabled === true);
    const storyboardAnimationsEnabled =
      storyboardIllustrationsEnabled &&
      parsedCreateGameInput.setupConfig.gameStoryboardAutoGenerationEnabled === true &&
      !!parsedCreateGameInput.setupConfig.videoConnectionId;
    const requestedWorldMapMode =
      parsedCreateGameInput.setupConfig.gameWorldMapMode ??
      (parsedCreateGameInput.setupConfig.enableAgents === true &&
      Boolean(parsedCreateGameInput.setupConfig.spatialMapInstructions?.trim())
        ? "hierarchical"
        : "standard");
    // A ruleset is pinned once, here, from what is installed right now. A ruleset the install
    // does not have is refused rather than dropped, because silently starting the game on other
    // rules is the one outcome the player did not choose.
    let gameRuleset: RulesetRef | null = null;
    if (parsedCreateGameInput.setupConfig.ruleset) {
      const requestedRulesetId = parsedCreateGameInput.setupConfig.ruleset.id;
      // Imported rulesets follow the custom Agent import policy: with imports off they are hidden
      // from NEW games. Resolution never consults the policy, so a game that already pinned one
      // keeps running — turning the switch off must not break somebody's campaign.
      if (isCommunityRulesetId(requestedRulesetId) && !(await getCustomAgentImportPolicy(db)).enabled) {
        return rejectGenerationOutput(reply, 400, {
          error: "Imported rulesets are turned off in Settings, so a new game cannot start on one.",
          code: "ruleset_imports_disabled",
        });
      }
      const registered = (await loadRulesetRegistry(db)).get(requestedRulesetId);
      if (!registered) {
        return rejectGenerationOutput(reply, 400, {
          error: `The ruleset "${requestedRulesetId}" is not installed.`,
          code: "ruleset_not_installed",
        });
      }
      // The layer toggles are the player's choice and are frozen into the pin here, beside the
      // version, so the rules of a game never move under it. A selection this definition cannot
      // honour is refused rather than quietly dropped: the game would otherwise start on rules the
      // player did not pick. Keys the Engine does not know are carried through untouched.
      const requestedOptions = parsedCreateGameInput.setupConfig.ruleset.options;
      const [layerIssue] = rulesetLayerSelectionIssues(registered.definition, requestedOptions);
      if (layerIssue) {
        return rejectGenerationOutput(reply, 400, { error: layerIssue.message, code: layerIssue.code });
      }
      // A ruleset may name the combat styles its games play (1.379): one it leaves out is refused, as a
      // layer it cannot honour is, rather than played on rules the ruleset said it does not fit.
      if (!rulesetAllowsCombatStyle(registered.definition, parsedCreateGameInput.setupConfig.combatStyle)) {
        return rejectGenerationOutput(reply, 400, {
          error: `The ruleset "${registered.definition.name}" plays battles only as ${rulesetCombatStyles(registered.definition)!.join(", ")}.`,
          code: "combat_style_not_allowed",
        });
      }
      gameRuleset = { ...createRulesetRef(registered), options: requestedOptions };
    }
    // A world is made in its kit's words, by this Engine's generator, or kept as another
    // generator made it; with its story. The same checks as a world added to an older game.
    const styleIssue = gameStyleWorldIssue(parsedCreateGameInput.setupConfig);
    if (styleIssue) return rejectGenerationOutput(reply, 400, { error: styleIssue, code: "world_invalid" });
    const newWorld = readNewGameWorld(parsedCreateGameInput.setupConfig);
    if (!newWorld.ok) return rejectGenerationOutput(reply, 400, { error: newWorld.error, code: newWorld.code });
    const { gameWorld, snapshot: sentSnapshot, story: gameStory } = newWorld;
    if (newWorld.worldKit) parsedCreateGameInput.setupConfig.worldKit = newWorld.worldKit;
    // An Experience's map pack locks the game to its kit, and to one of its worlds when
    // it ships any; a pack that does not read keeps the Experience from starting a game, with the reason.
    let mapPack: MapPack | null = null;
    // The Experience's own intro (1.372), kept with the game as it was when the game began, so its lock
    // holds whatever the package does later.
    let experienceIntro: GameIntro | null = null;
    const experienceId = parsedCreateGameInput.setupConfig.gameExperienceId;
    if (experienceId) {
      experienceIntro = (await capabilityPackageManager.experienceSetupDefaults(experienceId))?.intro ?? null;
      const read = await readMapPack(experienceId);
      if (read && !read.ok) {
        return rejectGenerationOutput(reply, 400, {
          error: `Marinara could not read this Experience's map pack: ${read.reason}`,
          code: "map_pack_invalid",
        });
      }
      if (read?.ok) {
        const issue = mapPackLockIssue(read.pack, {
          worldKit: parsedCreateGameInput.setupConfig.worldKit,
          world: gameWorld,
          story: gameStory,
        });
        if (issue) return rejectGenerationOutput(reply, 400, { error: issue, code: "map_pack_locked" });
        mapPack = read.pack;
      }
    }
    const { worldSnapshot: _sentSnapshot, ...setupInput } = parsedCreateGameInput.setupConfig;
    const setupConfig: GameSetupConfig = {
      ...setupInput,
      // Every new game plays MRPG: Legacy stays only in games made before, whatever a
      // client or an imported setup sends. A ruleset game plays its ruleset's sheets regardless.
      marinaraClasses: true,
      ...(gameRuleset ? { ruleset: gameRuleset } : {}),
      // The setup's own copy carries the world as read, never the brief as sent, nor its snapshot.
      world: gameWorld ?? undefined,
      story: gameStory ?? undefined,
      gameWorldMapMode:
        requestedWorldMapMode === "hierarchical" && parsedCreateGameInput.setupConfig.enableAgents === true
          ? "hierarchical"
          : "standard",
      ...(normalizedSpatialMapDraftOptions
        ? {
            spatialMapDraftSize: normalizedSpatialMapDraftOptions.size,
            spatialMapTargetLocationCount: normalizedSpatialMapDraftOptions.targetLocationCount,
          }
        : {}),
      enableSpriteGeneration: visualGenerationEnabled || undefined,
      gameStoryboardAutoIllustrationsEnabled: visualGenerationEnabled
        ? storyboardIllustrationsEnabled
        : parsedCreateGameInput.setupConfig.gameStoryboardAutoIllustrationsEnabled,
      gameStoryboardAutoGenerationEnabled: storyboardAnimationsEnabled || undefined,
      gameStoryboardsEnabled:
        parsedCreateGameInput.setupConfig.gameStoryboardsEnabled ??
        (storyboardIllustrationsEnabled || storyboardAnimationsEnabled),
      gameStoryboardKeyframeCount: storyboardKeyframeCount,
      enableCustomWidgets:
        parsedCreateGameInput.setupConfig.enableCustomWidgets !== false || customHudWidgets.length > 0,
      customHudWidgets: customHudWidgets.length > 0 ? customHudWidgets : undefined,
      gameSystemPrompt,
      gameSpecialInstructions,
    };
    // Only a card from Personas plays a Game (#10015): the picker offers only those, so a card from Characters
    // here is a stale or hand-made setup. A missing card is no player, as before.
    if (setupConfig.personaId) {
      const playerCard = await createCharactersStorage(db).getById(setupConfig.personaId);
      if (playerCard && playerCard.library !== "persona") {
        return rejectGenerationOutput(reply, 400, { error: "Only a card from Personas can be the Game player." });
      }
    }
    const chats = createChatsStorage(db);
    const connectionStorage = createConnectionsStorage(db);

    const gameId = crypto.randomUUID();

    // Reuse an existing chat if one was already created (e.g. from sidebar)
    let sessionChat: Awaited<ReturnType<typeof chats.getById>>;
    if (chatId) {
      sessionChat = await chats.getById(chatId);
      if (!sessionChat) throw new Error("Chat not found");
      assertRoomGameOperation(sessionChat);
      // Update the chat to have game-mode fields
      // Use only the persona explicitly selected in the wizard (null = no persona)
      await chats.update(chatId, {
        name: name || sessionChat.name || "New Game",
        characterIds: setupConfig.partyCharacterIds,
        groupId: gameId,
        connectionId: connectionId || sessionChat.connectionId,
        personaId: setupConfig.personaId ?? null,
        promptPresetId: selectedPromptPresetId,
      });
      sessionChat = await chats.getById(chatId);
    } else {
      sessionChat = await chats.create({
        name: name || "New Game",
        mode: "game",
        characterIds: setupConfig.partyCharacterIds,
        groupId: gameId,
        personaId: setupConfig.personaId || null,
        promptPresetId: selectedPromptPresetId,
        connectionId: connectionId || null,
      });
    }
    if (!sessionChat) throw new Error("Failed to create game session chat");

    const resolvedGmConnectionId = resolveInitialGameGmConnectionId(connectionId, sessionChat.connectionId);
    let defaultGenerationParameters: StoredGenerationParameters | null = null;
    if (resolvedGmConnectionId && resolvedGmConnectionId !== "random") {
      const conn = await connectionStorage.getById(resolvedGmConnectionId);
      defaultGenerationParameters = parseStoredGenerationParameters(conn?.defaultParameters);
    }

    const sessionMeta = parseMeta(sessionChat.metadata);
    const setupActiveAgentIds = [
      ...(setupConfig.enableSpotifyDj ? ["spotify"] : []),
      ...(setupConfig.gameWorldMapMode === "hierarchical" ? [HIERARCHICAL_MAPS_AGENT_ID] : []),
      ...(setupConfig.enableSpriteGeneration ? [BUILT_IN_AGENT_IDS.ILLUSTRATOR] : []),
      ...(setupConfig.gameStoryboardsEnabled ? [STORYBOARD_AGENT_ID] : []),
    ];
    const spotifySourceType = setupConfig.spotifySourceType ?? "liked";
    const gameChatOverrides = mergeStoredGenerationParameters(
      sessionMeta.chatParameters,
      setupConfig.generationParameters,
    );
    const gameChatParameters = mergeStoredGenerationParameters(defaultGenerationParameters, gameChatOverrides);
    const snapshotConnection = async (id: string | null | undefined) => {
      if (!id) return null;
      if (id === "random") return { name: "Random connection pool", provider: "random" };
      if (id === "local") return { name: "Local scene helper", provider: "local" };
      return snapshotInitialSetupConnection(await connectionStorage.getById(id));
    };
    const [gmConnection, sceneConnection, imageConnection, videoConnection, audioConnection] = await Promise.all([
      snapshotConnection(resolvedGmConnectionId),
      snapshotConnection(setupConfig.sceneConnectionId),
      snapshotConnection(setupConfig.imageConnectionId),
      snapshotConnection(setupConfig.videoConnectionId),
      snapshotConnection(setupConfig.audioConnectionId),
    ]);
    // The world is made once, here, and kept as the chat's snapshot before any reader can see it.
    if (sentSnapshot) await createGameWorldSnapshotsStorage(db).put(sessionChat.id, sentSnapshot);
    else if (gameWorld && setupConfig.worldKit) {
      await saveGameWorldSnapshot(db, sessionChat.id, { gameWorld, gameWorldKit: setupConfig.worldKit });
    }
    // The Experience's people (1.346): what is known of them, as a lorebook of this game's own that is
    // active from the first turn. Only the people this world has; their names bring them in.
    let peopleLorebookId: string | null = null;
    const peopleWorld =
      mapPack?.people && gameWorld
        ? await loadGameWorld(db, sessionChat.id, { gameWorld, gameWorldKit: setupConfig.worldKit })
        : null;
    if (mapPack?.people && peopleWorld) {
      const lore = experiencePeopleLore(peopleWorld, mapPack.people);
      if (lore.length) {
        const lorebooksStore = createLorebooksStorage(db);
        const book = (await lorebooksStore.create({
          name: `${mapPack.name}: people`.slice(0, 200),
          description: "The people and lore of this game's Experience.",
          category: "world",
          chatId: sessionChat.id,
          enabled: true,
          tags: ["game", "experience"],
        })) as { id?: string } | null;
        if (book?.id) {
          await lorebooksStore.bulkCreateEntries(
            book.id,
            lore.map((entry) => createLorebookEntrySchema.omit({ lorebookId: true }).parse(entry)),
          );
          peopleLorebookId = book.id;
        }
      }
    }
    await chats.updateMetadata(sessionChat.id, {
      ...sessionMeta,
      gameId,
      gameSessionNumber: 1,
      gameSessionStatus: "setup",
      ...(setupConfig.autoTranslate !== undefined ? { autoTranslate: setupConfig.autoTranslate } : {}),
      ...(setupConfig.translationOutputTargetLang
        ? { translationOutputTargetLang: setupConfig.translationOutputTargetLang }
        : {}),
      gameCurrentSessionStartedAt: new Date().toISOString(),
      gameActiveState: "exploration",
      gameGmMode: setupConfig.gmMode,
      gameGmCharacterId: setupConfig.gmCharacterId || null,
      gameGmVoice: setupConfig.gmVoice ?? null,
      gamePartyCharacterIds: setupConfig.partyCharacterIds,
      gamePartyChatId: null,
      gameMap: null,
      gameMaps: [],
      activeGameMapId: null,
      gameInitialMapFallback: null,
      gamePreviousSessionSummaries: [],
      gameStoryArc: null,
      gamePlotTwists: [],
      gameDialogueChatId: null,
      gameCombatChatId: null,
      gameSceneBackground: null,
      gameSceneMusic: null,
      gameSceneAmbient: null,
      gameRecentMusic: [],
      gameRecentSpotifyTracks: [],
      gameSetupConfig: setupConfig,
      gameInitialSetup: {
        config: setupConfig,
        effectiveGenerationParameters: gameChatParameters,
        preferences: preferences.trim() || null,
        connections: {
          gm: gmConnection,
          scene: sceneConnection,
          image: imageConnection,
          video: videoConnection,
          audio: audioConnection,
        },
        labels: shareLabels,
        createdAt: new Date().toISOString(),
      },
      gameSystemPrompt,
      gameSpecialInstructions,
      gameSceneConnectionId: setupConfig.sceneConnectionId || null,
      // Chosen at creation and fixed for the game's lifetime (see GameSetupConfig).
      gameExperienceId: setupConfig.gameExperienceId || null,
      // Classic or Overworld, likewise fixed; a setup made before the choice stores none (see
      // `gameStyleFromMetadata`).
      ...(setupConfig.gameStyle ? { gameStyle: setupConfig.gameStyle } : {}),
      // The Experience's own intro message (1.372), which a locked one keeps over the setup's.
      ...(experienceIntro ? { gameExperienceIntro: experienceIntro } : {}),
      // Likewise fixed for the game's lifetime. Written only when a ruleset was chosen, so a game
      // on Marinara's own rules carries exactly the metadata it always has.
      ...(gameRuleset ? { gameRuleset } : {}),
      // The Game Master's intro message (1.339), as the setup set it; a locked Experience intro wins over it.
      ...(setupConfig.gameIntro ? { gameIntro: setupConfig.gameIntro } : {}),
      // The setting kit, likewise only when one was chosen, and the world made in its words.
      ...(setupConfig.worldKit ? { gameWorldKit: setupConfig.worldKit } : {}),
      ...(gameWorld ? { gameWorld } : {}),
      // Kept for what the game draws and plays with its pack: its tiles, creature art, music and people.
      ...(mapPack ? { gameMapPack: { packageId: mapPack.packageId } } : {}),
      ...(gameStory ? { gameStory } : {}),
      gameNpcs: [],
      enableAgents: setupConfig.enableAgents === true,
      activeAgentIds: setupActiveAgentIds,
      enableSpriteGeneration: setupConfig.enableSpriteGeneration || false,
      gameImageDynamicPromptEnabled: resolveGameImageDynamicPromptEnabled(setupConfig),
      gameImageConnectionId: setupConfig.imageConnectionId || null,
      gameVideoConnectionId: setupConfig.videoConnectionId || null,
      gameAudioConnectionId: setupConfig.audioConnectionId || null,
      gameAudioSoundEffectsEnabled: setupConfig.enableGameSoundEffects !== false,
      gameAudioMusicEnabled: setupConfig.enableGameMusic !== false,
      gameSceneVideosEnabled: false,
      gameStoryboardAutoIllustrationsEnabled: setupConfig.gameStoryboardAutoIllustrationsEnabled !== false,
      gameStoryboardAutoGenerationEnabled: setupConfig.gameStoryboardAutoGenerationEnabled === true,
      gameStoryboardsEnabled: setupConfig.gameStoryboardsEnabled,
      gameStoryboardKeyframeCount: storyboardKeyframeCount,
      gameGmPromptTemplateId: setupConfig.gameGmPromptTemplateId || null,
      gameStoryboardAnimationPromptTemplateId: setupConfig.gameStoryboardAnimationPromptTemplateId || null,
      gameStoryboardImagePromptTemplateId: setupConfig.gameStoryboardImagePromptTemplateId || null,
      gameStoryboardVideoPromptTemplateId: setupConfig.gameStoryboardVideoPromptTemplateId || null,
      gameLastSceneVideoId: null,
      activeLorebookIds: [...(setupConfig.activeLorebookIds || []), ...(peopleLorebookId ? [peopleLorebookId] : [])],
      enableCustomWidgets: setupConfig.enableCustomWidgets !== false,
      ...(customHudWidgets.length > 0 ? { gameWidgetState: customHudWidgets } : {}),
      gameUseMusicDj: setupConfig.enableSpotifyDj === true,
      gameUseSpotifyMusic: setupConfig.enableSpotifyDj === true,
      gameSpotifySourceType: spotifySourceType,
      gameSpotifyPlaylistId:
        setupConfig.enableSpotifyDj === true && spotifySourceType === "playlist"
          ? setupConfig.spotifyPlaylistId || null
          : null,
      gameSpotifyPlaylistName:
        setupConfig.enableSpotifyDj === true && spotifySourceType === "playlist"
          ? setupConfig.spotifyPlaylistName || null
          : null,
      gameSpotifyArtist:
        setupConfig.enableSpotifyDj === true && spotifySourceType === "artist"
          ? setupConfig.spotifyArtist || null
          : null,
      gameLorebookKeeperEnabled: setupConfig.enableLorebookKeeper === true,
      ...(gameChatOverrides ? { chatParameters: gameChatOverrides } : {}),
    });

    const updatedSession = await chats.getById(sessionChat.id);

    return { sessionChat: updatedSession, gameId };
  };

  // One world created at a time for a game: its setup open in two browser
  // tabs could press Create world in both, and the second is refused while the first runs.
  const setupsRunning = new Set<string>();

  const executeSetupGame = async (input: SetupGameRequest, reply: GenerationOutput, signal?: AbortSignal) => {
    const chatId = (input as { chatId?: unknown } | null)?.chatId;
    if (typeof chatId !== "string") return runSetupGame(input, reply, signal);
    if (setupsRunning.has(chatId))
      return rejectGenerationOutput(reply, 409, {
        error: "This game's world is already being created, perhaps in another tab. Wait for it to finish.",
        code: "setup_running",
      });
    // Stop (#10939) is the chat's generation Stop, POST /api/generate/abort: a closed request no longer stops the
    // model call, so a proxy that closes it cannot either. The setup is the chat's generation until it saves its world.
    const activeGenerations = getActiveGenerations();
    // Another generation holds the chat's Stop: a setup started beside it could not be stopped, and Stop would end
    // the other one.
    if (activeGenerations?.has(chatId))
      return rejectGenerationOutput(reply, 409, {
        error: "This game is already generating something. Wait for it to finish or stop it, then create the world.",
        code: "chat_busy",
      });
    setupsRunning.add(chatId);
    const stop = new AbortController();
    const run: ActiveAgentRun = {
      abortController: stop,
      backendUrl: null,
      messageId: null,
      swipeIndex: null,
      stopId: input.stopId,
    };
    activeGenerations?.set(chatId, run);
    const setupSignal = signal ? AbortSignal.any([signal, stop.signal]) : stop.signal;
    // Right before the world is saved: a Stop until then stops it, and one after finds nothing to stop, so it is not
    // reported as stopping a world that is saved anyway.
    const beforeSave = () => {
      setupSignal.throwIfAborted();
      if (activeGenerations?.get(chatId) === run) activeGenerations.delete(chatId);
    };
    try {
      return await runSetupGame(input, reply, setupSignal, beforeSave);
    } catch (error) {
      if (!stop.signal.aborted) throw error;
      logger.info("[game/setup] Stopped for %s", chatId);
      return rejectGenerationOutput(reply, 499, { error: "World setup stopped." });
    } finally {
      setupsRunning.delete(chatId);
      if (activeGenerations?.get(chatId) === run) activeGenerations.delete(chatId);
    }
  };

  /** World setup's answer as a value for sendGameRouteResult (#10939): what it sends its output, a refusal included. */
  const setupGameResult = async (input: SetupGameRequest): Promise<unknown> => {
    const answer: { sent?: { statusCode: number; body?: unknown } } = {};
    const output = createGenerationEventSink({ onEvent: () => {}, onFinish: (sent) => (answer.sent = sent) });
    await executeSetupGame(input, output);
    if (!answer.sent) throw new Error("World setup ended without an answer");
    const { statusCode, body } = answer.sent;
    return statusCode < 400 ? body : new GameRouteRefusal(statusCode, isJsonRecord(body) ? body : {});
  };

  const runSetupGame = async (
    input: SetupGameRequest,
    reply: GenerationOutput,
    signal?: AbortSignal,
    beforeSave?: () => void,
  ) => {
    logger.info("[game/setup] Received request");
    const { chatId, connectionId, preferences, streaming, debugMode, promptPresetId } =
      gameRouteSetupSchema.parse(input);
    const requestDebug = debugMode === true;
    const debugLogsEnabled = requestDebug || logger.isLevelEnabled("debug");
    const debugLog = (message: string, ...args: any[]) => {
      logDebugOverride(requestDebug, message, ...args);
    };
    const chats = createChatsStorage(db);
    const connections = createConnectionsStorage(db);
    const characters = createCharactersStorage(db);

    const chat = await chats.getById(chatId);
    if (!chat) throw new Error("Chat not found");

    assertRoomGameOperation(chat);
    const meta = parseMeta(chat.metadata);
    let setupConfig = meta.gameSetupConfig as GameSetupConfig | null;
    if (!setupConfig) throw new Error("No setup config found");
    if (promptPresetId !== undefined) {
      const selectedPromptPresetId = promptPresetId || null;
      setupConfig = { ...setupConfig, promptPresetId: selectedPromptPresetId };
      meta.gameSetupConfig = setupConfig;
      await db
        .update(chatsTable)
        .set({
          promptPresetId: selectedPromptPresetId,
          metadata: JSON.stringify(meta),
          updatedAt: now(),
        })
        .where(eq(chatsTable.id, chatId));
    }
    const customHudWidgets = sanitizeGameHudWidgets(setupConfig.customHudWidgets);

    const { conn, baseUrl, defaultGenerationParameters } = await resolveConnection(connections, connectionId, chat);
    // The connection the setup was run on becomes the game's own, so the start screen and every turn
    // after it use the one the player picked, not one the chat held before (the start screen offered the old connection). "random" stays a per-request pick.
    if (connectionId && connectionId !== "random" && conn?.id === connectionId && connectionId !== chat.connectionId) {
      await db.update(chatsTable).set({ connectionId, updatedAt: now() }).where(eq(chatsTable.id, chatId));
    }
    const provider = await createGameMainProvider(connections, conn, baseUrl);
    const setupGenerationParameters = resolveStoredGameGenerationParameters(meta, defaultGenerationParameters);

    let gmCharacterCard: string | null = null;
    if (setupConfig.gmMode === "character" && setupConfig.gmCharacterId) {
      const gmChar = await characters.getById(setupConfig.gmCharacterId, chatId);
      if (gmChar) {
        const data = typeof gmChar.data === "string" ? JSON.parse(gmChar.data) : gmChar.data;
        const parts = [`Name: ${data.name}`];
        const description = typeof data.description === "string" ? data.description : "";
        if (description) parts.push(`Description: ${description}`);
        if (data.personality) parts.push(`Personality: ${data.personality}`);
        const gmBackstory = data.extensions?.backstory || data.backstory;
        const gmAppearance = data.extensions?.appearance || data.appearance;
        if (gmBackstory) parts.push(`Backstory: ${gmBackstory}`);
        if (gmAppearance) parts.push(`Appearance: ${gmAppearance}`);
        gmCharacterCard = parts.join("\n");
      }
    }

    const setupPersonaId = chat.personaId || setupConfig.personaId || null;
    const setupPersona = currentRoomGeneration()
      ? roomHostIdentity()
      : setupPersonaId
        ? await characters.getPersona(setupPersonaId, chatId).then((row) => (row ? readPersonaFields(row) : null))
        : null;

    // Load persona info so the GM can tailor the experience
    let personaCard: string | null = null;
    const setupPersonaFields = {
      example: setupPersona?.mesExample ?? "",
      description: setupPersona?.description ?? "",
      personality: setupPersona?.personality ?? "",
      backstory: setupPersona?.backstory ?? "",
      appearance: setupPersona?.appearance ?? "",
      publicFace: setupPersona?.publicFace ?? "",
      scenario: setupPersona?.scenario ?? "",
    };
    const setupLorebookRequested =
      (setupConfig.activeLorebookIds?.length ?? 0) > 0 || (setupConfig.activeLorebookEntryIds?.length ?? 0) > 0;
    const setupPromptMacroContext =
      setupPersonaFields.example || setupLorebookRequested
        ? await buildPromptMacroContext({
            db: db,
            characterIds: setupConfig.partyCharacterIds,
            personaName: setupPersona?.name ?? "User",
            personaDescription: setupPersonaFields.description,
            personaFields: setupPersonaFields,
            variables: {},
            chatId,
            lastGenerationType: "game_setup",
            idleDuration: "0 seconds",
          })
        : null;
    if (setupPersona) {
      const parts = [`Name: ${setupPersona.name}`];
      if (setupPersona.description) parts.push(`Description: ${setupPersona.description}`);
      if (setupPersona.personality) parts.push(`Personality: ${setupPersona.personality}`);
      if (setupPersona.backstory) parts.push(`Backstory: ${setupPersona.backstory}`);
      if (setupPersona.appearance) parts.push(`Appearance: ${setupPersona.appearance}`);
      if (setupPersonaFields.example && setupPromptMacroContext) {
        const example = resolveMacrosWithVariableSnapshot(setupPersonaFields.example, setupPromptMacroContext);
        if (example.content.trim()) {
          parts.push(`Example dialogue: ${example.content}`);
          example.commit();
        } else example.rollback();
      }
      personaCard = parts.join("\n");
    }

    // Load party character cards for context (full detail)
    const partyCards: string[] = [];
    const partyNames: string[] = [];
    const partyRpgStats: Record<string, RPGStatsConfig> = {};
    for (const pcId of setupConfig.partyCharacterIds) {
      const pc = await characters.getById(pcId, chatId);
      if (pc) {
        const data = typeof pc.data === "string" ? JSON.parse(pc.data) : pc.data;
        const parts = [data.name];
        if (typeof data.name === "string" && data.name.trim()) {
          partyNames.push(data.name.trim());
        }
        const description = typeof data.description === "string" ? data.description : "";
        if (description) parts.push(`Description: ${description}`);
        if (data.personality) parts.push(`Personality: ${data.personality}`);
        const pcBackstory = data.extensions?.backstory || data.backstory;
        const pcAppearance = data.extensions?.appearance || data.appearance;
        if (pcBackstory) parts.push(`Backstory: ${pcBackstory}`);
        if (pcAppearance) parts.push(`Appearance: ${pcAppearance}`);
        partyCards.push(`- ${parts.join("\n  ")}`);
        // Collect RPG stats for character cards
        if (data.extensions?.rpgStats?.enabled) {
          partyRpgStats[data.name] = data.extensions.rpgStats;
        }
      }
    }

    // Also collect persona RPG stats
    let personaRpgStats: RPGStatsConfig | null = null;
    const personaName: string | null = setupPersona?.name ?? null;
    if (setupPersona) {
      try {
        const statsData =
          typeof setupPersona.personaStats === "string"
            ? JSON.parse(setupPersona.personaStats)
            : setupPersona.personaStats;
        if (
          statsData &&
          typeof statsData === "object" &&
          "rpgStats" in statsData &&
          (statsData.rpgStats as RPGStatsConfig)?.enabled
        ) {
          personaRpgStats = statsData.rpgStats as RPGStatsConfig;
        }
      } catch {
        /* skip */
      }
    }

    let setupLorebookContext: string | undefined;
    if (setupLorebookRequested && setupPromptMacroContext) {
      const resolveSetupLorebookMacrosForFinal = (
        value: string,
        lorebookEntryCounts?: Readonly<Record<string, number>>,
      ) => {
        setLorebookEntryCounts(setupPromptMacroContext, lorebookEntryCounts);
        return resolveMacrosWithVariableSnapshot(value, setupPromptMacroContext);
      };
      const setupLorebookScopeExclusions = resolveLorebookScopeExclusions("game", meta);
      const lorebookResult = await processLorebooks(db, [], null, {
        chatId,
        characterIds: setupConfig.partyCharacterIds,
        personaId: setupPersonaId,
        activeLorebookIds: setupConfig.activeLorebookIds,
        forcedEntryIds: setupConfig.activeLorebookEntryIds,
        ignoreForcedEntryProbability: true,
        entryStateOverrides: (meta.entryStateOverrides ?? meta.lorebookEntryStateOverrides) as
          Record<string, { ephemeral?: number | null; enabled?: boolean }> | undefined,
        excludedLorebookIds: setupLorebookScopeExclusions.excludedLorebookIds,
        excludedSourceAgentIds: setupLorebookScopeExclusions.excludedSourceAgentIds,
        generationTriggers: ["game_setup", "game"],
        resolveContent: resolveSetupLorebookMacrosForFinal,
      });
      const combinedLore = [
        lorebookResult.worldInfoBefore,
        ...lorebookResult.depthEntries.map((entry) => entry.content),
        lorebookResult.worldInfoAfter,
      ]
        .map((part) => part.trim())
        .filter(Boolean)
        .join("\n\n");
      if (combinedLore) {
        setupLorebookContext = combinedLore;
        logger.info("[game/setup] Injecting %d lorebook entries into world generation", lorebookResult.totalEntries);
      }
    }

    // The pinned ruleset's world guidance, its active layers included. World generation is the one
    // place a ruleset gets to shape the setting rather than the turn, and nothing else in this
    // route loads the ruleset, so the pin is resolved here. A pin the install cannot honour simply
    // contributes nothing: the world is still generated, on Marinara's own terms.
    let rulesetWorldGuidance: string | null = null;
    if (meta.gameRuleset != null) {
      const pinnedForWorld = resolveGameRuleset(meta, await loadRulesetRegistry(db));
      if (pinnedForWorld.status === "ok") {
        rulesetWorldGuidance = pinnedForWorld.definition.gm.worldGuidance ?? null;
      } else {
        logger.warn(
          "[game/setup] Chat %s pins a ruleset that is not available; world generation has no ruleset guidance",
          chatId,
        );
      }
    }

    const setupGameSystemPrompt =
      typeof meta.gameSystemPrompt === "string" ? meta.gameSystemPrompt : setupConfig.gameSystemPrompt;
    const setupGameSpecialInstructions =
      typeof meta.gameSpecialInstructions === "string"
        ? meta.gameSpecialInstructions
        : setupConfig.gameSpecialInstructions;

    // How the game opens (1.339), read as the first narration reads it: the Experience's locked intro,
    // else what the setup chose, else the Experience's or its story's own. Without it the story arc could
    // start somewhere the first scene then contradicts (#9084).
    const setupWorld = await loadGameWorld(db, chatId, meta);
    const setupIntro = gameIntroFor(
      readGameIntro(meta.gameExperienceIntro) ??
        (setupWorld ? gameStoryFromMetadata(meta, setupWorld)?.intro : undefined),
      readGameIntroChoice(meta.gameIntro),
    );

    const messages: ChatMessage[] = [
      {
        role: "system",
        content: buildSetupPrompt({
          rating: setupConfig.rating ?? "sfw",
          ratingGuidelines: setupConfig.ratingGuidelines ?? null,
          storyStyle: resolveGameStoryStyle(setupConfig),
          violence: resolveGameViolenceLevel(setupConfig),
          contentBoundaries: resolveGameContentBoundaries(setupConfig),
          personaCard: personaCard || null,
          playerName: personaName,
          guestPlayerNames: currentRoomGeneration()
            ?.participants.filter((p) => !p.isHost)
            .map((p) => p.persona.name),
          partyCards: partyCards.length > 0 ? partyCards : undefined,
          partyNames,
          gmCharacterCard: gmCharacterCard || null,
          enableCustomWidgets: customHudWidgets.length > 0 ? false : setupConfig.enableCustomWidgets,
          customHudWidgets: customHudWidgets.length > 0 ? customHudWidgets : undefined,
          lorebookContext: setupLorebookContext,
          rulesetWorldGuidance,
          worldKit: gameWorldKitFromMetadata(meta),
          world: setupWorld,
          language: setupConfig.language,
          gameSystemPrompt: setupGameSystemPrompt,
          gameSpecialInstructions: setupGameSpecialInstructions,
          intro: setupIntro,
        }),
      },
      {
        role: "user",
        content: [
          `Genre: ${setupConfig.genre}`,
          `Setting: ${setupConfig.setting}`,
          `Tone: ${setupConfig.tone}`,
          `Difficulty: ${setupConfig.difficulty}`,
          `Player goals: ${setupConfig.playerGoals}`,
          preferences?.trim() ? `Additional preferences: ${preferences}` : "",
          ``,
          `REMEMBER: Output ONLY the requested JSON object with the exact keys from the template. No discussion, no markdown, no extra text.`,
        ]
          .filter(Boolean)
          .join("\n"),
      },
    ];

    const rosterPrompt = roomRosterPrompt();
    if (rosterPrompt)
      messages[0]!.content += `\n\n${rosterPrompt}\nInclude a separate characterCards entry for every human persona listed above. Keep each human separate from AI companions. Never turn a human player into an NPC.`;

    if (debugLogsEnabled) {
      debugLog("[game/setup] === PROMPT BEING SENT ===");
      for (const msg of messages) {
        debugLog("[game/setup] [%s] (%d chars):\n%s", msg.role, msg.content.length, msg.content);
      }
      debugLog("[game/setup] === END PROMPT ===");
    }

    const setupMaxTokens = clampGenerationMaxOutputTokens({
      provider: conn.provider,
      model: conn.model,
      maxTokens: GAME_SETUP_DEFAULT_OUTPUT_TOKENS,
      maxTokensOverride: conn.maxTokensOverride,
    });
    // Only the time limit and Stop (`signal`) stop it: a client that goes away (#10939) still gets its world saved.
    const setupAbort = createResponseAbortTracker(null, getChatGenerationTimeoutMs(), "Game setup");
    const setupOverrides: Partial<ChatOptions> = {
      maxTokens: setupMaxTokens,
      stream: streaming,
      signal: signal ? AbortSignal.any([signal, setupAbort.signal]) : setupAbort.signal,
      ...(streaming ? { onToken: () => setupAbort.touch(), onThinking: () => setupAbort.touch() } : {}),
      onTokenKeepaliveOnly: true,
    };
    if (!setupGenerationParameters?.reasoningEffort) {
      setupOverrides.reasoningEffort = undefined;
      setupOverrides.enableThinking = false;
    }
    if (!setupGenerationParameters?.verbosity) {
      setupOverrides.verbosity = undefined;
    }
    const setupOptions = gameGenOptions(conn.model, setupOverrides, setupGenerationParameters, conn.provider);
    if (debugLogsEnabled) {
      debugLog(
        "[game/setup] Sending to provider=%s model=%s baseUrl=%s options=%s",
        conn.provider,
        conn.model,
        baseUrl,
        JSON.stringify(setupOptions),
      );
    }

    let setupData: Record<string, unknown> = {};
    let responseText = "";
    let parseError: string | null = null;
    let setupFinishReason: ChatCompletionResult["finishReason"] | null = null;

    try {
      for (let attempt = 1; attempt <= 2; attempt++) {
        // A retry gets the full wait too, even when nothing streams to touch the timer.
        setupAbort.touch();
        let result: ChatCompletionResult;
        try {
          result = await runGameChatComplete(
            provider,
            messages,
            setupOptions,
            attempt === 1 ? "Game setup" : "Game setup retry",
          );
        } catch (error) {
          signal?.throwIfAborted();
          const failure = formatInitialGameGmConnectionError(error);
          logger.warn(error, "[game/setup] GM connection failed");
          rejectGenerationOutput(reply, failure.statusCode, { error: failure.message });
          return;
        }
        setupFinishReason = result.finishReason;
        const setupExtraction = extractLeadingThinkingBlocks(
          result.content ?? "",
          setupGenerationParameters?.customThinkingTags,
        );
        responseText = setupExtraction.content;
        // A reply with no text is not JSON to repair: say so, rather than retrying the same wait or opening a repair
        // dialog over nothing (a world setup at maximum reasoning came back empty after 33 min).
        if (!responseText.trim()) {
          signal?.throwIfAborted();
          logger.warn("[game/setup] The model returned no text (finish reason: %s)", setupFinishReason ?? "unknown");
          rejectGenerationOutput(reply, 502, {
            error:
              setupFinishReason === "length" || setupExtraction.thinking.trim()
                ? "The model returned no world, only its reasoning, before it stopped. Try again with a lower reasoning effort or a higher max output tokens on this connection, or use a different model."
                : "The model returned an empty reply, so no world was made. Try again, or use a different model.",
            code: "setup_empty",
            finishReason: setupFinishReason ?? null,
          });
          return;
        }

        if (debugLogsEnabled) {
          debugLog("[game/setup] Response length: %d chars", responseText.length);
          debugLog("[game/setup] Full response:\n%s", responseText);
          if (setupExtraction.thinking) {
            debugLog(
              "[game/setup] Thinking tokens (%d chars):\n%s",
              setupExtraction.thinking.length,
              setupExtraction.thinking,
            );
          }
        }

        parseError = null;
        setupData = {};
        try {
          setupData = parseJSON(responseText) as Record<string, unknown>;
          logger.info("[game/setup] Parsed JSON keys: %s", Object.keys(setupData));
        } catch (e) {
          logger.error(e, "[game/setup] JSON parse failed");
          parseError = "Model did not return valid JSON. The setup response could not be parsed.";
        }

        if (!parseError) {
          parseError = validateGameSetupPayload(setupData);
          if (parseError) {
            logger.warn("[game/setup] Validation failed: %s", parseError);
          }
        }

        if (!parseError) break;
        // A reply cut off before its JSON closed comes back cut off again: the same wait twice for nothing.
        if (isLikelyTruncatedJsonResponse(responseText, setupFinishReason)) break;
        if (attempt === 1) {
          logger.warn("[game/setup] Setup JSON failed parse/validation; retrying world setup once");
        }
      }
    } finally {
      setupAbort.cleanup();
    }

    signal?.throwIfAborted();
    if (parseError) {
      logger.error("[game/setup] Returning 422: %s", parseError);
      if (isLikelyTruncatedJsonResponse(responseText, setupFinishReason)) {
        rejectGenerationOutput(reply, 422, {
          error: isLengthFinishReason(setupFinishReason)
            ? "World generation response was cut off before the setup JSON completed. Increase this connection's max output tokens or use a model with a larger output limit, then try again."
            : "World generation stopped before the setup JSON completed: the model's reply ended mid-way, without saying it was finished. This can happen when a provider or proxy cuts off a long reply. Try again, or use a lower reasoning effort or a different model.",
          rawResponse: responseText,
          finishReason: setupFinishReason ?? null,
        });
        return;
      }
      sendJsonRepairError(
        reply,
        parseError,
        buildJsonRepairPayload({
          kind: "game_setup",
          title: "Repair Game Setup JSON",
          rawJson: responseText,
          applyEndpoint: "/game/setup/apply-json",
          applyBody: { chatId },
        }),
      );
      return;
    }

    logger.info("[game/setup] Validation passed, transitioning to ready");
    let setupResult: Awaited<ReturnType<typeof applyGameSetupPayload>>;
    try {
      const latestSetupChat = await chats.getById(chatId);
      if (!latestSetupChat) throw new Error("Chat not found");
      assertRoomGameOperation(latestSetupChat);
      const latestMeta = parseMeta(latestSetupChat.metadata);
      if (promptPresetId !== undefined) {
        latestMeta.gameSetupConfig = {
          ...(latestMeta.gameSetupConfig as GameSetupConfig),
          promptPresetId: promptPresetId || null,
        };
      }
      setupResult = await applyGameSetupPayload({
        chatId,
        chatPersonaId: latestSetupChat.personaId ?? null,
        chatCharacterIds: parseChatCharacterIds(latestSetupChat.characterIds),
        meta: latestMeta,
        setupData,
        rpgContext: { partyRpgStats, personaRpgStats, personaName },
        beforeSave,
      });
    } catch (err) {
      signal?.throwIfAborted();
      logger.error(err, "[game/setup] Failed to apply setup payload");
      sendGameSetupApplyError(reply, responseText, chatId);
      return;
    }
    rejectGenerationOutput(reply, 200, setupResult);
  };

  const applyGameSetupJson = async (
    { chatId, rawJson }: z.infer<typeof gameRouteJsonRepairApplySchema>,
    reply: GenerationOutput,
  ) => {
    const chats = createChatsStorage(db);
    const chat = await chats.getById(chatId);
    if (!chat) throw new Error("Chat not found");
    assertRoomGameOperation(chat);

    const meta = parseMeta(chat.metadata);
    const setupConfig = meta.gameSetupConfig as GameSetupConfig | null;
    if (!setupConfig) throw new Error("No setup config found");

    let setupData: Record<string, unknown>;
    try {
      setupData = parseJSON(rawJson) as Record<string, unknown>;
    } catch (err) {
      logger.warn(err, "[game/setup/apply-json] Repaired setup JSON still failed to parse");
      sendJsonRepairError(
        reply,
        "The edited setup JSON is still invalid.",
        buildJsonRepairPayload({
          kind: "game_setup",
          title: "Repair Game Setup JSON",
          rawJson,
          applyEndpoint: "/game/setup/apply-json",
          applyBody: { chatId },
        }),
      );
      return;
    }

    const validationError = validateGameSetupPayload(setupData);
    if (validationError) {
      sendJsonRepairError(
        reply,
        validationError,
        buildJsonRepairPayload({
          kind: "game_setup",
          title: "Repair Game Setup JSON",
          rawJson,
          applyEndpoint: "/game/setup/apply-json",
          applyBody: { chatId },
        }),
        validationError,
      );
      return;
    }

    let setupResult: Awaited<ReturnType<typeof applyGameSetupPayload>>;
    try {
      setupResult = await applyGameSetupPayload({
        chatId,
        chatPersonaId: chat.personaId ?? null,
        chatCharacterIds: parseChatCharacterIds(chat.characterIds),
        meta,
        setupData,
        rpgContext: await loadSetupRpgContext(chat, setupConfig),
      });
    } catch (err) {
      logger.error(err, "[game/setup/apply-json] Failed to apply setup payload");
      sendGameSetupApplyError(reply, rawJson, chatId);
      return;
    }
    return setupResult;
  };

  // Transitions the game from "ready" to "active".
  // The client then requests an invisible startup generation guide through the
  // regular generate pipeline, which builds the full GM system prompt, streams
  // the response, and triggers scene analysis on the client side.
  const executeStartGame = async (input: { chatId: string }) => {
    logger.info("[game/start] Transitioning to active");
    const { chatId } = gameRouteGameStartSchema.parse(input);
    const chats = createChatsStorage(db);

    const chat = await chats.getById(chatId);
    if (!chat) throw new Error("Chat not found");

    assertRoomGameOperation(chat);
    const meta = parseMeta(chat.metadata);
    // Idempotent guard: a late second click that arrives after the first /start
    // has already flipped the status to "active" should not error out — let the
    // client skip its duplicate generation by returning alreadyStarted: true.
    if (meta.gameSessionStatus === "active") {
      return { status: "active", alreadyStarted: true };
    }
    if (meta.gameSessionStatus !== "ready") {
      throw new Error(`Cannot start game: status is "${meta.gameSessionStatus}", expected "ready"`);
    }

    // Stale-meta recovery (#321 / #821): an existing GM turn means the game has
    // already started, even though gameSessionStatus is back at "ready". This
    // happens when a concurrent metadata-write race transiently reverts the
    // status from "active" to "ready" mid-stream (see PR #320 for the original
    // audit and remaining call sites the team hasn't migrated to
    // chats.patchMetadata yet). Without this branch, a second Start Game click
    // during that race window would fire a duplicate /api/generate. Instead:
    // re-flip status back to "active" silently and tell the client we already
    // started so it skips generateInitialGameTurn.
    const existingMessages = await chats.listMessages(chatId);
    const hasGmTurn = existingMessages.some(
      (m) => m.role === "assistant" && typeof m.content === "string" && m.content.trim().length > 0,
    );
    if (hasGmTurn) {
      logger.warn(
        "[game/start] Stale-meta recovery for chatId=%s — GM turn already exists; restoring status to active without re-firing intro",
        chatId,
      );
      await chats.patchMetadata(chatId, (current) => {
        const worldMapStart = resolveGameStartWorldMapPatch(current);
        return { ...worldMapStart.patch, gameSessionStatus: "active" };
      });
      return { status: "active", alreadyStarted: true };
    }

    // Atomic ready→active claim: route the transition through patchMetadata's
    // per-chat queue so two concurrent /start requests can't both observe
    // "ready" + no GM turn and both fire a generate. Only the first call wins
    // the claim; the rest fall through to the alreadyStarted: true branch
    // below.
    let claimedStart = false;
    const worldMapStartState: {
      resolution: ReturnType<typeof resolveGameStartWorldMapPatch>["resolution"];
    } = { resolution: "unchanged" };
    await chats.patchMetadata(chatId, (current) => {
      resolveRoomGenerationPolicy(chatId, current, parseChatCharacterIds(chat.characterIds), currentRoomGeneration());
      if (current.gameSessionStatus !== "ready") return {};
      claimedStart = true;
      const worldMapStart = resolveGameStartWorldMapPatch(current);
      worldMapStartState.resolution = worldMapStart.resolution;
      return { ...worldMapStart.patch, gameSessionStatus: "active" };
    });

    if (!claimedStart) {
      const latestChat = await chats.getById(chatId);
      const latestStatus = latestChat ? (parseMeta(latestChat.metadata).gameSessionStatus as string) : null;
      if (latestStatus === "active") {
        return { status: "active", alreadyStarted: true };
      }
      throw new Error(`Cannot start game: status is "${latestStatus}", expected "ready"`);
    }

    if (worldMapStartState.resolution === "standard_fallback") {
      logger.info("[game/start] Hierarchical map unavailable; promoted the staged Game map for chatId=%s", chatId);
    } else if (worldMapStartState.resolution === "standard_mapless") {
      logger.warn("[game/start] Hierarchical map unavailable and no staged Game map exists for chatId=%s", chatId);
    }

    return { status: "active", alreadyStarted: false };
  };

  return { executeCreateGame, executeSetupGame, setupGameResult, applyGameSetupJson, executeStartGame };
}
