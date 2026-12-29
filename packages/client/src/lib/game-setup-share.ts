import { isJsonRecord, partialInput } from "@marinara-engine/shared";
import { filterAudioGenerationConnections, matchesAudioGenerationConnectionId } from "./connection-filters";
import {
  BUILT_IN_GAME_COMBAT_STYLES,
  worldGeneratorReads,
  gameWorldSchema,
  gameRouteSetupConfigSchema,
  mergeGameSetupConfigPreservingDynamicPrompt,
  resolveGameImageDynamicPromptEnabled,
  normalizeGameDifficulty,
  parseWorldKit,
  readWorldSnapshot,
  rulesetRefSchema,
  storyScriptSchema,
  TACTICAL_BATTLEFIELD_SIZES,
  type TacticalBattlefieldSize,
} from "@marinara-engine/shared";
import {
  ANIME_GAME_PROMPT_TEMPLATE_ID,
  COMIC_PAGE_GAME_VIDEO_PROMPT_TEMPLATE_ID,
  GAME_STORYBOARD_COMIC_ANIMATION_PROMPT_TEMPLATE_ID,
  STORYBOARD_OPTIMIZED_IMAGE_PROMPT_TEMPLATE_ID,
  generationParametersSchema,
  resolveGameSpatialMapDraftOptions,
  type GameInitialSetupConnectionSnapshot,
  type GameInitialSetupLabels,
  type GameInitialSetupSnapshot,
  type GameSetupConfig,
  type InstalledCapabilityPackage,
  InstalledRuleset,
  type GenerationParameters,
} from "@marinara-engine/shared";

import { isExperienceSeed } from "./game-experience-setup";
import { chosenGameSetting } from "./game-setting";
import { translate } from "../localization/i18n";
import { generationLevelLabel } from "./generation-level-label";

export const GAME_SETUP_SHARE_FORMAT = "marinara-game-setup";
export const GAME_SETUP_SHARE_VERSION = 1;

/** A reopened game uses its latest voice, including an explicit reset, over the creation snapshot. */
export function setupGmVoice(value: unknown, initialVoice?: unknown): GameSetupConfig["gmVoice"] | null {
  const voice = gameRouteSetupConfigSchema.shape.gmVoice.safeParse(value === undefined ? initialVoice : value);
  return voice.success ? (voice.data ?? null) : null;
}

/** World creation retries keep the saved world inputs. Only a local edit can replace the Journal voice. */
export function reopenedGameSetupMetadata(
  stored: Partial<GameSetupConfig>,
  submitted: GameSetupConfig,
  hasExistingGameWorld: boolean,
  gmVoiceEdited: boolean,
) {
  const setup = hasExistingGameWorld ? mergeGameSetupConfigPreservingDynamicPrompt(stored, submitted) : stored;
  const gameSetupConfig = { ...setup, gmVoice: gmVoiceEdited ? submitted.gmVoice : stored.gmVoice };
  return {
    gameSetupConfig,
    ...(gmVoiceEdited ? { gameGmVoice: submitted.gmVoice ?? null } : {}),
    ...(hasExistingGameWorld
      ? { gameImageDynamicPromptEnabled: resolveGameImageDynamicPromptEnabled(gameSetupConfig) }
      : {}),
  };
}

export interface GameSetupShareLabels {
  experienceName?: string;
  rulesetName?: string;
  experienceSeedKey?: string;
  characterNames?: Readonly<Record<string, string>>;
  connectionNames?: Readonly<Record<string, string>>;
  lorebookNames?: Readonly<Record<string, string>>;
  promptPresetNames?: Readonly<Record<string, string>>;
  personaName?: string | null;
}

export interface GameSetupShareSource {
  gameName: string;
  config: GameSetupConfig;
  effectiveGenerationParameters?: Partial<GenerationParameters> | null;
  preferences?: string | null;
  connections?: {
    gm?: GameInitialSetupConnectionSnapshot | null;
    scene?: GameInitialSetupConnectionSnapshot | null;
    image?: GameInitialSetupConnectionSnapshot | null;
    video?: GameInitialSetupConnectionSnapshot | null;
    audio?: GameInitialSetupConnectionSnapshot | null;
  };
  fallbackGmConnectionId?: string | null;
  labels?: GameSetupShareLabels;
  createdAt?: string | null;
}

export interface GameSetupShareFile {
  format: typeof GAME_SETUP_SHARE_FORMAT;
  version: typeof GAME_SETUP_SHARE_VERSION;
  exportedAt: string;
  gameName: string;
  gmConnectionId?: string | null;
  setup: GameInitialSetupSnapshot;
}

export interface GameSetupImportConnection {
  id: string;
  name: string;
  provider?: string | null;
  model?: string | null;
  imageService?: string | null;
  videoService?: string | null;
  audioSource?: string | null;
  audioGenerationSource?: string | null;
  audioGenerationLegacyConnectionId?: string | null;
  profileImportReviewRequired?: unknown;
}

export interface GameSetupImportContext {
  experiencePackages?: readonly InstalledCapabilityPackage[];
  /** Installed Game Mode rulesets; a shared ruleset this install lacks is dropped on import. */
  installedRulesets?: readonly InstalledRuleset[];
  isNewGame?: boolean;
  characters: ReadonlyArray<{ id: string; name: string }>;
  connections: ReadonlyArray<GameSetupImportConnection>;
  lorebooks: ReadonlyArray<{ id: string; name: string }>;
  personas: ReadonlyArray<{ id: string; name: string }>;
  promptPresets: ReadonlyArray<{ id: string; name: string }>;
}

export interface ResolvedGameSetupImport {
  gameName: string;
  config: GameSetupConfig;
  preferences: string;
  effectiveGenerationParameters: Partial<GenerationParameters> | null;
  gmConnectionId: string | null;
  warnings: string[];
}

export interface GameSetupSummaryRow {
  label: string;
  value: string;
}

export interface GameSetupSummarySection {
  title: string;
  rows: GameSetupSummaryRow[];
}

