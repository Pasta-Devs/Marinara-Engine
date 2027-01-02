import { currentRoomGeneration, roomHostIdentity } from "../multiplayer/generation-policy.js";
import {
  GAME_GM_BUILT_IN_PROMPT_TEMPLATES,
  gameStoryFromMetadata,
  gameWorldKitFromMetadata,
  gameWorldBattlefields,
  MARINARA_CLASSES,
  marinaraClass,
  normalizeAgentPromptTemplateOptions,
  readMarinaraCardProgression,
  normalizeTextForMatch,
  resolveGameSetupArtStylePrompt,
  rulesetBestiaryNamedIn,
  gameCombatStyleInPlay,
  summarizeTacticalBattlefield,
  type RulesetCatalogEntriesById,
  type RulesetDefinition,
  type GameActiveState,
  type GameCampaignPlan,
  type GameMap,
  type GameNpc,
  type SessionSummary,
  type GameWorld,
  resolveGameContentBoundaries,
  resolveGameStoryStyle,
  resolveGameViolenceLevel,
  readCardFields,
  gameDmSettingsFromMetadata,
  gameBondBook,
  gameBondsAfterReplies,
  gameBondsText,
  gameBondWeek,
  gameBondOffScreenPairs,
  gameBondWeekText,
  gameMemoriesText,
  gameMemoryNameMentioned,
  gameMemoryPeopleNamed,
} from "@marinara-engine/shared";
import { gameBondTellingsFor } from "../game/game-bonds.service.js";
import { GAME_TURN_EXTRA, lastGameMasterReplyExtra, readGameMemories } from "../game/game-memories.service.js";
import { buildGmSystemPrompt, gameMapPlaceLabel, type GmPromptContext } from "../game/gm-prompts.js";
import { listPartySprites } from "../game/sprite.service.js";
import { generatePerceptionHints, formatPerceptionHints, type PerceptionContext } from "../game/perception.service.js";
import { getMoraleTier, formatMoraleContext } from "../game/morale.service.js";
import { createInitialTime, formatGameTime, gameClockMinutes, type GameTime } from "../game/time.service.js";
import { localModels } from "../sidecar/local-models.js";
import { isInferenceAvailable as isSidecarInferenceAvailable } from "../sidecar/sidecar-inference.service.js";
import { cardPromptText } from "../prompt/card-text.js";
import { buildPartyNpcId, isPartyNpcId } from "./game-party-utils.js";
import { loadRulesetCatalogEntries } from "../game/ruleset-catalog.service.js";
import { logger } from "../../lib/logger.js";
import { parseJsonOrNull } from "../../utils/large-json.js";

/** The bestiaries read for a turn's hint, by ruleset and package, the latest few kept. */
const turnBestiaries = new Map<string, Promise<RulesetCatalogEntriesById>>();

/**
 * The bestiary creatures some words of the story name (a player's "the Giant
 * Crocodile from the river, the real beast itself" met an "Enraged River Queen" the Game Master made
 * up). Only for a ruleset that resolves its own fights and holds a bestiary; empty on any failure.
 */
export async function gameBestiaryNamed(
  definition: RulesetDefinition | undefined,
  packageId: string | null | undefined,
  texts: ReadonlyArray<string | undefined>,
): Promise<string[]> {
  const catalogs = definition?.combat ? (definition.catalogs ?? []).filter((one) => one.holds === "creatures") : [];
  if (!definition || catalogs.length === 0 || !texts.some((text) => text?.trim())) return [];
  const key = `${packageId ?? ""}|${definition.id}@${definition.version}`;
  let read = turnBestiaries.get(key);
  if (!read) {
    read = (async () => {
      const entries: RulesetCatalogEntriesById = {};
      for (const catalog of catalogs) {
        const loaded = await loadRulesetCatalogEntries(packageId ?? null, definition, catalog);
        if (loaded.ok) entries[catalog.id] = loaded.entries;
      }
      return entries;
    })();
    turnBestiaries.set(key, read);
    while (turnBestiaries.size > 4) turnBestiaries.delete(turnBestiaries.keys().next().value!);
  }
  try {
    return rulesetBestiaryNamedIn(await read, texts).map((one) => one.label);
  } catch (error) {
    turnBestiaries.delete(key);
    logger.warn(error, "[game] Could not read the bestiary of %s", definition.id);
    return [];
  }
}