const TACTICAL_BATTLEFIELD_SEED_MAX = 0xffffffff;
const TACTICAL_BATTLEFIELD_INSTRUCTIONS_MAX = 4_000;
const TACTICAL_BATTLEFIELD_SIZE_SET = new Set<string>(TACTICAL_BATTLEFIELD_SIZES);
const BATTLEFIELD_SIZE_SUMMARY_KEYS: Record<TacticalBattlefieldSize, string> = {
  small: "ui.game.gamesetupsummary.sizeSmall",
  medium: "ui.game.gamesetupsummary.sizeMedium",
  large: "ui.game.gamesetupsummary.sizeLarge",
  huge: "ui.game.gamesetupsummary.sizeHuge",
  vast: "ui.game.gamesetupsummary.sizeVast",
  colossal: "ui.game.gamesetupsummary.sizeColossal",
};

const importedGenerationParametersSchema = partialInput(generationParametersSchema).strict();

function parseGenerationParameters(value: unknown): Partial<GenerationParameters> | undefined {
  if (value === undefined) return undefined;
  const parsed = importedGenerationParametersSchema.safeParse(value);
  if (!parsed.success) throw new Error("This file has invalid generation parameters.");
  return parsed.data;
}

function requireString(record: Record<string, unknown>, key: string, label: string, maxLength = 50_000): string {
  const value = record[key];
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`This file is missing a valid ${label}.`);
  }
  if (value.length > maxLength) {
    throw new Error(`This file's ${label} is too long.`);
  }
  return value;
}

function optionalStringRecord(value: unknown): Record<string, string> | undefined {
  if (!isJsonRecord(value)) return undefined;
  const entries = Object.entries(value).filter(
    (entry): entry is [string, string] => typeof entry[1] === "string" && entry[1].trim().length > 0,
  );
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

function parseShareLabels(value: unknown): GameInitialSetupLabels | undefined {
  if (!isJsonRecord(value)) return undefined;
  const labels: GameInitialSetupLabels = {
    experienceName: typeof value.experienceName === "string" ? value.experienceName.slice(0, 120) : undefined,
    rulesetName: typeof value.rulesetName === "string" ? value.rulesetName.slice(0, 120) : undefined,
    experienceSeedKey: typeof value.experienceSeedKey === "string" ? value.experienceSeedKey.slice(0, 120) : undefined,
    characterNames: optionalStringRecord(value.characterNames),
    lorebookNames: optionalStringRecord(value.lorebookNames),
    promptPresetNames: optionalStringRecord(value.promptPresetNames),
    personaName: typeof value.personaName === "string" ? value.personaName : null,
  };
  return Object.values(labels).some((entry) => entry != null) ? labels : undefined;
}

function parseConnectionSnapshot(value: unknown): GameInitialSetupConnectionSnapshot | null {
  if (!isJsonRecord(value) || typeof value.name !== "string" || !value.name.trim()) return null;
  return {
    name: value.name.trim(),
    provider: typeof value.provider === "string" ? value.provider : null,
    model: typeof value.model === "string" ? value.model : null,
    service: typeof value.service === "string" ? value.service : null,
  };
}

function parseShareConnections(value: unknown): GameInitialSetupSnapshot["connections"] {
  if (!isJsonRecord(value)) return undefined;
  return {
    gm: parseConnectionSnapshot(value.gm),
    scene: parseConnectionSnapshot(value.scene),
    image: parseConnectionSnapshot(value.image),
    video: parseConnectionSnapshot(value.video),
    audio: parseConnectionSnapshot(value.audio),
  };
}

function parseShareConfig(value: unknown): GameSetupConfig {
  if (!isJsonRecord(value)) throw new Error("This file does not contain Game Mode setup settings.");

  const gmMode = value.gmMode;
  if (gmMode !== "standalone" && gmMode !== "character") {
    throw new Error("This file has an invalid Game Master mode.");
  }
  const rating = value.rating;
  if (rating !== "sfw" && rating !== "nsfw") {
    throw new Error("This file has an invalid content rating.");
  }
  if (!Array.isArray(value.partyCharacterIds) || value.partyCharacterIds.some((id) => typeof id !== "string")) {
    throw new Error("This file has an invalid starting party.");
  }
  if (typeof value.playerGoals !== "string" || value.playerGoals.length > 2_000) {
    throw new Error("This file has invalid player goals.");
  }

  const optionalStrings: Record<string, number> = {
    gameExperienceId: 80,
    gmCharacterId: 1_000,
    personaId: 1_000,
    sceneConnectionId: 1_000,
    imageConnectionId: 1_000,
    videoConnectionId: 1_000,
    audioConnectionId: 1_000,
    gameGmPromptTemplateId: 200,
    gameStoryboardAnimationPromptTemplateId: 200,
    gameStoryboardImagePromptTemplateId: 200,
    gameStoryboardVideoPromptTemplateId: 200,
    spatialMapInstructions: 4_000,
    artStylePrompt: 500,
    generatedArtStylePrompt: 500,
    imageStyleProfileId: 1_000,
    spotifyPlaylistId: 1_000,
    spotifyPlaylistName: 1_000,
    spotifyArtist: 1_000,
    language: 100,
    promptPresetId: 1_000,
    gameSystemPrompt: 50_000,
    gameSpecialInstructions: 2_000,
  };
  for (const [key, maxLength] of Object.entries(optionalStrings)) {
    const entry = value[key];
    if (entry != null && (typeof entry !== "string" || entry.length > maxLength)) {
      throw new Error(`This file has an invalid ${titleCaseToken(key)} value.`);
    }
  }

  const optionalBooleans = [
    "enableAgents",
    "enableQuickTimeEvents",
    "enableSpriteGeneration",
    "gameImageDynamicPromptEnabled",
    "gameStoryboardsEnabled",
    "gameStoryboardAutoIllustrationsEnabled",
    "gameStoryboardAutoGenerationEnabled",
    "useCampaignArtStyle",
    "enableCustomWidgets",
    "enableSpotifyDj",
    "enableLorebookKeeper",
    "enableGameSoundEffects",
    "enableGameMusic",
  ];
  for (const key of optionalBooleans) {
    if (value[key] !== undefined && typeof value[key] !== "boolean") {
      throw new Error(`This file has an invalid ${titleCaseToken(key)} value.`);
    }
  }

  if (
    value.combatStyle !== undefined &&
    !(BUILT_IN_GAME_COMBAT_STYLES as readonly unknown[]).includes(value.combatStyle)
  ) {
    throw new Error("This file has an invalid combat style.");
  }
  if (value.tacticalBattlefield !== undefined) {
    if (!isJsonRecord(value.tacticalBattlefield)) {
      throw new Error(translate("ui.game.gamesetupshare.invalidTacticalBattlefieldSettings"));
    }
    const battlefield = value.tacticalBattlefield;
    if (
      battlefield.seed !== undefined &&
      (typeof battlefield.seed !== "number" ||
        !Number.isSafeInteger(battlefield.seed) ||
        battlefield.seed < 0 ||
        battlefield.seed > TACTICAL_BATTLEFIELD_SEED_MAX)
    ) {
      throw new Error(translate("ui.game.gamesetupshare.invalidTacticalBattlefieldSeed"));
    }
    if (
      battlefield.size !== undefined &&
      (typeof battlefield.size !== "string" || !TACTICAL_BATTLEFIELD_SIZE_SET.has(battlefield.size))
    ) {
      throw new Error(translate("ui.game.gamesetupshare.invalidTacticalBattlefieldSize"));
    }
    if (
      battlefield.instructions !== undefined &&
      (typeof battlefield.instructions !== "string" ||
        battlefield.instructions.length > TACTICAL_BATTLEFIELD_INSTRUCTIONS_MAX)
    ) {
      throw new Error(translate("ui.game.gamesetupshare.invalidTacticalTerrainGuidance"));
    }
  }
  if (
    value.gameWorldMapMode !== undefined &&
    value.gameWorldMapMode !== "standard" &&
    value.gameWorldMapMode !== "hierarchical"
  ) {
    throw new Error("This file has an invalid world map mode.");
  }
  if (
    value.spatialMapDraftSize !== undefined &&
    value.spatialMapDraftSize !== "small" &&
    value.spatialMapDraftSize !== "medium" &&
    value.spatialMapDraftSize !== "large"
  ) {
    throw new Error("This file has an invalid Spatial Map Draft Size value.");
  }
  if (
    value.spatialMapTargetLocationCount !== undefined &&
    (typeof value.spatialMapTargetLocationCount !== "number" ||
      !Number.isInteger(value.spatialMapTargetLocationCount) ||
      value.spatialMapTargetLocationCount < 1 ||
      value.spatialMapTargetLocationCount > 40)
  ) {
    throw new Error("This file has an invalid Spatial Map Target Location Count value.");
  }
  if (
    value.spatialMapGroundingMode !== undefined &&
    value.spatialMapGroundingMode !== "setup" &&
    value.spatialMapGroundingMode !== "lore_strict" &&
    value.spatialMapGroundingMode !== "lore_expand"
  ) {
    throw new Error("This file has an invalid Spatial Map Grounding Mode value.");
  }
  if (value.gameStyle !== undefined && value.gameStyle !== "classic" && value.gameStyle !== "overworld") {
    throw new Error(translate("ui.game.gamesetupshare.invalidGameStyle"));
  }
  if (
    value.spotifySourceType !== undefined &&
    value.spotifySourceType !== "liked" &&
    value.spotifySourceType !== "playlist" &&
    value.spotifySourceType !== "artist" &&
    value.spotifySourceType !== "any"
  ) {
    throw new Error("This file has an invalid Spotify source type.");
  }
  if (
    value.gameStoryboardKeyframeCount !== undefined &&
    (typeof value.gameStoryboardKeyframeCount !== "number" || !Number.isFinite(value.gameStoryboardKeyframeCount))
  ) {
    throw new Error("This file has an invalid storyboard keyframe count.");
  }
  if (
    value.activeLorebookIds !== undefined &&
    (!Array.isArray(value.activeLorebookIds) || value.activeLorebookIds.some((id) => typeof id !== "string"))
  ) {
    throw new Error("This file has invalid active lorebooks.");
  }
  if (
    value.activeLorebookEntryIds !== undefined &&
    (!Array.isArray(value.activeLorebookEntryIds) ||
      value.activeLorebookEntryIds.some((id) => typeof id !== "string") ||
      value.activeLorebookEntryIds.length > 100)
  ) {
    throw new Error(translate("game.setupLore.invalidImport"));
  }
  if (value.customHudWidgets !== undefined && !Array.isArray(value.customHudWidgets)) {
    throw new Error("This file has invalid HUD widgets.");
  }
  // A shared file is untrusted, so the pin is read through the same schema the server uses.
  const ruleset = value.ruleset == null ? undefined : rulesetRefSchema.safeParse(value.ruleset);
  if (ruleset && !ruleset.success) throw new Error(translate("game.ruleset.setup.invalidImport"));
  // The setting kit is read the same way: a kit that does not hold together is refused, not half-used.
  const worldKit = value.worldKit == null ? undefined : parseWorldKit(value.worldKit);
  if (worldKit && !worldKit.ok) throw new Error(translate("game.worldKit.setup.invalidImport"));
  // And its world: one without a kit, or one that is not one, refuses the file.
  const world = value.world == null ? undefined : gameWorldSchema.safeParse(value.world);
  if (world && (!world.success || !worldKit?.ok)) throw new Error(translate("game.world.setup.invalidImport"));
  // A world another generator made comes with its snapshot, checked whole; one without it would be
  // made again by this generator as another world, so the file is refused instead.
  const worldSnapshot = value.worldSnapshot == null ? undefined : readWorldSnapshot(value.worldSnapshot);
  if (worldSnapshot && !worldSnapshot.ok) throw new Error(translate("game.world.setup.invalidImport"));
  // The snapshot is the world of the file's own kit, or the file does not hold together.
  if (
    worldSnapshot?.ok &&
    (!worldKit?.ok || JSON.stringify(worldSnapshot.snapshot.kit) !== JSON.stringify(worldKit.kit))
  ) {
    throw new Error(translate("game.world.setup.invalidImport"));
  }
  if (world?.success && !worldGeneratorReads(world.data.generatorVersion) && !worldSnapshot?.ok) {
    throw new Error(translate("game.world.setup.otherGeneratorImport"));
  }
  // And its story, only ever with its world; whether it fits that world is the wizard's check.
  const story = value.story == null ? undefined : storyScriptSchema.safeParse(value.story);
  if (story && (!story.success || !world?.success)) throw new Error(translate("game.world.setup.invalidImport"));
  const generationParameters = parseGenerationParameters(value.generationParameters);
  const spatialMapDraftOptions =
    value.spatialMapDraftSize !== undefined || value.spatialMapTargetLocationCount !== undefined
      ? resolveGameSpatialMapDraftOptions(value.spatialMapDraftSize, value.spatialMapTargetLocationCount)
      : null;

  return {
    ...(value as unknown as GameSetupConfig),
    genre: requireString(value, "genre", "genre", 200),
    setting: requireString(value, "setting", "setting"),
    tone: requireString(value, "tone", "tone", 200),
    difficulty: requireString(value, "difficulty", "difficulty", 100),
    playerGoals: value.playerGoals,
    gmMode,
    rating,
    partyCharacterIds: [...value.partyCharacterIds],
    ...(ruleset ? { ruleset: ruleset.data } : {}),
    worldKit: worldKit?.ok ? worldKit.kit : undefined,
    world: world?.success ? world.data : undefined,
    worldSnapshot:
      world?.success && !worldGeneratorReads(world.data.generatorVersion) && worldSnapshot?.ok
        ? worldSnapshot.snapshot
        : undefined,
    story: story?.success ? story.data : undefined,
    generationParameters,
    ...(spatialMapDraftOptions
      ? {
          spatialMapDraftSize: spatialMapDraftOptions.size,
          spatialMapTargetLocationCount: spatialMapDraftOptions.targetLocationCount,
        }
      : {}),
  };
}

function normalizeShareConfig(config: GameSetupConfig): GameSetupConfig {
  let normalized = { ...config, difficulty: normalizeGameDifficulty(config.difficulty) };
  // A GM voice can change where narration is sent. Keep it local on both export and import.
  delete normalized.gmVoice;
  if (config.spatialMapDraftSize !== undefined || config.spatialMapTargetLocationCount !== undefined) {
    const options = resolveGameSpatialMapDraftOptions(config.spatialMapDraftSize, config.spatialMapTargetLocationCount);
    normalized = {
      ...normalized,
      spatialMapDraftSize: options.size,
      spatialMapTargetLocationCount: options.targetLocationCount,
    };
  }
  if (normalized.combatStyle === "tactical" && normalized.tacticalBattlefield) {
    const tacticalBattlefield = {
      ...(normalized.tacticalBattlefield.size ? { size: normalized.tacticalBattlefield.size } : {}),
    };
    const { tacticalBattlefield: _unused, ...rest } = normalized;
    normalized = {
      ...rest,
      ...(Object.keys(tacticalBattlefield).length > 0 ? { tacticalBattlefield } : {}),
    };
  } else if (normalized.tacticalBattlefield) {
    const { tacticalBattlefield: _unused, ...rest } = normalized;
    normalized = rest;
  }
  return normalized;
}

export function buildGameSetupShareFile(
  source: GameSetupShareSource,
  exportedAt = new Date().toISOString(),
): GameSetupShareFile {
  const config = normalizeShareConfig(source.config);
  const labels: GameInitialSetupLabels | undefined = source.labels
    ? {
        experienceName: source.labels.experienceName,
        rulesetName: source.labels.rulesetName,
        experienceSeedKey: source.labels.experienceSeedKey,
        characterNames: source.labels.characterNames ? { ...source.labels.characterNames } : undefined,
        lorebookNames: source.labels.lorebookNames ? { ...source.labels.lorebookNames } : undefined,
        promptPresetNames: source.labels.promptPresetNames ? { ...source.labels.promptPresetNames } : undefined,
        personaName: source.labels.personaName ?? null,
      }
    : undefined;

  return {
    format: GAME_SETUP_SHARE_FORMAT,
    version: GAME_SETUP_SHARE_VERSION,
    exportedAt,
    gameName: source.gameName,
    gmConnectionId: source.fallbackGmConnectionId ?? null,
    setup: {
      config,
      effectiveGenerationParameters: source.effectiveGenerationParameters ?? config.generationParameters ?? null,
      preferences: source.preferences?.trim() || null,
      connections: source.connections
        ? {
            gm: source.connections.gm ?? null,
            scene: source.connections.scene ?? null,
            image: source.connections.image ?? null,
            video: source.connections.video ?? null,
            audio: source.connections.audio ?? null,
          }
        : undefined,
      labels,
      createdAt: source.createdAt?.trim() || exportedAt,
    },
  };
}

export function parseGameSetupShareFileJson(text: string): GameSetupShareFile {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error("Choose a reusable Game Mode setup JSON file, not the readable text summary.");
  }
  if (!isJsonRecord(value) || value.format !== GAME_SETUP_SHARE_FORMAT) {
    throw new Error("This is not a Marinara Game Mode setup file.");
  }
  if (value.version !== GAME_SETUP_SHARE_VERSION) {
    throw new Error(`This Game Mode setup file uses unsupported version ${String(value.version ?? "unknown")}.`);
  }
  if (!isJsonRecord(value.setup)) throw new Error("This file does not contain a saved setup snapshot.");

  const setup = value.setup;
  if (setup.preferences != null && typeof setup.preferences !== "string") {
    throw new Error("This file has invalid additional preferences.");
  }
  if (typeof setup.preferences === "string" && setup.preferences.length > 5_000) {
    throw new Error("This file's additional preferences are too long.");
  }
  const effectiveGenerationParameters =
    setup.effectiveGenerationParameters == null
      ? null
      : (parseGenerationParameters(setup.effectiveGenerationParameters) ?? null);

  return {
    format: GAME_SETUP_SHARE_FORMAT,
    version: GAME_SETUP_SHARE_VERSION,
    exportedAt: typeof value.exportedAt === "string" ? value.exportedAt : new Date(0).toISOString(),
    gameName: requireString(value, "gameName", "game name", 200),
    gmConnectionId: typeof value.gmConnectionId === "string" ? value.gmConnectionId : null,
    setup: {
      config: parseShareConfig(setup.config),
      effectiveGenerationParameters,
      preferences: typeof setup.preferences === "string" ? setup.preferences : null,
      connections: parseShareConnections(setup.connections),
      labels: parseShareLabels(setup.labels),
      createdAt: typeof setup.createdAt === "string" ? setup.createdAt : new Date(0).toISOString(),
    },
  };
}