/** A prompt message's words, whether it holds a string or parts. */
function promptMessageText(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((part) => (part && typeof part === "object" && typeof part.text === "string" ? part.text : ""))
    .join(" ");
}

type PromptMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

type CharactersStore = {
  getById(id: string, chatId?: string): Promise<{ data: unknown } | null>;
  getPersona(id: string, chatId?: string): Promise<any | null>;
};

type ChatsStore = {
  getById(id: string, chatId?: string): Promise<{ metadata?: unknown } | null>;
  updateMetadata(chatId: string, metadata: Record<string, unknown>): Promise<unknown>;
  listMessages?(chatId: string): Promise<Array<{ id?: string; role: string; content: unknown; extra?: unknown }>>;
};

type ChatLike = {
  personaId?: string | null;
};

export type GameGmPromptRuntime = {
  gmCtx: GmPromptContext;
  gameActiveState: string;
  sessionNumber: number;
  gameTurnNumber: number;
  gameTime: string | undefined;
  gameMap: GameMap | null;
  hasSceneModel: boolean;
};

function parseExtra(extra: unknown): Record<string, unknown> {
  if (!extra) return {};
  try {
    return typeof extra === "string" ? JSON.parse(extra) : (extra as Record<string, unknown>);
  } catch {
    return {};
  }
}

export function resolveGameGmPromptTemplate(
  chatMetadata: Record<string, unknown>,
  setupConfig?: Record<string, unknown> | null,
): string | null {
  const explicitPrompt = typeof chatMetadata.gameSystemPrompt === "string" ? chatMetadata.gameSystemPrompt.trim() : "";
  if (explicitPrompt) return explicitPrompt;

  const selectedId =
    typeof chatMetadata.gameGmPromptTemplateId === "string" && chatMetadata.gameGmPromptTemplateId.trim()
      ? chatMetadata.gameGmPromptTemplateId.trim()
      : typeof setupConfig?.gameGmPromptTemplateId === "string"
        ? setupConfig.gameGmPromptTemplateId.trim()
        : "";
  if (!selectedId) return null;

  const options = [
    ...GAME_GM_BUILT_IN_PROMPT_TEMPLATES,
    ...normalizeAgentPromptTemplateOptions(chatMetadata.gameGmPromptTemplates),
  ];
  return options.find((option) => option.id === selectedId)?.promptTemplate.trim() || null;
}

/**
 * The authored text the GM prompt resolves macros in, so decision statements in it can
 * be asked before the prompt is built (#6569): the GM prompt template, or the preset's
 * Game prompt when the chat chose none (as generation applies it), special instructions
 * and the custom GM prompt.
 */
export function gameGmPromptDecisionTexts(chatMetadata: Record<string, unknown>, presetGamePrompt: string): string[] {
  const setupConfig =
    chatMetadata.gameSetupConfig &&
    typeof chatMetadata.gameSetupConfig === "object" &&
    !Array.isArray(chatMetadata.gameSetupConfig)
      ? (chatMetadata.gameSetupConfig as Record<string, unknown>)
      : null;
  const template = resolveGameGmPromptTemplate(chatMetadata, setupConfig);
  const chosenNone =
    !(typeof chatMetadata.gameSystemPrompt === "string" && chatMetadata.gameSystemPrompt.trim()) &&
    !(typeof chatMetadata.gameGmPromptTemplateId === "string" && chatMetadata.gameGmPromptTemplateId.trim());
  return [
    (chosenNone && presetGamePrompt ? presetGamePrompt : template) ?? "",
    typeof chatMetadata.gameSpecialInstructions === "string" ? chatMetadata.gameSpecialInstructions : "",
    typeof chatMetadata.customGmPrompt === "string" ? chatMetadata.customGmPrompt : "",
  ];
}

function appendGameCardDetails(parts: string[], card: Record<string, unknown> | undefined): void {
  if (!card) return;
  // MRPG classes: the class they fight as, which the fights and the sheet go by. A
  // class text the story gave them that says something else is kept as their role in the story.
  const progression = readMarinaraCardProgression(card.marinara);
  const mrpg = progression && marinaraClass(progression.activeClass);
  if (progression && mrpg) {
    const level = progression.classLevels?.[progression.activeClass];
    parts.push(
      `Class: ${mrpg.label} (MRPG class${level ? `, class level ${level}` : ""}; character level ${progression.level}${progression.fallen ? "; fallen" : ""})`,
    );
    const story = typeof card.class === "string" ? card.class.trim() : "";
    // An MRPG class name there (the upgrade wrote the one they started in) is no role of its own.
    if (story && !MARINARA_CLASSES.some((def) => def.label.toLowerCase() === story.toLowerCase()))
      parts.push(`Role in the story: ${story}`);
  } else if (card.class) parts.push(`Class: ${card.class}`);
  // Beasts they tamed in Classic fights (Tracker): the active one follows them; the rest are kept.
  const tamed = card.marinara as
    { companions?: Array<{ id?: unknown; name?: unknown }>; activeCompanion?: unknown } | undefined;
  const stable = (Array.isArray(tamed?.companions) ? tamed.companions : []).filter(
    (one) => typeof one?.name === "string" && one.name.trim(),
  );
  const active = stable.find((one) => one.id === tamed?.activeCompanion);
  if (active)
    parts.push(`Companion: ${String(active.name).trim()} (a beast they tamed; it follows them and helps them fight)`);
  const kept = stable.filter((one) => one !== active).map((one) => String(one.name).trim());
  if (kept.length) parts.push(`Other tamed beasts, kept back: ${kept.join(", ")}`);
  if ((card.abilities as string[])?.length) parts.push(`Abilities: ${(card.abilities as string[]).join(", ")}`);
  if ((card.strengths as string[])?.length) parts.push(`Strengths: ${(card.strengths as string[]).join(", ")}`);
  if ((card.weaknesses as string[])?.length) parts.push(`Weaknesses: ${(card.weaknesses as string[]).join(", ")}`);
  const extra = card.extra as Record<string, string> | undefined;
  if (extra) {
    for (const [key, value] of Object.entries(extra)) {
      parts.push(`${key}: ${value}`);
    }
  }
}

function buildLibraryCardParts(data: any, fallbackName = "Unknown"): { name: string; parts: string[] } {
  const name = data.name || fallbackName;
  const parts = [`Name: ${name}`];
  const personality = cardPromptText(data.personality);
  const description = cardPromptText(data.description);
  const backstory = cardPromptText(data.extensions?.backstory || data.backstory);
  const appearance = cardPromptText(data.extensions?.appearance || data.appearance);
  const systemPrompt = cardPromptText(data.system_prompt);
  if (description) parts.push(`Description: ${description}`);
  if (personality) parts.push(`Personality: ${personality}`);
  if (backstory) parts.push(`Backstory: ${backstory}`);
  if (appearance) parts.push(`Appearance: ${appearance}`);
  if (systemPrompt) parts.push(`Character System Instructions: ${systemPrompt}`);
  return { name, parts };
}