function normalizeLookupValue(value: string | null | undefined): string {
  return value?.trim().toLocaleLowerCase() ?? "";
}

function resolveNamedResourceId(
  sourceId: string | null | undefined,
  sourceName: string | null | undefined,
  resources: ReadonlyArray<{ id: string; name: string }>,
): string | null {
  if (sourceId && resources.some((resource) => resource.id === sourceId)) return sourceId;
  const normalizedName = normalizeLookupValue(sourceName);
  if (!normalizedName) return null;
  const matches = resources.filter((resource) => normalizeLookupValue(resource.name) === normalizedName);
  return matches.length === 1 ? matches[0]!.id : null;
}

function resolveConnectionId(
  sourceId: string | null | undefined,
  snapshot: GameInitialSetupConnectionSnapshot | null | undefined,
  connections: ReadonlyArray<GameSetupImportConnection>,
): string | null {
  if (sourceId && connections.some((connection) => connection.id === sourceId)) return sourceId;
  if (!snapshot) return null;

  const name = normalizeLookupValue(snapshot.name);
  const provider = normalizeLookupValue(snapshot.provider);
  const model = normalizeLookupValue(snapshot.model);
  const service = normalizeLookupValue(snapshot.service);
  const candidates = connections.filter((connection) => normalizeLookupValue(connection.name) === name);
  if (candidates.length === 0) return null;
  const pool = candidates;

  const scored = pool
    .map((connection) => {
      let score = candidates.includes(connection) ? 8 : 0;
      if (provider && normalizeLookupValue(connection.provider) === provider) score += 4;
      if (model && normalizeLookupValue(connection.model) === model) score += 3;
      if (
        service &&
        [
          connection.imageService,
          connection.videoService,
          connection.audioGenerationSource ?? connection.audioSource,
        ].some((candidate) => normalizeLookupValue(candidate) === service)
      ) {
        score += 2;
      }
      return { connection, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0 || (scored[1] && scored[0]!.score === scored[1].score && candidates.length !== 1)) {
    return null;
  }
  return scored[0]!.connection.id;
}

function describeSavedResource(sourceName: string | null | undefined, fallback: string): string {
  return sourceName?.trim() ? `“${sourceName.trim()}”` : fallback;
}

export function resolveGameSetupImport(
  file: GameSetupShareFile,
  context: GameSetupImportContext,
): ResolvedGameSetupImport {
  const { labels, connections: snapshots } = file.setup;
  const sourceConfig = normalizeShareConfig(file.setup.config);
  const warnings: string[] = [];
  // Restore installed selections, but import only declared seeds, never arbitrary package state.
  const experience =
    context.isNewGame !== false
      ? context.experiencePackages?.find((item) => item.id === sourceConfig.gameExperienceId)
      : undefined;
  const setup = experience?.manifest.contributions?.gameSurface?.setup;
  const seed = setup?.seed ? sourceConfig.experienceConfig?.[setup.seed.key] : undefined;
  const experienceSelection = experience
    ? {
        gameExperienceId: experience.id,
        experienceConfig: setup?.seed && isExperienceSeed(seed) ? { [setup.seed.key]: seed } : {},
      }
    : {};
  // A ruleset follows the Experience rule: restored for a new game when this install has it, at
  // the shared version or newer, and otherwise dropped so the game starts on Marinara's own rules.
  // The wizard says so; the pin itself is always rebuilt by the server from what is installed.
  // Ruleset versions are whole numbers (the schema that parsed this pin refuses anything else), so
  // `>=` is a numeric comparison, the same one the server's registry makes.
  const installedRuleset =
    context.isNewGame !== false && sourceConfig.ruleset
      ? context.installedRulesets?.find(
          (entry) =>
            entry.definition.id === sourceConfig.ruleset!.id &&
            entry.definition.version >= sourceConfig.ruleset!.version,
        )
      : undefined;
  const rulesetSelection = installedRuleset
    ? {
        ruleset: {
          id: installedRuleset.definition.id,
          version: installedRuleset.definition.version,
          packageId: installedRuleset.packageId,
          // The layer choices ride along as the file wrote them. The wizard checks them against the
          // definition installed here and drops anything it no longer has, so nothing that reaches
          // the create call can name a layer this ruleset does not offer.
          options: sourceConfig.ruleset?.options ?? {},
        },
      }
    : {};
  const {
    gameExperienceId: _experienceId,
    experienceConfig: _experienceConfig,
    ruleset: _ruleset,
    worldKit: _worldKit,
    world: _world,
    story: _story,
    worldSnapshot: _worldSnapshot,
    ...ordinaryConfig
  } = sourceConfig;

  const gmCharacterName = sourceConfig.gmCharacterId ? labels?.characterNames?.[sourceConfig.gmCharacterId] : null;
  const gmCharacterId = resolveNamedResourceId(sourceConfig.gmCharacterId, gmCharacterName, context.characters);
  let gmMode = sourceConfig.gmMode;
  if (gmMode === "character" && !gmCharacterId) {
    warnings.push(
      `${describeSavedResource(gmCharacterName, "The saved GM character")} is unavailable; using a standalone narrator.`,
    );
    gmMode = "standalone";
  }

  const partyCharacterIds = sourceConfig.partyCharacterIds.flatMap((sourceId) => {
    const sourceName = labels?.characterNames?.[sourceId];
    const resolvedId = resolveNamedResourceId(sourceId, sourceName, context.characters);
    if (resolvedId) return [resolvedId];
    warnings.push(`${describeSavedResource(sourceName, "A saved party member")} is unavailable and was skipped.`);
    return [];
  });

  const personaId = resolveNamedResourceId(sourceConfig.personaId, labels?.personaName, context.personas);
  if (sourceConfig.personaId && !personaId) {
    warnings.push(`${describeSavedResource(labels?.personaName, "The saved player persona")} is unavailable.`);
  }

  const activeLorebookIds = (sourceConfig.activeLorebookIds ?? []).flatMap((sourceId) => {
    const sourceName = labels?.lorebookNames?.[sourceId];
    const resolvedId = resolveNamedResourceId(sourceId, sourceName, context.lorebooks);
    if (resolvedId) return [resolvedId];
    warnings.push(`${describeSavedResource(sourceName, "A saved lorebook")} is unavailable and was skipped.`);
    return [];
  });
  let spatialMapGroundingMode = sourceConfig.spatialMapGroundingMode;
  if (spatialMapGroundingMode && spatialMapGroundingMode !== "setup" && activeLorebookIds.length === 0) {
    warnings.push("The World map build-from lorebooks are unavailable; using Game setup instead.");
    spatialMapGroundingMode = "setup";
  }

  const promptPresetName = sourceConfig.promptPresetId
    ? labels?.promptPresetNames?.[sourceConfig.promptPresetId]
    : null;
  const promptPresetId = resolveNamedResourceId(sourceConfig.promptPresetId, promptPresetName, context.promptPresets);
  if (sourceConfig.promptPresetId && !promptPresetId) {
    warnings.push(`${describeSavedResource(promptPresetName, "The saved prompt preset")} is unavailable.`);
  }

  const gmConnectionId = resolveConnectionId(file.gmConnectionId, snapshots?.gm, context.connections);
  if ((file.gmConnectionId || snapshots?.gm) && !gmConnectionId) {
    warnings.push(
      `${describeSavedResource(snapshots?.gm?.name, "The saved GM connection")} is unavailable; select one before starting.`,
    );
  }
  const sceneConnectionId = resolveConnectionId(sourceConfig.sceneConnectionId, snapshots?.scene, context.connections);
  const imageConnectionId = resolveConnectionId(sourceConfig.imageConnectionId, snapshots?.image, context.connections);
  const videoConnectionId = resolveConnectionId(sourceConfig.videoConnectionId, snapshots?.video, context.connections);
  const audioConnections = filterAudioGenerationConnections(context.connections);
  const audioConnectionId =
    audioConnections.find((connection) =>
      matchesAudioGenerationConnectionId(connection, sourceConfig.audioConnectionId),
    )?.id ?? resolveConnectionId(sourceConfig.audioConnectionId, snapshots?.audio, audioConnections);
  if ((sourceConfig.sceneConnectionId || snapshots?.scene) && !sceneConnectionId) {
    warnings.push(`${describeSavedResource(snapshots?.scene?.name, "The saved scene connection")} is unavailable.`);
  }
  if ((sourceConfig.imageConnectionId || snapshots?.image) && !imageConnectionId) {
    warnings.push(`${describeSavedResource(snapshots?.image?.name, "The saved image connection")} is unavailable.`);
  }
  if ((sourceConfig.videoConnectionId || snapshots?.video) && !videoConnectionId) {
    warnings.push(`${describeSavedResource(snapshots?.video?.name, "The saved video connection")} is unavailable.`);
  }
  if ((sourceConfig.audioConnectionId || snapshots?.audio) && !audioConnectionId) {
    warnings.push(`${describeSavedResource(snapshots?.audio?.name, "The saved audio connection")} is unavailable.`);
  }

  return {
    gameName: file.gameName,
    config: {
      ...ordinaryConfig,
      ...experienceSelection,
      ...rulesetSelection,
      // Like a ruleset, a setting kit is chosen once, for a new game.
      ...(context.isNewGame !== false && sourceConfig.worldKit ? { worldKit: sourceConfig.worldKit } : {}),
      ...(context.isNewGame !== false && sourceConfig.worldKit && sourceConfig.world
        ? {
            world: sourceConfig.world,
            ...(sourceConfig.story ? { story: sourceConfig.story } : {}),
            ...(sourceConfig.worldSnapshot ? { worldSnapshot: sourceConfig.worldSnapshot } : {}),
          }
        : {}),
      gmMode,
      gmCharacterId,
      partyCharacterIds: [...new Set(partyCharacterIds)],
      personaId,
      sceneConnectionId: sceneConnectionId ?? undefined,
      imageConnectionId: imageConnectionId ?? undefined,
      videoConnectionId: videoConnectionId ?? undefined,
      audioConnectionId: audioConnectionId ?? undefined,
      activeLorebookIds: [...new Set(activeLorebookIds)],
      spatialMapGroundingMode,
      promptPresetId,
    },
    preferences: file.setup.preferences ?? "",
    effectiveGenerationParameters: file.setup.effectiveGenerationParameters ?? null,
    gmConnectionId,
    warnings: [...new Set(warnings)],
  };
}

function titleCaseToken(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
    .trim();
}

function formatValue(value: unknown): string {
  if (value == null) return "None";
  if (typeof value === "boolean") return value ? "On" : "Off";
  if (typeof value === "string") return value.trim() || "None";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "None";
  if (Array.isArray(value)) return value.map(formatValue).join(", ") || "None";
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function formatNamedSelection(
  id: string | null | undefined,
  labels: Readonly<Record<string, string>> | undefined,
  fallback: string,
): string {
  if (!id) return fallback;
  return labels?.[id]?.trim() || "Selected locally (name unavailable)";
}

function formatConnectionSnapshot(snapshot: GameInitialSetupConnectionSnapshot | null | undefined): string | null {
  if (!snapshot?.name?.trim()) return null;
  const identifiers = [snapshot.model, snapshot.service]
    .filter((value): value is string => typeof value === "string" && value.trim().length > 0)
    .map((value) => value.trim());
  const provider = snapshot.provider?.trim() ? titleCaseToken(snapshot.provider.trim()) : null;
  return [snapshot.name.trim(), ...new Set(identifiers), provider].filter(Boolean).join(" · ");
}

function formatConnection(
  snapshot: GameInitialSetupConnectionSnapshot | null | undefined,
  fallbackId: string | null | undefined,
  labels: Readonly<Record<string, string>> | undefined,
  fallback: string,
): string {
  return formatConnectionSnapshot(snapshot) ?? formatNamedSelection(fallbackId, labels, fallback);
}

function formatMusicSource(config: GameSetupConfig): string {
  if (!config.enableSpotifyDj) return "Off";
  if (config.spotifySourceType === "playlist") {
    return config.spotifyPlaylistName?.trim() || "Selected Spotify playlist";
  }
  if (config.spotifySourceType === "artist") return config.spotifyArtist?.trim() || "Selected Spotify artist";
  if (config.spotifySourceType === "any") return "Any Spotify music";
  return "Liked Spotify songs";
}

function formatWidgets(config: GameSetupConfig): string {
  const widgets = config.customHudWidgets ?? [];
  if (widgets.length > 0) {
    return widgets
      .map((widget) =>
        [
          `${widget.label} (${titleCaseToken(widget.type)})`,
          formatValue({
            position: widget.position,
            icon: widget.icon,
            accent: widget.accent,
            config: widget.config,
          }),
        ].join("\n"),
      )
      .join("\n\n");
  }
  return config.enableCustomWidgets === false ? "Off" : "Designed automatically during setup";
}

function formatPresentation(config: GameSetupConfig): string {
  const selectedIds = [
    config.gameGmPromptTemplateId,
    config.gameStoryboardAnimationPromptTemplateId,
    config.gameStoryboardImagePromptTemplateId,
    config.gameStoryboardVideoPromptTemplateId,
  ].filter((value): value is string => typeof value === "string" && value.trim().length > 0);
  if (selectedIds.length === 0) return "Standard";
  if (
    config.gameGmPromptTemplateId === ANIME_GAME_PROMPT_TEMPLATE_ID &&
    config.gameStoryboardAnimationPromptTemplateId === GAME_STORYBOARD_COMIC_ANIMATION_PROMPT_TEMPLATE_ID &&
    (!config.gameStoryboardImagePromptTemplateId ||
      config.gameStoryboardImagePromptTemplateId === STORYBOARD_OPTIMIZED_IMAGE_PROMPT_TEMPLATE_ID) &&
    config.gameStoryboardVideoPromptTemplateId === COMIC_PAGE_GAME_VIDEO_PROMPT_TEMPLATE_ID
  ) {
    return "Storyboard Optimized";
  }
  return `Custom (${selectedIds.map(titleCaseToken).join(" + ")})`;
}

function tacticalBattlefieldRows(config: GameSetupConfig): GameSetupSummaryRow[] {
  if (config.combatStyle !== "tactical") return [];
  const settings = config.tacticalBattlefield;
  return [
    {
      label: translate("ui.game.gamesetupsummary.battlefieldSize"),
      value:
        settings?.size == null
          ? translate("ui.game.gamesetupsummary.auto")
          : translate(
              Object.hasOwn(BATTLEFIELD_SIZE_SUMMARY_KEYS, settings.size)
                ? BATTLEFIELD_SIZE_SUMMARY_KEYS[settings.size]
                : // An older or malformed value reads as the medium board it played as.
                  BATTLEFIELD_SIZE_SUMMARY_KEYS.medium,
            ),
    },
  ];
}

function generationParameterRows(parameters: Partial<GenerationParameters> | null | undefined): GameSetupSummaryRow[] {
  const entries = Object.entries(parameters ?? {}).filter(([, value]) => value !== undefined);
  if (entries.length === 0) return [{ label: "Generation parameters", value: "Connection defaults (not captured)" }];
  return entries.map(([key, value]) => ({
    label: titleCaseToken(key),
    value:
      (key === "reasoningEffort" || key === "verbosity") && typeof value === "string"
        ? generationLevelLabel(value, translate)
        : formatValue(value),
  }));
}

export function buildGameSetupSummarySections(source: GameSetupShareSource): GameSetupSummarySection[] {
  const { preferences, labels, connections } = source;
  const config = normalizeShareConfig(source.config);
  const spatialMapGroundingLabel =
    config.spatialMapGroundingMode === "lore_strict"
      ? "Strict lore"
      : config.spatialMapGroundingMode === "lore_expand"
        ? "Lore + AI"
        : "Game setup";
  const party = config.partyCharacterIds.length
    ? config.partyCharacterIds
        .map((id) => labels?.characterNames?.[id]?.trim())
        .filter((name): name is string => !!name)
        .join(", ") || `${config.partyCharacterIds.length} locally selected characters`
    : "No starting party members";
  const gmCharacter =
    config.gmMode === "character"
      ? formatNamedSelection(config.gmCharacterId, labels?.characterNames, "Selected character")
      : "Standalone narrator";
  const lorebooks = config.activeLorebookIds?.length
    ? config.activeLorebookIds
        .map((id) => labels?.lorebookNames?.[id]?.trim())
        .filter((name): name is string => !!name)
        .join(", ") || `${config.activeLorebookIds.length} locally selected lorebooks`
    : "None";

  const chosenSetting = chosenGameSetting(config);

  return [
    {
      title: "Adventure",
      rows: [
        ...(config.gameExperienceId
          ? [
              {
                label: "Experience",
                value: [
                  labels?.experienceName || config.gameExperienceId,
                  labels?.experienceSeedKey && typeof config.experienceConfig?.[labels.experienceSeedKey] === "number"
                    ? String(config.experienceConfig[labels.experienceSeedKey])
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · "),
              },
            ]
          : []),
        { label: "Genre", value: config.genre },
        // The empty Setting box's stand-in ("A fantasy world") is not the player's setting.
        ...(chosenSetting ? [{ label: "Setting", value: chosenSetting }] : []),
        { label: "Tone", value: config.tone },
        ...(config.worldKit ? [{ label: translate("game.worldKit.setup.label"), value: config.worldKit.label }] : []),
        ...(config.world
          ? [{ label: translate("game.world.setup.summaryRow"), value: String(config.world.seed) }]
          : []),
        { label: "Difficulty", value: titleCaseToken(config.difficulty) },
        { label: "Combat style", value: titleCaseToken(config.combatStyle ?? "classic") },
        ...tacticalBattlefieldRows(config),
        { label: "Quick Time Events", value: config.enableQuickTimeEvents === false ? "Off" : "On" },
        { label: "Content rating", value: config.rating.toUpperCase() },
        { label: "Language", value: config.language?.trim() || "Default" },
        { label: "Player goals", value: config.playerGoals.trim() || "None" },
        { label: "Additional preferences", value: preferences?.trim() || "None" },
      ],
    },
    {
      title: "Cast",
      rows: [
        { label: "Game master", value: gmCharacter },
        { label: "Player persona", value: labels?.personaName?.trim() || "None" },
        { label: "Starting party", value: party },
      ],
    },
    {
      title: "Models and prompts",
      rows: [
        {
          label: "GM / party connection",
          value: formatConnection(connections?.gm, source.fallbackGmConnectionId, labels?.connectionNames, "Default"),
        },
        {
          label: "Scene effects connection",
          value: formatConnection(
            connections?.scene,
            config.sceneConnectionId,
            labels?.connectionNames,
            "Skip / local fallback",
          ),
        },
        {
          label: "Prompt preset",
          value: formatNamedSelection(config.promptPresetId, labels?.promptPresetNames, "Default"),
        },
        { label: "Presentation", value: formatPresentation(config) },
        { label: "Custom GM prompt", value: config.gameSystemPrompt?.trim() || "Built-in default" },
        { label: "Special instructions", value: config.gameSpecialInstructions?.trim() || "None" },
      ],
    },
    {
      title: "Generation parameters",
      rows: generationParameterRows(source.effectiveGenerationParameters ?? config.generationParameters),
    },
    {
      title: "Visuals and storyboards",
      rows: [
        { label: "Visual generation", value: config.enableSpriteGeneration ? "On" : "Off" },
        { label: "Storyboards", value: config.gameStoryboardsEnabled === false ? "Off" : "On" },
        {
          label: "Image connection",
          value: formatConnection(connections?.image, config.imageConnectionId, labels?.connectionNames, "None"),
        },
        {
          label: "Image style profile",
          value: config.imageStyleProfileId ? "Selected locally (name unavailable)" : "Default",
        },
        { label: "Art style prompt", value: config.artStylePrompt?.trim() || "Generated during setup" },
        {
          label: "Automatic storyboard illustrations",
          value: config.gameStoryboardAutoIllustrationsEnabled ? "On" : "Off",
        },
        { label: "Automatic storyboard animations", value: config.gameStoryboardAutoGenerationEnabled ? "On" : "Off" },
        { label: "Keyframes per turn", value: formatValue(config.gameStoryboardKeyframeCount ?? 3) },
        {
          label: "Video connection",
          value: formatConnection(connections?.video, config.videoConnectionId, labels?.connectionNames, "Default"),
        },
        {
          label: "Audio connection",
          value: formatConnection(connections?.audio, config.audioConnectionId, labels?.connectionNames, "Default"),
        },
        {
          label: "Storyboard director",
          value: config.gameStoryboardAnimationPromptTemplateId
            ? titleCaseToken(config.gameStoryboardAnimationPromptTemplateId)
            : "Built-in default",
        },
        {
          label: "Storyboard video prompt",
          value: config.gameStoryboardVideoPromptTemplateId
            ? titleCaseToken(config.gameStoryboardVideoPromptTemplateId)
            : "Built-in default",
        },
      ],
    },
    {
      title: "World tools",
      rows: [
        { label: "Active lorebooks", value: lorebooks },
        { label: "World map creation prompt", value: config.spatialMapInstructions?.trim() || "None" },
        ...(config.gameWorldMapMode === "hierarchical"
          ? [
              {
                label: "World map size",
                value: titleCaseToken(config.spatialMapDraftSize ?? "medium"),
              },
              {
                label: "World map place target",
                value: String(config.spatialMapTargetLocationCount ?? 16),
              },
              { label: "World map build from", value: spatialMapGroundingLabel },
            ]
          : []),
        { label: "HUD widgets", value: formatWidgets(config) },
        { label: "Music DJ", value: formatMusicSource(config) },
        { label: "Lorebook Keeper", value: config.enableLorebookKeeper ? "On" : "Off" },
      ],
    },
  ];
}

export function formatGameSetupShareText(source: GameSetupShareSource): string {
  const sections = buildGameSetupSummarySections(source);
  return [
    `${source.gameName} - Marinara Game Mode Setup`,
    "Recreate this from Game > New Game. Local characters, personas, lorebooks, and connections are named but not included.",
    "",
    ...sections.flatMap((section) => [section.title, ...section.rows.map((row) => `${row.label}: ${row.value}`), ""]),
  ]
    .join("\n")
    .trim();
}