export async function injectGameGmPromptRuntime(args: {
  messages: PromptMessage[];
  chatId: string;
  chat: ChatLike;
  chatMetadata: Record<string, unknown>;
  /** The game's world, as `loadGameWorld` reads it. */
  world: GameWorld | null;
  ruleset?: GmPromptContext["ruleset"];
  /** The package the ruleset came from, for its bestiary. */
  rulesetPackageId?: string | null;
  characterIds: string[];
  chars: CharactersStore;
  chats: ChatsStore;
  selectedGameStateSnapshotPromise: Promise<any | null>;
  mappedMessages: Array<{ role: string; content?: unknown }>;
  personaName: string;
  /** The reply a regeneration replaces, whose tags the bonds must not read. */
  replacingMessageId?: string | null;
  /** The reply being continued, when it is: bonds are read up to and with it. */
  continuingMessageId?: string | null;
  /** Whether the chat has a persona or a character playing the player. Absent counts as having one. */
  hasPlayerIdentity?: boolean;
  resolvePromptMacros(value: string): string;
}): Promise<GameGmPromptRuntime> {
  const setupConfig =
    args.chatMetadata.gameSetupConfig &&
    typeof args.chatMetadata.gameSetupConfig === "object" &&
    !Array.isArray(args.chatMetadata.gameSetupConfig)
      ? (args.chatMetadata.gameSetupConfig as Record<string, unknown>)
      : null;
  const gameActiveState = (args.chatMetadata.gameActiveState as string) || "exploration";
  const sessionNumber = (args.chatMetadata.gameSessionNumber as number) || 1;
  const storyArc = (args.chatMetadata.gameStoryArc as string) || null;
  const worldOverview =
    typeof args.chatMetadata.gameWorldOverview === "string" ? args.chatMetadata.gameWorldOverview : null;
  const plotTwists = Array.isArray(args.chatMetadata.gamePlotTwists)
    ? (args.chatMetadata.gamePlotTwists as string[])
    : null;
  const gameBlueprint =
    args.chatMetadata.gameBlueprint &&
    typeof args.chatMetadata.gameBlueprint === "object" &&
    !Array.isArray(args.chatMetadata.gameBlueprint)
      ? (args.chatMetadata.gameBlueprint as { campaignPlan?: GameCampaignPlan; hudWidgets?: unknown })
      : null;
  const gameMap = (args.chatMetadata.gameMap as GameMap) || null;
  const gameNpcs = Array.isArray(args.chatMetadata.gameNpcs) ? (args.chatMetadata.gameNpcs as GameNpc[]) : [];
  const sessionSummaries = Array.isArray(args.chatMetadata.gamePreviousSessionSummaries)
    ? (args.chatMetadata.gamePreviousSessionSummaries as SessionSummary[])
    : [];
  const playerNotes =
    typeof args.chatMetadata.gamePlayerNotes === "string" ? args.chatMetadata.gamePlayerNotes.trim() : undefined;

  let gmCharacterCard: string | null = null;
  const gmCharId = args.chatMetadata.gameGmCharacterId as string | null;
  if (gmCharId) {
    try {
      const gmChar = await args.chars.getById(gmCharId, args.chatId);
      if (gmChar) {
        const gmData = parseJsonOrNull(gmChar.data) as any;
        const { parts } = buildLibraryCardParts(gmData);
        gmCharacterCard = parts.join("\n");
      }
    } catch {
      /* ignore */
    }
  }

  const partyCharIds = Array.isArray(args.chatMetadata.gamePartyCharacterIds)
    ? (args.chatMetadata.gamePartyCharacterIds as string[])
    : args.characterIds;
  const partyNames: string[] = [];
  const partyCards: Array<{ name: string; card: string }> = [];
  const partyIdNamePairs: Array<{ id: string; name: string }> = [];
  const gameCharCards = Array.isArray(args.chatMetadata.gameCharacterCards)
    ? (args.chatMetadata.gameCharacterCards as Array<Record<string, unknown>>)
    : [];
  const gameCardByName = new Map<string, Record<string, unknown>>();
  for (const card of gameCharCards) {
    if (card.name) gameCardByName.set(normalizeTextForMatch(card.name), card);
  }

  for (const pcId of partyCharIds) {
    if (isPartyNpcId(pcId)) continue;
    try {
      const pc = await args.chars.getById(pcId, args.chatId);
      if (pc) {
        const pcData = parseJsonOrNull(pc.data) as any;
        const { name, parts } = buildLibraryCardParts(pcData);
        partyNames.push(name);
        partyIdNamePairs.push({ id: pcId, name });
        appendGameCardDetails(parts, gameCardByName.get(normalizeTextForMatch(name)));
        partyCards.push({ name, card: parts.join("\n") });
      }
    } catch {
      /* ignore */
    }
  }

  for (const npcId of partyCharIds) {
    if (!isPartyNpcId(npcId)) continue;
    const npc = gameNpcs.find((candidate) => buildPartyNpcId(candidate.name) === npcId);
    if (!npc) continue;
    const name = npc.name || "Unknown";
    partyNames.push(name);
    partyIdNamePairs.push({ id: npcId, name });
    const parts = [`Name: ${name}`, "Source: Tracked NPC companion, not a character-library card"];
    if (npc.description) parts.push(`Description: ${npc.description}`);
    if (npc.location) parts.push(`Last Known Location: ${npc.location}`);
    if (npc.notes?.length) parts.push(`Notes: ${npc.notes.join("; ")}`);
    appendGameCardDetails(parts, gameCardByName.get(normalizeTextForMatch(name)));
    partyCards.push({ name, card: parts.join("\n") });
  }

  let playerCard: string | null = null;
  const playerPersonaId = (args.chat.personaId || setupConfig?.personaId) as string | null | undefined;
  const roomPersona = roomHostIdentity();
  // A human Dungeon Master is no character in the story, so their persona is no player card.
  const dm = gameDmSettingsFromMetadata(args.chatMetadata);
  if ((playerPersonaId || roomPersona) && dm.mode !== "player") {
    try {
      const stored = roomPersona ? null : await args.chars.getPersona(playerPersonaId!, args.chatId);
      const persona = roomPersona ?? (stored ? readCardFields(stored.data) : null);
      if (persona) {
        const parts = [`Name: ${persona.name}`];
        const description = cardPromptText(persona.description);
        const personality = cardPromptText(persona.personality);
        const backstory = cardPromptText(persona.backstory);
        const appearance = cardPromptText(persona.appearance);
        if (description) parts.push(`Description: ${description}`);
        if (personality) parts.push(`Personality: ${personality}`);
        if (backstory) parts.push(`Backstory: ${backstory}`);
        if (appearance) parts.push(`Appearance: ${appearance}`);
        const example = cardPromptText(persona.mesExample);
        if (example) parts.push(`Example dialogue: ${example}`);
        appendGameCardDetails(parts, gameCardByName.get(normalizeTextForMatch(persona.name)));
        playerCard = parts.join("\n");
      }
    } catch {
      /* ignore */
    }
  }

  for (const participant of currentRoomGeneration()?.participants ?? []) {
    if (participant.isHost) continue;
    const name = participant.persona.name;
    const parts = [
      `Name: ${name}`,
      "Human-controlled persona: only this participant may choose their actions or dialogue.",
      participant.persona.description,
    ];
    appendGameCardDetails(parts, gameCardByName.get(normalizeTextForMatch(name)));
    // Never among the ones the Game Master "also plays" (told so, it
    // gave a seated guest's Guest Hero lines of their own).
    partyIdNamePairs.push({ id: participant.id, name });
    partyCards.push({ name, card: parts.join("\n") });
  }

  let weatherContext: string | undefined;
  let gameTime: string | undefined;
  try {
    const snap = await args.selectedGameStateSnapshotPromise;
    if (snap) {
      if (snap.weather)
        weatherContext = `Current weather: ${snap.weather}${snap.temperature ? `, ${snap.temperature}` : ""}`;
      // The climate the weather is read from (world-weather.service): the Game Master keeps to it.
      const note = (args.chatMetadata.gameWeather as { note?: unknown } | undefined)?.note;
      if (weatherContext && typeof note === "string" && note.trim()) weatherContext += `\n${note.trim()}`;
      if (snap.time || snap.date) gameTime = [snap.date, snap.time].filter(Boolean).join(", ");
    }
    // The game's own clock, which every turn moves, wins over the tracker's words for the time.
    const clock = args.chatMetadata.gameTime as GameTime | undefined;
    if (gameClockMinutes(clock) !== undefined)
      gameTime = [snap?.date, formatGameTime({ ...createInitialTime(), ...clock! })].filter(Boolean).join(", ");
  } catch {
    /* ignore */
  }

  const sceneConnectionId = (setupConfig?.sceneConnectionId as string) || null;
  const sidecarCfg = localModels.chat.getConfig();
  const sidecarHandlesScene = sidecarCfg.useForGameScene && (await isSidecarInferenceAvailable());
  const hasSceneModel = !!sceneConnectionId || sidecarHandlesScene;
  const gameTurnNumber = args.mappedMessages.filter((message) => message.role === "user").length + 1;

  const resolvedCombatStyle = gameCombatStyleInPlay(args.chatMetadata, args.ruleset);

  const lastMapPos = args.chatMetadata.lastMapPosition as string | { x: number; y: number } | undefined;
  const currentMapPos = gameMap?.partyPosition;
  const playerMoved = !lastMapPos || !currentMapPos || JSON.stringify(lastMapPos) !== JSON.stringify(currentMapPos);
  if (currentMapPos && JSON.stringify(lastMapPos) !== JSON.stringify(currentMapPos)) {
    args.chatMetadata.lastMapPosition = currentMapPos;
    const freshChat = await args.chats.getById(args.chatId);
    const freshMeta = freshChat ? parseExtra(freshChat.metadata) : args.chatMetadata;
    await args.chats.updateMetadata(args.chatId, { ...freshMeta, lastMapPosition: currentMapPos });
  }

  // The last Game Master reply before this turn keeps where the party stood and the week it was told in
  // (GAME_TURN_EXTRA), so a failed try or a regeneration tells the same arrival and the same week again.
  const storedMessages = (await args.chats.listMessages?.(args.chatId)) ?? [];
  const turnBoundary = { replacingMessageId: args.replacingMessageId, continuingMessageId: args.continuingMessageId };
  const lastTurn = lastGameMasterReplyExtra(storedMessages, turnBoundary);
  const lastTold = lastTurn?.[GAME_TURN_EXTRA] as { mapAt?: unknown; mapId?: unknown; bondWeek?: unknown } | undefined;

  // One place for the party: its map's, or the tracker's when the game has no map. Only a move since the last turn
  // is an arrival; the first turn starts wherever the game does.
  const mapPlace = gameMap ? gameMapPlaceLabel(gameMap) : null;
  const movedSinceLastTurn =
    lastTold?.mapAt !== undefined
      ? !!currentMapPos &&
        (JSON.stringify(lastTold.mapAt) !== JSON.stringify(currentMapPos) ||
          // (a reply saved before the map id was kept compares the position only)
          (typeof lastTold.mapId === "string" && lastTold.mapId !== gameMap?.id))
      : !!lastMapPos && playerMoved;
  let gameWhere: GmPromptContext["gameWhere"];
  try {
    const place = mapPlace ?? (await args.selectedGameStateSnapshotPromise)?.location?.trim();
    if (place) gameWhere = { place, justArrived: !!mapPlace && movedSinceLastTurn && gameTurnNumber > 1 };
  } catch {
    /* non-fatal */
  }

  let perceptionHintsBlock: string | undefined;
  try {
    const latestSnapshot = await args.selectedGameStateSnapshotPromise;
    const parsedPlayerStats = latestSnapshot?.playerStats ? parseJsonOrNull(latestSnapshot.playerStats) : null;
    const playerStats =
      parsedPlayerStats && typeof parsedPlayerStats === "object" && !Array.isArray(parsedPlayerStats)
        ? (parsedPlayerStats as Record<string, any>)
        : null;
    if (playerStats) {
      const parsedPresentCharacters = latestSnapshot?.presentCharacters
        ? parseJsonOrNull(latestSnapshot.presentCharacters)
        : null;
      const presentNpcs = Array.isArray(parsedPresentCharacters)
        ? parsedPresentCharacters
            .map((character: { name?: string }) => character.name)
            .filter((name): name is string => typeof name === "string" && name.length > 0)
        : [];
      const perceptionContext: PerceptionContext = {
        perceptionMod: playerStats.skills?.Perception ?? playerStats.skills?.perception ?? 0,
        wisdomScore: playerStats.attributes?.wis ?? 10,
        gameState: gameActiveState,
        location: latestSnapshot?.location ?? null,
        weather: latestSnapshot?.weather ?? null,
        timeOfDay: latestSnapshot?.time ?? null,
        presentNpcNames: presentNpcs,
        // The setting's own scenes, so its places read as the kind of place they are.
        scenes: gameWorldBattlefields(args.chatMetadata)?.scenes,
      };
      const hints = generatePerceptionHints(perceptionContext);
      if (hints.length > 0) {
        perceptionHintsBlock = formatPerceptionHints(hints);
      }
    }
  } catch {
    /* non-fatal */
  }

  const promptWorld = args.world;
  const gmCtx: GmPromptContext = {
    gameActiveState: gameActiveState as GameActiveState,
    ruleset: args.ruleset,
    worldOverview,
    storyArc,
    plotTwists,
    ...(dm.mode !== "ai" || dm.story ? { dm } : {}),
    map: gameMap,
    npcs: gameNpcs,
    sessionSummaries,
    sessionNumber,
    partyNames,
    partyCards,
    playerName: args.personaName,
    playerCard,
    // With a human DM there is no player character, whatever persona is set: checks name the party member.
    playerIsParty: !playerCard && (args.hasPlayerIdentity === false || dm.mode === "player") && partyNames.length > 0,
    gmCharacterCard,
    difficulty: (setupConfig?.difficulty as string) || "normal",
    combatStyle: resolvedCombatStyle,
    tacticalBattlefieldContext:
      gameActiveState === "combat" && resolvedCombatStyle === "tactical"
        ? summarizeTacticalBattlefield(args.chatMetadata.gameTacticalCombatSnapshot)
        : undefined,
    // A game with a setting kit is never "fantasy" by default.
    genre: (setupConfig?.genre as string) || gameWorldKitFromMetadata(args.chatMetadata)?.label || "fantasy",
    setting: (setupConfig?.setting as string) || "original",
    tone: (setupConfig?.tone as string) || "balanced",
    rating: (setupConfig?.rating as "sfw" | "nsfw") || "sfw",
    ratingGuidelines: typeof setupConfig?.ratingGuidelines === "string" ? setupConfig.ratingGuidelines : null,
    storyStyle: resolveGameStoryStyle(setupConfig),
    violence: resolveGameViolenceLevel(setupConfig),
    contentBoundaries: resolveGameContentBoundaries(setupConfig),
    enableQuickTimeEvents: setupConfig?.enableQuickTimeEvents !== false,
    campaignPlan: gameBlueprint?.campaignPlan ?? null,
    canGenerateBackgrounds:
      !!args.chatMetadata.enableSpriteGeneration &&
      args.chatMetadata.gameImageAutoGenerationEnabled !== false &&
      args.chatMetadata.gameStoryboardViewerDisplayMode !== "background" &&
      !!args.chatMetadata.gameImageConnectionId,
    artStylePrompt: resolveGameSetupArtStylePrompt(setupConfig) || undefined,
    gameTime,
    ...(gameWhere ? { gameWhere } : {}),
    weatherContext,
    playerNotes,
    hudWidgets: Array.isArray(args.chatMetadata.gameWidgetState)
      ? (args.chatMetadata.gameWidgetState as any[])
      : Array.isArray(gameBlueprint?.hudWidgets)
        ? (gameBlueprint.hudWidgets as any[])
        : undefined,
    hasSceneModel,
    playerMoved,
    turnNumber: gameTurnNumber,
    perceptionHints: perceptionHintsBlock,
    bestiaryNamed: await gameBestiaryNamed(args.ruleset, args.rulesetPackageId, [
      promptMessageText([...args.mappedMessages].reverse().find((message) => message.role === "user")?.content),
    ]),
    bondsContext: await (async () => {
      // The player and the party; what the Game Master's replies told is read from them, as the fork's Overworld does.
      const names = [
        ...partyNames,
        ...(args.hasPlayerIdentity === false || !args.personaName ? [] : [args.personaName]),
      ];
      if (names.length < 2) return undefined;
      const tellings = gameBondTellingsFor(storedMessages, turnBoundary);
      const text = gameBondsText(gameBondsAfterReplies(gameBondBook(args.chatMetadata), tellings, names), names);
      // Once a new week has begun on the game's clock, the companions' own week together: told until a reply told in
      // that week is saved (the reply keeps the week, GAME_TURN_EXTRA).
      const day = (args.chatMetadata.gameTime as { day?: unknown } | undefined)?.day;
      const week = typeof day === "number" && Number.isFinite(day) ? gameBondWeek(day) : 0;
      // A new session starts with no marked reply: it goes by the week the last session told (gameBondToldWeek).
      const carriedWeek = args.chatMetadata.gameBondToldWeek;
      const toldWeek =
        typeof lastTold?.bondWeek === "number"
          ? lastTold.bondWeek
          : typeof carriedWeek === "number"
            ? carriedWeek
            : week;
      const weekText =
        // (a continuation goes on with the reply it continues; a new week waits for the next turn)
        week > toldWeek && partyNames.length >= 2 && !args.continuingMessageId
          ? gameBondWeekText(gameBondOffScreenPairs(partyNames, week))
          : "";
      return [text, weekText].filter(Boolean).join("\n") || undefined;
    })(),
    memoriesContext: await (async () => {
      // What the people in the scene remember: the party, whoever the tracker has present, and anyone with memories
      // whom the latest turns name.
      const book = readGameMemories(args.chatMetadata, storedMessages, turnBoundary);
      const people = Object.values(book);
      if (!people.length) return undefined;
      const present: string[] = [];
      try {
        const snap = await args.selectedGameStateSnapshotPromise;
        const listed = snap?.presentCharacters ? parseJsonOrNull(snap.presentCharacters) : null;
        if (Array.isArray(listed))
          for (const entry of listed as Array<{ name?: unknown }>)
            if (typeof entry?.name === "string") present.push(entry.name);
      } catch {
        /* non-fatal */
      }
      const recent = args.mappedMessages
        .slice(-3)
        .map((message) => (typeof message.content === "string" ? message.content.toLowerCase() : ""))
        .join("\n");
      const named = people
        .filter((person) => gameMemoryNameMentioned(person.name, recent))
        .map((person) => person.name);
      const inScene = gameMemoryPeopleNamed(book, [...partyNames, ...present, ...named]).slice(0, 8);
      return (
        gameMemoriesText(
          inScene,
          args.hasPlayerIdentity === false || !args.personaName ? undefined : args.personaName,
        ) || undefined
      );
    })(),
    moraleContext: (() => {
      const morale = (args.chatMetadata.gameMorale as number) ?? 50;
      const tier = getMoraleTier(morale);
      return formatMoraleContext({ value: morale, tier });
    })(),
    characterSprites: await listPartySprites(partyIdNamePairs),
    language: (setupConfig?.language as string) || undefined,
    gameSystemPrompt: resolveGameGmPromptTemplate(args.chatMetadata, setupConfig),
    gameSpecialInstructions:
      typeof args.chatMetadata.gameSpecialInstructions === "string"
        ? args.chatMetadata.gameSpecialInstructions.trim()
        : null,
    worldKit: gameWorldKitFromMetadata(args.chatMetadata),
    world: promptWorld,
    story: gameStoryFromMetadata(args.chatMetadata, promptWorld),
  };

  const builtGmPrompt = buildGmSystemPrompt(gmCtx);
  const customGmPrompt =
    typeof args.chatMetadata.customGmPrompt === "string" ? args.chatMetadata.customGmPrompt.trim() : "";
  let fullGmPrompt = customGmPrompt ? `${builtGmPrompt}\n\n${customGmPrompt}` : builtGmPrompt;
  fullGmPrompt = args.resolvePromptMacros(fullGmPrompt);

  const sysIdx = args.messages.findIndex((message) => message.role === "system");
  if (sysIdx >= 0) {
    args.messages[sysIdx] = { role: "system", content: fullGmPrompt };
  } else {
    args.messages.unshift({ role: "system", content: fullGmPrompt });
  }

  return {
    gmCtx,
    gameActiveState,
    sessionNumber,
    gameTurnNumber,
    gameTime,
    gameMap,
    hasSceneModel,
  };
}
