import {
  dungeonFightPromptText,
  dungeonFoesHere,
  dungeonSiteHere,
  dungeonSiteReplies,
  gameDay,
} from "../services/game/dungeon-spawns.service.js";
import { resolveStoredChatOptions, resolveStoredMaxTokens } from "../services/generation/generation-parameters.js";
import {
  withAlwaysOnThinkingHeadroom,
  withConnectionThinkingHeadroom,
} from "../services/generation/agent-generation-parameters.js";
import { z } from "zod";
import { resolveGameConnection as resolveEncounterConnection } from "../services/game/connection.service.js";
import {
  TTS_SETTINGS_KEY,
  marinaraBestiaryMenu,
  marinaraBestiarySetting,
  readMarinaraCardProgression,
  combatAiHintsSchema,
  combatBossSchema,
  lenientCombatInterruptFields,
  gameInventoryFightLines,
  normalizeGameInventoryStacks,
  rulesetCombatStyle,
  rulesetProposedCreatureSchema,
  rulesetBestiaryReactionNames,
  type RulesetCatalogEntriesById,
  type CombatItemEffect,
  type CombatAiHints,
  type RulesetDefinition,
  type WorldElementSet,
  gameWorldElementSet,
  TACTICAL_TERRAINS,
  COMBAT_START_PLACES,
  WORLD_DEFAULT_BATTLEFIELDS,
  gameWorldBattlefields,
  worldSceneForPlace,
  type WorldBattlefields,
  normalizeGameDifficulty,
  rulesetBudgetLevel,
  rulesetBestiaryNamedIn,
  rulesetEncounterBudget,
  rulesetFightWorth,
  rulesetSheetBuildsByName,
  rulesetSheetDead,
  type GameDifficulty,
  type RulesetEncounterBudget,
  type RulesetLiveStates,
  RULESET_INVENTED_CASTER_MOST,
} from "@marinara-engine/shared";
import { loadGameFightItems } from "../services/game/game-inventory.service.js";
import { loadGameWorld } from "../services/game/game-world.service.js";
import {
  regionFightEnemies,
  regionFightMenu,
  regionFightPlan,
  regionFightPromptText,
  regionSpawnGame,
} from "../services/game/region-spawns.service.js";
import { cardsWithFreshTemperaments, keepPartyTemperaments } from "../services/game/party-temperament.service.js";
import { loadRulesetCatalogEntries } from "../services/game/ruleset-catalog.service.js";
import {
  latestStoryFight,
  storyFightBlueprintEnemies,
  blueprintEnemiesWithBoss,
  storyFightOpponents,
  storyFightPromptText,
} from "../services/game/story-fight.service.js";
import { loadRulesetRegistry, resolveGameRuleset } from "../services/game/ruleset-registry.service.js";
import { gameRulesetCardsAway } from "../services/game/ruleset-sheet-turn.service.js";
// ──────────────────────────────────────────────
// Routes: Combat Encounter (non-streaming JSON)
// ──────────────────────────────────────────────
import type { FastifyInstance } from "fastify";
import { createChatsStorage } from "../services/storage/chats.storage.js";
import { createConnectionsStorage } from "../services/storage/connections.storage.js";
import { createCharactersStorage } from "../services/storage/characters.storage.js";
import { createAppSettingsStorage } from "../services/storage/app-settings.storage.js";
import { gameTtsEmotionIndicatorsEnabled, TTS_EMOTION_CUE_GUIDANCE } from "../services/tts-emotion-guidance.js";
import { resolveChatUserIdentity } from "../services/chat-user-identity.js";
import { createGameStateStorage, parseStoredRulesetLive } from "../services/storage/game-state.storage.js";
import { resolveVisibleGameStateAnchor } from "./generate/generate-route-utils.js";
import { createLorebooksStorage } from "../services/storage/lorebooks.storage.js";
import { mapSheetAttributesToRPG } from "../services/game/skill-check.service.js";
import { createLLMProvider } from "../services/llm/provider-registry.js";
import type { ChatMessage } from "../services/llm/base-provider.js";
import { debugJson, logger, logDebugOverride } from "../lib/logger.js";
import { cardPromptText } from "../services/prompt/card-text.js";
import {
  compactPresentCharactersForHiddenFields,
  loadCharacterTrackerFieldsOff,
} from "../services/agents/agent-tracker-context.js";
import { createAgentsStorage } from "../services/storage/agents.storage.js";
import {
  normalizeCharacterLookupName,
  normalizeRpgStatPools,
  omitCharacterTrackerFields,
  parseTrackerHiddenFields,
  tacticalBattlefieldSetupSchema,
  type CharacterTrackerField,
} from "@marinara-engine/shared";
import { roomCharacterNames } from "../services/multiplayer/fight-players.js";
import {
  validateTacticalEncounterBlueprint,
  type TacticalBattlefieldSetup,
} from "../services/game/tactical-battlefield.service.js";
import type {
  EncounterInitRequest,
  EncounterActionRequest,
  EncounterSummaryRequest,
  NarrativeStyle,
  CombatPartyMember,
  CombatEnemy,
  CombatPlayerActions,
  CombatActionResult,
  EncounterLogEntry,
  RPGStatsConfig,
} from "@marinara-engine/shared";
import { notFound } from "../utils/not-found.js";

// ──────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────

const COMBAT_BLUEPRINT_OUTPUT_TOKENS = 12000;
/** Reasoning efforts the blueprint call turns down to medium. */
const COMBAT_BLUEPRINT_EFFORT_CAPPED = new Set(["high", "xhigh", "max"]);

/**
 * Whether a blueprint answer stopped before it finished: the provider said it ran out of room, or the
 * JSON ends part way through, inside a string or with an object or list still open. A reply that
 * merely fails to parse is not this; it is an invalid answer.
 */
export function combatBlueprintCutOff(finishReason: string | undefined, content: string | null | undefined): boolean {
  if (finishReason && ["length", "max_tokens", "max_output_tokens"].includes(finishReason.toLowerCase())) return true;
  const text = (content ?? "").replace(/```\s*$/u, "").trim();
  const start = text.indexOf("{");
  if (start < 0) return false;
  let depth = 0;
  let quoted = false;
  let escaped = false;
  for (const char of text.slice(start)) {
    if (quoted) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === "{" || char === "[") depth++;
    else if (char === "}" || char === "]") depth--;
  }
  return quoted || depth > 0;
}

function configuredHpMax(rpgStats: RPGStatsConfig | undefined): number | null {
  if (!rpgStats?.enabled) return null;
  const hpPool = normalizeRpgStatPools(rpgStats).find((pool) =>
    /^(?:hp|health|health points?|hit points?)$/i.test(pool.name.trim()),
  );
  const max = Number(hpPool?.max ?? rpgStats.hp?.max);
  return Number.isFinite(max) && max > 0 ? max : null;
}

/** JSON text with the raw line breaks and tabs inside its strings escaped, as JSON requires. */
export function escapeRawStringBreaks(text: string): string {
  let out = "";
  let inString = false;
  let escape = false;
  for (const ch of text) {
    if (escape) escape = false;
    else if (ch === "\\") escape = inString;
    else if (ch === '"') inString = !inString;
    else if (inString && (ch === "\n" || ch === "\r" || ch === "\t")) {
      out += ch === "\n" ? "\\n" : ch === "\r" ? "\\r" : "\\t";
      continue;
    }
    out += ch;
  }
  return out;
}

/** Extract reliable JSON from an LLM response that may include markdown fences. */
export function parseJSON(raw: string): unknown {
  // Strip code fences (```json ... ``` or ``` ... ```)
  let cleaned = raw
    .trim()
    .replace(/^```(?:json|markdown)?\s*\n?/i, "")
    .replace(/\n?```\s*$/i, "");
  // Find the first { and use balanced braces to find the matching }
  const start = cleaned.indexOf("{");
  if (start === -1) throw new Error("No JSON object found in AI response");
  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = start; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (escape) {
      escape = false;
      continue;
    }
    if (ch === "\\") {
      escape = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) {
        const text = cleaned.substring(start, i + 1);
        try {
          return JSON.parse(text);
        } catch (error) {
          // A model that breaks a line inside a string ("Shape Dru" / "id", laptop playtest
          // 2026-10-30) wrote JSON that is wrong only there: those breaks are read as escaped.
          const repaired = escapeRawStringBreaks(text);
          if (repaired === text) throw error;
          return JSON.parse(repaired);
        }
      }
    }
  }
  throw new Error("Unbalanced JSON in AI response");
}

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

/** Build character context from the chat's character IDs. */
async function buildCharacterContext(
  chars: ReturnType<typeof createCharactersStorage>,
  characterIds: string[],
  chatId?: string,
) {
  let ctx = "";
  for (const cid of characterIds) {
    const row = await chars.getById(cid, chatId);
    if (!row) continue;
    const data = typeof row.data === "string" ? JSON.parse(row.data) : row.data;
    ctx += `<character="${data.name}">\n`;
    if (data.description) ctx += `${data.description}\n`;
    if (data.personality) ctx += `${data.personality}\n`;
    // RPG stats from the character card (Marinara extension). Surface the
    // configured max HP so the combat-init AI honors the user-defined value
    // instead of inventing one for allies. Only `max` is exposed because
    // combat should always start at full HP regardless of the card's stale
    // `value` field — narrative damage applies after combat begins.
    const rpg = data.extensions?.rpgStats as RPGStatsConfig | undefined;
    const allyMaxHp = configuredHpMax(rpg);
    if (rpg?.enabled && allyMaxHp) {
      ctx += `Max HP: ${allyMaxHp}\n`;
      if (Array.isArray(rpg.attributes) && rpg.attributes.length > 0) {
        ctx += `Attributes: ${rpg.attributes.map((a: { name: string; value: number }) => `${a.name} ${a.value}`).join(", ")}\n`;
      }
    }
    ctx += `</character>\n\n`;
  }
  return ctx;
}

/** A ruleset game with no persona plays its first character card as the player, as its sheets, bags
 *  and fights do: a fight is set up and told around that character, never a "User" with no sheet. */
function withStandIn(
  identity: { personaName: string; personaCtx: string; found: boolean },
  chatMeta: Record<string, unknown> | null,
): { personaName: string; personaCtx: string } {
  const firstCard = Array.isArray(chatMeta?.gameCharacterCards)
    ? (chatMeta.gameCharacterCards as Array<{ name?: unknown }>)[0]?.name
    : undefined;
  const standIn =
    !identity.found && chatMeta?.gameRuleset != null && typeof firstCard === "string" && firstCard.trim()
      ? firstCard.trim()
      : undefined;
  if (!standIn) return { personaName: identity.personaName, personaCtx: identity.personaCtx };
  return {
    personaName: standIn,
    personaCtx: `Name: ${standIn}\nThe player has no persona of their own: they direct the whole party, which ${standIn} leads.`,
  };
}

/** The host's own room character as the player, with the room's other players' characters named as
 *  fighting beside them. */
function roomPersonaContext(
  host: { name: string; description: string },
  others: readonly string[],
): { personaName: string; personaCtx: string } {
  let personaCtx = `Name: ${host.name}\n`;
  const description = cardPromptText(host.description);
  if (description) personaCtx += `${description}\n`;
  if (others.length > 0)
    personaCtx += `This is a shared game. Other players play ${others.join(", ")}, each their own character, and every one of them is in the party and fights.\n`;
  return { personaName: host.name, personaCtx };
}

/** Every room player's character in the fight's party: one the model left out goes in with a plain
 *  attack, as a ruleset fight reads its numbers off the character's sheet anyway. */
export function withRoomCharacters(party: unknown, others: readonly string[]): Array<Record<string, unknown>> {
  const members = Array.isArray(party) ? (party as Array<Record<string, unknown>>) : [];
  const present = new Set(
    members.map((member) => (typeof member.name === "string" ? normalizeCharacterLookupName(member.name) : "")),
  );
  const missing = others.filter((name) => !present.has(normalizeCharacterLookupName(name)));
  if (missing.length === 0) return members;
  const template = members[0] ?? {};
  const hp = typeof template.maxHp === "number" && template.maxHp > 0 ? template.maxHp : 10;
  return [
    ...members,
    ...missing.map((name) => ({
      name,
      hp,
      maxHp: hp,
      attacks: [{ name: "Attack", type: "single-target", description: "A basic attack", power: 1, cooldown: 0 }],
      items: [],
      statuses: [],
    })),
  ];
}

function readChatMeta(raw: unknown): Record<string, unknown> | null {
  if (typeof raw !== "string") return (raw as Record<string, unknown> | null) ?? null;
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * Build context from the chat's selected Persona or character identity.
 * Chats without an explicit identity remain Persona-less in combat prompts.
 */
async function buildPersonaContext(
  chars: ReturnType<typeof createCharactersStorage>,
  chatPersonaId: string | null,
  chatMode?: string | null,
  personaCharacterId?: string | null,
  chatId?: string,
) {
  const persona = await resolveChatUserIdentity(chars, {
    id: chatId,
    personaId: chatPersonaId,
    personaCharacterId,
    mode: chatMode,
  });
  if (!persona) return { personaName: "User", personaCtx: "No persona information available.", found: false };
  let ctx = `Name: ${persona.name}\n`;
  const description = cardPromptText(persona.description);
  const personality = cardPromptText(persona.personality);
  const backstory = cardPromptText(persona.backstory);
  const appearance = cardPromptText(persona.appearance);
  if (description) ctx += `${description}\n`;
  if (personality) ctx += `${personality}\n`;
  if (backstory) ctx += `${backstory}\n`;
  if (appearance) ctx += `${appearance}\n`;
  // Surface configured persona stats (status bars + RPG attributes) so the
  // combat-init AI uses the user-defined HP instead of inventing values.
  // `personaStats` is stored as a JSON string of { enabled, bars, rpgStats? }.
  let personaStats: Record<string, unknown> | null = null;
  const personaStatsValue = (persona as typeof persona & { personaStats?: unknown }).personaStats;
  if (personaStatsValue) {
    if (typeof personaStatsValue === "string") {
      try {
        personaStats = JSON.parse(personaStatsValue);
      } catch {
        personaStats = null;
      }
    } else {
      personaStats = personaStatsValue as Record<string, unknown>;
    }
  }
  // Only configured maxes are exposed — combat always starts at full HP.
  // The bar/stat `value` field is the running gameplay value and is not
  // authoritative for combat entry.
  if (personaStats?.enabled && Array.isArray(personaStats.bars) && personaStats.bars.length > 0) {
    const renderedBars: string[] = [];
    for (const bar of personaStats.bars as Array<{ name: string; value: number; max: number }>) {
      const max = Number(bar.max);
      if (Number.isFinite(max) && max > 0) {
        renderedBars.push(`- ${bar.name} max: ${max}\n`);
      }
    }
    if (renderedBars.length > 0) {
      ctx += `Persona Stat Bars (configured max for each):\n${renderedBars.join("")}`;
    }
  }
  const personaRpg = personaStats?.rpgStats as RPGStatsConfig | undefined;
  const personaMaxHp = configuredHpMax(personaRpg);
  if (personaRpg?.enabled && personaMaxHp) {
    ctx += `Persona RPG Stats:\n`;
    ctx += `- Max HP: ${personaMaxHp}\n`;
    if (Array.isArray(personaRpg.attributes) && personaRpg.attributes.length > 0) {
      ctx += `- Attributes: ${personaRpg.attributes.map((a) => `${a.name} ${a.value}`).join(", ")}\n`;
    }
  }
  return { personaName: persona.name, personaCtx: ctx, found: true };
}

/** Get the latest game state context string for the chat. */
export async function buildGameStateContext(
  gsStorage: Pick<ReturnType<typeof createGameStateStorage>, "getLatest">,
  chatId: string,
  personaName: string,
  chatMeta?: Record<string, unknown> | null,
  /** Fields switched off in the Character Tracker's settings (#10266). */
  characterFieldsOff: readonly CharacterTrackerField[] = [],
) {
  const gs = await gsStorage.getLatest(chatId);
  if (!gs) return "";
  let ctx = "";
  if (gs.location) ctx += `Location: ${gs.location}\n`;
  if (gs.weather) ctx += `Weather: ${gs.weather}\n`;
  if (gs.time) ctx += `Time: ${gs.time}\n`;
  if (gs.date) ctx += `Date: ${gs.date}\n`;

  const playerStats = gs.playerStats
    ? typeof gs.playerStats === "string"
      ? JSON.parse(gs.playerStats)
      : gs.playerStats
    : null;
  if (playerStats) {
    ctx += `\n${personaName}'s Stats:\n`;
    if (playerStats.stats?.length) {
      for (const s of playerStats.stats) ctx += `  ${s.name}: ${s.value}/${s.max}\n`;
    }
    if (playerStats.inventory?.length) {
      ctx += `${personaName}'s Inventory:\n`;
      for (const item of playerStats.inventory) {
        ctx += `  - ${item.name}${item.quantity > 1 ? ` x${item.quantity}` : ""}\n`;
      }
    }
    if (playerStats.attributes) {
      const a = playerStats.attributes;
      ctx += `Attributes: STR ${a.str}, DEX ${a.dex}, CON ${a.con}, INT ${a.int}, WIS ${a.wis}, CHA ${a.cha}\n`;
    }
  }

  // Fallback: if playerStats.attributes is missing (it is never seeded today),
  // surface the player's Game Mode character-sheet attributes so the encounter
  // init prompt can scale combat stats to match the build.
  if (!playerStats?.attributes && chatMeta) {
    const cards = Array.isArray(chatMeta.gameCharacterCards)
      ? (chatMeta.gameCharacterCards as Array<Record<string, unknown>>)
      : [];
    const playerCard = cards[0];
    const rpgStats = playerCard?.rpgStats as { attributes?: Array<{ name: string; value: number }> } | undefined;
    const mapped = mapSheetAttributesToRPG(rpgStats?.attributes);
    const ordered: Array<keyof typeof mapped> = ["str", "dex", "con", "int", "wis", "cha"];
    const present = ordered.filter((k) => mapped[k] != null);
    if (present.length > 0) {
      const labels: Record<string, string> = {
        str: "STR",
        dex: "DEX",
        con: "CON",
        int: "INT",
        wis: "WIS",
        cha: "CHA",
      };
      const line = present.map((k) => `${labels[k]} ${mapped[k]}`).join(", ");
      ctx += `${personaName}'s Character Sheet Attributes: ${line}\n`;
    }
  }

  const presentChars = gs.presentCharacters
    ? typeof gs.presentCharacters === "string"
      ? JSON.parse(gs.presentCharacters)
      : gs.presentCharacters
    : [];
  if (presentChars.length) {
    ctx += `\nPresent Characters:\n`;
    // A hidden or switched-off mood keeps its stored text, so it is dropped here rather than sent to the model.
    const visibleChars = omitCharacterTrackerFields(
      compactPresentCharactersForHiddenFields(presentChars, parseTrackerHiddenFields(gs.hiddenTrackerFields)),
      characterFieldsOff,
    ) as Array<{ name: string; mood?: string; action?: string }>;
    for (const pc of visibleChars) {
      ctx += `  - ${pc.name} (${pc.mood ?? ""}): ${pc.action}\n`;
    }
  }
  return ctx;
}

// ──────────────────────────────────────────────
// Prompt Builders
// ──────────────────────────────────────────────

/** What an attack does, read leniently: a word for one of the four ("damage", "healing") is that
 *  one, and any other word leaves it unsaid rather than refusing the fight (laptop 2026-10-25:
 *  `kind: "damage"` refused a whole setup). */
const ATTACK_KIND_WORDS: Record<string, "attack" | "heal" | "buff" | "debuff"> = {
  damage: "attack",
  harm: "attack",
  offense: "attack",
  offensive: "attack",
  strike: "attack",
  melee: "attack",
  ranged: "attack",
  healing: "heal",
  restore: "heal",
  support: "buff",
  boon: "buff",
  hinder: "debuff",
  control: "debuff",
  curse: "debuff",
};
const encounterAttackKindSchema = z
  .preprocess(
    (value) => {
      if (typeof value !== "string") return value;
      const word = value.trim().toLowerCase();
      return ATTACK_KIND_WORDS[word] ?? word;
    },
    z.enum(["attack", "heal", "buff", "debuff"]).optional(),
  )
  .catch(undefined);

/** The shape a blueprint has to arrive in. Only ever loosened, never tightened: the Game Master
 *  writes prose and numbers, and the Engine checks what it will act on rather than the whole reply.
 *  Hoisted out of the handler so it is built once and a regression can drive it. */
export const encounterBlueprintSchema = z
  .object({
    party: z.array(
      z
        .object({
          projectile: z.boolean().optional(),
          requiresSight: z.boolean().optional(),
          aiHints: combatAiHintsSchema.optional(),
          // Caught unaware as the fight begins (1.237); a ruleset fight reads it.
          surprised: z.boolean().optional().catch(undefined),
          // Where the story put them (2026-10-24); a ruleset fight reads it.
          start: z.enum(COMBAT_START_PLACES).optional().catch(undefined),
          // What it set up before the fight, standing as it begins (1.462); a ruleset fight reads it.
          standing: z
            .array(
              z
                .object({
                  entry: z.string().min(1).max(200),
                  at: z.enum(["self", "between"]).optional().catch(undefined),
                  stores: z.string().min(1).max(200).optional().catch(undefined),
                  on: z.array(z.string().min(1).max(200)).max(12).optional().catch(undefined),
                  kind: z.string().min(1).max(80).optional().catch(undefined),
                  mode: z.string().min(1).max(200).optional().catch(undefined),
                  into: z.string().min(1).max(200).optional().catch(undefined),
                  spares: z.array(z.string().min(1).max(80)).max(8).optional().catch(undefined),
                  tag: z.string().min(1).max(80).optional().catch(undefined),
                  kinds: z.array(z.string().min(1).max(80)).max(16).optional().catch(undefined),
                })
                .strip(),
            )
            .max(6)
            .optional()
            .catch(undefined),
          spellSlots: z.record(z.string().regex(/^[1-9]$/), z.number().int().min(0).max(100)).optional(),
          attacks: z
            .array(
              z
                .object({
                  ...lenientCombatInterruptFields,
                  kind: encounterAttackKindSchema,
                  mpCost: z.number().min(0).max(10000).optional(),
                })
                .passthrough(),
            )
            .optional(),
        })
        .passthrough(),
    ),
    enemies: z.array(
      z
        .object({
          projectile: z.boolean().optional(),
          requiresSight: z.boolean().optional(),
          aiHints: combatAiHintsSchema.optional(),
          // Caught unaware as the fight begins (1.237); a ruleset fight reads it, and any other fight checks such an opponent's morale first.
          surprised: z.boolean().optional().catch(undefined),
          // What it set up before the fight, standing as it begins (1.462); a ruleset fight reads it.
          standing: z
            .array(
              z
                .object({
                  entry: z.string().min(1).max(200),
                  at: z.enum(["self", "between"]).optional().catch(undefined),
                  stores: z.string().min(1).max(200).optional().catch(undefined),
                  on: z.array(z.string().min(1).max(200)).max(12).optional().catch(undefined),
                  kind: z.string().min(1).max(80).optional().catch(undefined),
                  mode: z.string().min(1).max(200).optional().catch(undefined),
                  into: z.string().min(1).max(200).optional().catch(undefined),
                  spares: z.array(z.string().min(1).max(80)).max(8).optional().catch(undefined),
                  tag: z.string().min(1).max(80).optional().catch(undefined),
                  kinds: z.array(z.string().min(1).max(80)).max(16).optional().catch(undefined),
                })
                .strip(),
            )
            .max(6)
            .optional()
            .catch(undefined),
          // Fights in its own lair (1.315); a ruleset fight reads it.
          inLair: z.boolean().optional().catch(undefined),
          // Where the Game Master starts it (2026-10-24); a ruleset fight reads it.
          start: z.enum(COMBAT_START_PLACES).optional().catch(undefined),
          // What it has on it (1.795), the ruleset's items by name; a ruleset fight reads it.
          carrying: z.array(z.string().min(1).max(200)).max(16).optional().catch(undefined),
          spellSlots: z.record(z.string().regex(/^[1-9]$/), z.number().int().min(0).max(100)).optional(),
          boss: combatBossSchema.optional(),
          mp: z.number().min(0).max(100000).optional(),
          maxMp: z.number().min(0).max(100000).optional(),
          // The ruleset's own terms for this opponent. A malformed stat block costs its
          // opponent the proposal, never the whole blueprint: the Engine falls back to the
          // bestiary and then to the tier.
          creature: z.string().max(200).optional().catch(undefined),
          // What an invented one is (a humanoid cultist), which spells that hold only some read.
          creatureType: z.string().max(80).optional().catch(undefined),
          tier: z.string().max(80).optional().catch(undefined),
          proposed: rulesetProposedCreatureSchema.optional().catch(undefined),
          attacks: z
            .array(
              z
                .object({
                  ...lenientCombatInterruptFields,
                  kind: encounterAttackKindSchema,
                  mpCost: z.number().min(0).max(10000).optional(),
                })
                .passthrough(),
            )
            .optional(),
        })
        .passthrough()
        .refine(({ mp, maxMp }) => mp === undefined || maxMp === undefined || mp <= maxMp, "Invalid resource pool."),
    ),
  })
  .passthrough();

/** How many bestiary names one blueprint prompt lists. A Game Master reads the list and picks from
 *  it, so it is a ceiling on the reading rather than on the bestiary.
 *  ponytail: the first sixty in declaration order, with no filtering of any kind. A bestiary big
 *  enough that the right creature falls off the end wants the list narrowed by the scene, and that
 *  is the upgrade path. */
export const ENCOUNTER_BESTIARY_INDEX_MAX = 60;

/** How many catalog entry names one list of the sheet brief shows. The names are what lets a Game
 *  Master give an invented caster spells this ruleset actually has.
 *  Enough for a whole spell list (5e's SRD has about 320), so the Game Master picks from what is there
 *  rather than inventing one it lacks (laptop party A: Ray of Sickness). */
export const ENCOUNTER_SHEET_NAMES_MAX = 400;

/** The ruleset's own sheet, as a Game Master needs it to write an invented creature on it: every id
 *  with what it may hold, and the lists a fight reads with the names their catalogs offer. */
export interface EncounterSheetBrief {
  abilities: string[];
  skills: { ids: string[]; tiers: string[] };
  saves: { ids: string[]; tiers: string[] };
  fields: string[];
  lists: Array<{
    id: string;
    columns: string[];
    counts?: string;
    nameColumn?: string;
    /** The sheet fields its catalogs are organised by (a filter that `startFrom`s them). */
    openBy: string[];
    names: string[];
    more: number;
  }>;
}

/** What a ruleset that resolves its own fights lends the blueprint prompt: the rungs an opponent is
 *  picked from, the names already written, and the ids a proposed stat block has to be written in. */
export interface EncounterRulesetBrief {
  tiers: Array<{ id: string; label: string; worth?: number }>;
  /** What a fight may be worth for this party (1.803), when the ruleset has a budget. */
  budget?: RulesetEncounterBudget | null;
  /** The highest tier one enemy alone fits that budget at, a boss's included (laptop 2026-10-26:
   *  every invented boss was asked at CR 5 and brought down to CR 3). */
  budgetTop?: { id: string; label: string };
  bestiary: Array<{ label: string; tier: string }>;
  /** Bestiary creatures the latest words of the story name, whether or not the list above reaches them
   *  (laptop 2026-10-26: a player's Giant Crocodile, past the list's sixty, was made up as another). */
  named?: Array<{ label: string; tier?: string }>;
  budgets: string[];
  saves: string[];
  damageTypes: string[];
  /** The creature types an invented enemy is one of (Hold Person holds only a humanoid). */
  creatureTypes: string[];
  sheet: EncounterSheetBrief;
  /** The reactions its bestiaries hold, by name: the only ones an invented enemy can take. */
  reactions?: string[];
  /** The enemies that got away from an earlier fight and are kept to come back, by the name they
   *  are kept under. */
  returning?: string[];
}

/** How many kept enemies the prompt names: past this, the ones kept first are left unsaid. */
const ENCOUNTER_RETURNING_MAX = 12;

/** The names of the enemies a game keeps to come back (`gameReturningFoes`), each once, the latest
 *  kept last. Only a name the Game Master writes again brings one back as it left (cheap-GM playtest
 *  2026-10-26: a foe that fled the first fight came back renamed, a tier higher and at full health),
 *  and nothing told it the name. */
export function encounterReturningNames(stored: unknown): string[] {
  if (!stored || typeof stored !== "object" || Array.isArray(stored)) return [];
  const names: string[] = [];
  const seen = new Set<string>();
  for (const foe of Object.values(stored as Record<string, unknown>)) {
    const name = (foe as { name?: unknown } | null)?.name;
    if (typeof name !== "string" || !name.trim()) continue;
    const key = name.trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    names.push(name.trim());
  }
  return names.slice(-ENCOUNTER_RETURNING_MAX);
}

/** The sheet brief, with the names each catalog-fed list offers read out of the catalogs that feed
 *  it. A catalog that cannot be read costs its list the names, never the prompt. */
async function encounterSheetBrief(
  definition: RulesetDefinition,
  packageId: string | null,
): Promise<EncounterSheetBrief> {
  const sheet = definition.sheet;
  const tierIds = definition.resolution.proficiencyTiers.map((tier) => tier.id);
  const combat = definition.combat!;
  const readBy = new Map<string, string | undefined>();
  for (const source of combat.attacks ?? []) readBy.set(source.list, undefined);
  for (const source of combat.abilities ?? []) {
    const counts = [
      source.onlyWhen ? `a row counts only when "${source.onlyWhen}" is true` : "",
      source.alwaysWhen ? `or when "${source.alwaysWhen.column}" is ${JSON.stringify(source.alwaysWhen.equals)}` : "",
    ]
      .filter(Boolean)
      .join(" ");
    readBy.set(source.list, counts || undefined);
  }
  const lists: EncounterSheetBrief["lists"] = [];
  // One read per catalog, however many of these lists it feeds.
  const reads = new Map<string, ReturnType<typeof loadRulesetCatalogEntries>>();
  for (const [id, counts] of readBy) {
    const list = sheet.lists.find((candidate) => candidate.id === id);
    if (!list) continue;
    const nameColumn = list.columns.find((column) => column.type === "text")?.id;
    const names: string[] = [];
    const openBy = new Set<string>();
    let total = 0;
    for (const catalog of definition.catalogs ?? []) {
      if (!catalog.feeds?.includes(id)) continue;
      for (const filter of catalog.filters ?? []) if (filter.startFrom) openBy.add(filter.startFrom.field);
      try {
        if (!reads.has(catalog.id)) reads.set(catalog.id, loadRulesetCatalogEntries(packageId, definition, catalog));
        const read = await reads.get(catalog.id)!;
        if (!read.ok) continue;
        for (const entry of read.entries) {
          if (!entry.rows?.some((row) => row.list === id)) continue;
          total++;
          if (names.length < ENCOUNTER_SHEET_NAMES_MAX) names.push(entry.label);
        }
      } catch (error) {
        logger.warn(error, "[game/combat:init] Could not read catalog %s of %s", catalog.id, definition.id);
      }
    }
    lists.push({
      id,
      columns: list.columns.map((column) => `${column.id} (${column.type}${column.required ? ", required" : ""})`),
      ...(counts ? { counts } : {}),
      ...(nameColumn ? { nameColumn } : {}),
      openBy: [...openBy],
      names,
      more: total - names.length,
    });
  }
  return {
    abilities: sheet.abilities.map((ability) => `${ability.id} ${ability.min} to ${ability.max}`),
    skills: { ids: sheet.skills.map((skill) => skill.id), tiers: sheet.skillTiers ?? tierIds },
    saves: { ids: sheet.saves.map((save) => save.id), tiers: sheet.saveTiers ?? tierIds },
    fields: sheet.fields.flatMap((field) =>
      field.type === "number"
        ? [`${field.id} ${field.min} to ${field.max}`]
        : field.type === "enum"
          ? [`${field.id} one of ${field.values.join("|")}`]
          : field.type === "boolean"
            ? [`${field.id} true or false`]
            : field.type === "dice"
              ? [`${field.id} dice such as 1d8`]
              : [`${field.id} text up to ${field.maxLength} characters`],
    ),
    lists,
  };
}

/** The brief for a game whose ruleset declares `combat`, or null for every other game, which gets
 *  exactly the prompt it got before this existed. */
export async function encounterRulesetBrief(
  definition: RulesetDefinition,
  packageId: string | null,
  /** The party's sheet cards and the game's difficulty, for the encounter budget (1.803), with the
   *  cards whose member left the party and the live sheets that say who is dead. */
  party?: { cards: unknown; difficulty: GameDifficulty; away?: readonly string[]; live?: RulesetLiveStates | null },
  /** The story's latest words (the player's message, the Game Master's reply), for the bestiary
   *  creatures they name. */
  story?: ReadonlyArray<string | undefined>,
): Promise<EncounterRulesetBrief | null> {
  const combat = definition.combat;
  if (!combat) return null;
  const bestiary: EncounterRulesetBrief["bestiary"] = [];
  const creatures: RulesetCatalogEntriesById = {};
  for (const catalog of definition.catalogs ?? []) {
    if (catalog.holds !== "creatures") continue;
    try {
      const read = await loadRulesetCatalogEntries(packageId, definition, catalog);
      if (!read.ok) {
        logger.warn("[game/combat:init] Bestiary %s of %s could not be read", catalog.id, definition.id);
        continue;
      }
      creatures[catalog.id] = read.entries;
      for (const entry of read.entries) {
        if (!entry.creature || bestiary.length >= ENCOUNTER_BESTIARY_INDEX_MAX) break;
        bestiary.push({ label: entry.label, tier: entry.creature.tier });
      }
    } catch (error) {
      logger.warn(error, "[game/combat:init] Could not read bestiary %s of %s", catalog.id, definition.id);
    }
  }
  // Weighed for those who will fight, as the director weighs the fight: never one who left the party,
  // nor the dead (a brief for a party of four, where two fought, had its enemies cut down after).
  const away = new Set((party?.away ?? []).map((name) => normalizeCharacterLookupName(name)));
  const budget =
    party && combat.threat?.budget
      ? rulesetEncounterBudget(
          definition,
          [...rulesetSheetBuildsByName(definition, party.cards).entries()]
            .filter(([key, build]) => !away.has(key) && !rulesetSheetDead(definition, build, party.live?.[key]))
            .map(([, build]) => rulesetBudgetLevel(combat.threat!.budget!, build.fields)),
          party.difficulty,
        )
      : null;
  const top = budget
    ? (combat.threat?.tiers ?? [])
        .filter(
          (tier) =>
            tier.worth !== undefined && rulesetFightWorth(definition, [tier.id], budget.members) <= budget.bossWorth,
        )
        .at(-1)
    : undefined;
  return {
    tiers: (combat.threat?.tiers ?? []).map((tier) => ({
      id: tier.id,
      label: tier.label,
      ...(tier.worth !== undefined ? { worth: tier.worth } : {}),
    })),
    budget,
    ...(top ? { budgetTop: { id: top.id, label: top.label } } : {}),
    bestiary,
    ...(() => {
      const named = story ? rulesetBestiaryNamedIn(creatures, story) : [];
      return named.length ? { named } : {};
    })(),
    // A budget of no count is one only a condition fills, so it is not one an invented creature spends.
    budgets: combat.economy.budgets.filter((budget) => budget.count > 0).map((budget) => budget.id),
    saves: definition.sheet.saves.map((save) => save.id),
    damageTypes: [...(combat.damageTypes ?? [])],
    creatureTypes: (combat.creatureTypes?.types ?? []).map((type) => type.id),
    sheet: await encounterSheetBrief(definition, packageId),
    reactions: rulesetBestiaryReactionNames(creatures),
  };
}

/** The bestiary the GM picks Classic Marinara foes from: the setting's families at the party's level. */
export function marinaraEncounterBrief(
  chatMeta: Record<string, any> | null | undefined,
  setupConfig: Record<string, any> | null | undefined,
  hasRuleset: boolean,
): { menu: ReturnType<typeof marinaraBestiaryMenu>; region?: string } | null {
  if (hasRuleset || setupConfig?.marinaraClasses !== true) return null;
  const setting = marinaraBestiarySetting(
    typeof chatMeta?.gameWorldKit?.id === "string" ? chatMeta.gameWorldKit.id : null,
    typeof setupConfig?.genre === "string" ? setupConfig.genre : null,
  );
  const levels = (Array.isArray(chatMeta?.gameCharacterCards) ? chatMeta.gameCharacterCards : []).flatMap(
    (card: Record<string, unknown>) => {
      const progression = readMarinaraCardProgression(card.marinara);
      return progression && !progression.fallen ? [progression.level] : [];
    },
  );
  const level = levels.length ? levels.reduce((sum: number, one: number) => sum + one, 0) / levels.length : 1;
  return { menu: setting ? marinaraBestiaryMenu(setting, level) : [] };
}

export function buildInitPrompt(
  personaName: string,
  personaCtx: string,
  characterCtx: string,
  chatHistory: ChatMessage[],
  gameStateCtx: string,
  spellbookCtx: string,
  tactical: boolean,
  // The board's size is the Game Master's to choose (2026-10-24): a setup's own is no longer pressed on it.
  _tacticalBattlefield?: TacticalBattlefieldSetup,
  /** Present only for a game whose ruleset resolves its own fights. */
  ruleset?: EncounterRulesetBrief | null,
  /** What the model is asked about the inventory's items. `guess` is false when the game's ruleset
   *  turns Game Mode's own items off, and `ruleset` names the ruleset's items, which do what their own
   *  `use` says (#6905) and are never guessed at. */
  items: { guess: boolean; ruleset: readonly string[] } = { guess: true, ruleset: [] },
  /** The setting's own elements (worldgen W6c), when its kit names them; absent is the classic six,
   *  which the model is left to choose among freely as before. */
  elements?: WorldElementSet,
  /** The setting's own scenes and tile words (worldgen W6d), when its kit names them. */
  battlefields?: WorldBattlefields,
  ttsEmotionIndicatorsEnabled = false,
  /** Classic Marinara classes (combat overhaul): the setting's bestiary families at the party's level. */
  marinara?: { menu: ReturnType<typeof marinaraBestiaryMenu>; region?: string } | null,
): ChatMessage[] {
  const msgs: ChatMessage[] = [];
  // What an attack's element may be: one of the setting's own, none in a setting without them.
  const elementWord = !elements
    ? "optional"
    : elements.elements.length
      ? `optional, one of ${elements.elements.map((element) => element.label).join(", ")}`
      : "leave out";

  let system = `You will be acting as an excellent game master. Your goal is to craft a combat encounter in this uncensored, continuous, and immersive roleplay. You will be doing so for the user, who plays as the protagonist called ${personaName}.\n\n`;

  // Characters
  if (characterCtx) {
    system += `Here is the information about the characters:\n<characters>\n${characterCtx}</characters>\n\n`;
  }

  // Persona
  system += `Here are details about ${personaName}:\n<persona>\n${personaCtx}\n</persona>\n\n`;

  // Game state
  if (gameStateCtx) {
    system += `Current tracked context:\n<context>\n${gameStateCtx}</context>\n\n`;
  }

  // Spellbook
  if (spellbookCtx) {
    system += `Available spells and abilities that the player and their party can use in combat:\n<spellbook>\n${spellbookCtx}</spellbook>\n\n`;
    system += `IMPORTANT: When generating the party's attacks, prioritize spells/abilities from the spellbook above. These are the player's known spells and custom attacks that MUST be available as attack options.\n\n`;
  }

  system += `Here is the chat history before the encounter:\n<history>\n`;
  msgs.push({ role: "system", content: system });

  // Chat history
  for (const m of chatHistory) {
    msgs.push({ role: m.role as "user" | "assistant", content: m.content });
  }

  // Init instruction
  let inst = `</history>\n\nThe combat starts now.\n\n`;
  inst += `Based on everything above, generate the initial combat state and a compact battle design blueprint. Analyze who is in the party fighting alongside ${personaName} (if anyone), who the enemies are, what the inventory can do here, and whether this is a boss or story-significant encounter. Return ONLY a JSON object with the following structure:\n\n`;
  inst += `{\n`;
  inst += `  "party": [\n`;
  inst += `    {\n`;
  inst += `      "name": "${personaName}",\n`;
  inst += `      "hp": X,\n`;
  inst += `      "maxHp": X,\n`;
  inst += `      "attacks": [{"name": "Attack", "type": "single-target|AoE|both", "description": "what it does", "power": 1.2, "cooldown": 0, "element": "${elementWord}", "statusEffect": "optional"}],\n`;
  inst += `      "items": ["Item Name x3"],\n`;
  inst += `      "statuses": [],\n`;
  if (tactical) {
    inst += `      "class": "fighter|knight|rogue|archer|mage|healer",\n`;
    inst += `      "movementMode": "walk|fly|teleport",\n`;
  }
  inst += `      "isPlayer": true\n`;
  inst += `    }\n`;
  inst += `  ],\n`;
  inst += `  "enemies": [\n`;
  inst += `    {\n`;
  inst += `      "name": "Enemy Name",\n`;
  inst += `      "hp": X,\n`;
  inst += `      "maxHp": X,\n`;
  inst += `      "attacks": [{"name": "Attack1", "type": "single-target|AoE|both", "description": "what it does", "power": 1.3, "cooldown": 2, "element": "${elementWord}", "statusEffect": "optional"}],\n`;
  inst += `      "statuses": [],\n`;
  inst += `      "description": "Brief enemy description",\n`;
  if (tactical) {
    inst += `      "class": "fighter|knight|rogue|archer|mage|healer",\n`;
    inst += `      "movementMode": "walk|fly|teleport",\n`;
  }
  if (marinara && !ruleset) {
    inst += `      "family": "a family id from the bestiary list below, when one of them is this enemy",\n`;
    inst += `      "tier": "minion|standard|elite|boss",\n`;
  }
  if (ruleset) {
    inst += `      "creature": "a name from the bestiary list below, when one of them is this enemy",\n`;
    inst += `      "tier": "one of the threat tier ids listed below",\n`;
    inst += `      "carrying": ["what it has on it, each named as one of this ruleset's items"],\n`;
    if (ruleset.creatureTypes.length > 0)
      inst += `      "creatureType": "always, for an enemy in no bestiary or one whose creature only stands in for what it is: what it is, ${ruleset.creatureTypes.join("|")}",\n`;
    inst += `      "proposed": {"health":12,"defense":13,"initiativeModifier":2,"tier":"tier id","speed":30,"saves":{"save id":2},"resist":["damage type"],"actions":[{"id":"strike","name":"Strike","budget":"budget id","toHit":4,"damage":{"dice":"1d6","flat":2,"type":"damage type"}}]},\n`;
  }
  inst += `      "sprite": "emoji or brief visual description"\n`;
  inst += `    }\n`;
  inst += `  ],\n`;
  inst += `  "environment": "Brief description of the combat environment",\n`;
  inst += `  "styleNotes": {\n`;
  inst += `    "environmentType": "${(battlefields ?? WORLD_DEFAULT_BATTLEFIELDS).scenes.map((scene) => scene.label).join("|")}",\n`;
  inst += `    "atmosphere": "bright|dark|foggy|stormy|calm|eerie|chaotic|peaceful",\n`;
  inst += `    "timeOfDay": "dawn|day|dusk|night|twilight",\n`;
  inst += `    "weather": "clear|rainy|snowy|windy|stormy|overcast"\n`;
  inst += `  },\n`;
  inst += `  "battlefield": {\n`;
  if (tactical) inst += `    "formation": "line|ambush|surrounded|skirmish|defense",\n`;
  inst += `    "terrainBrief": {\n`;
  inst += `      "exposure": "exposed|sheltered|unknown"`;
  if (tactical) {
    inst += `,\n      "size": "small|medium|large|huge|vast|colossal",\n      "outline": "box|round|cavern|valley|broken",\n`;
    inst += `      "features": [{"terrain":"plains|forest|mountain|ruin|water|wall","placement":"center|north|south|east|west","shape":"patch|barrier"}],\n`;
    inst += `      "scatter": {"terrain":"forest|mountain|ruin|water|wall","share":0.5}`;
  }
  inst += `\n    }\n  },\n`;
  if (items.guess) {
    inst += `  "itemEffects": [\n`;
    inst += `    {"name":"Inventory item name","target":"self|ally|enemy|any","type":"heal|damage|buff|debuff|status|utility","description":"what this item does in this fight","power":0.3,"element":"${elementWord}","status":{"name":"Wet","emoji":"💧","duration":2,"modifier":-2,"stat":"defense"},"consumes":true}\n`;
    inst += `  ],\n`;
  }
  inst += `  "mechanics": [\n`;
  inst += `    {"name":"Boss mechanic name","description":"clear rule and stakes","ownerName":"Boss name","trigger":"round_interval|hp_threshold|on_hit|on_attack|passive","interval":5,"hpThreshold":50,"counterplay":"how the player can respond","effectType":"damage_all|damage_one|buff_self|debuff_party|status_party|status_enemy","power":0.45,"element":"${elementWord}","status":{"name":"Stunned","emoji":"⚡","duration":1,"modifier":-3,"stat":"speed"}}\n`;
  inst += `  ],\n`;
  inst += `  "dialogueCues": [\n`;
  inst += `    {"speaker":"Named ally or named enemy","type":"main|side|extra|thought|whisper","expression":"angry","content":"A short battle line.","trigger":"intro|round|attack|hit|charge|phase_75|phase_50|phase_25|low_hp|victory|defeat","round":2,"everyNRounds":5}\n`;
  inst += `  ],\n`;
  inst += `  "visuals": {"isBossFight": false, "encounterTier": "common|miniboss|boss|special", "enemyImagePrompts": [{"name":"Enemy Name","prompt":"portrait prompt"}], "backgroundPrompt": "optional boss arena background prompt", "illustrationPrompt": "optional boss fight splash illustration prompt", "slug": "optional-short-slug"}\n`;
  inst += `}\n\n`;
  inst += `IMPORTANT NOTES:\n`;
  inst += `- For each party member and enemy, include aiHints: {proficiency: "novice|trained|veteran|master", temperament: "mindless|reckless|cautious|opportunistic|protective|supportive|disciplined|cowardly|patient|methodical|coordinated|fanatical|arrogant|territorial|cruel|honourable|hungry", mind: "mindless|instinct|cunning|tactical|genius", named: true, morale: 2..12, leader: true, shifts: [{on: "bloodied|ally-down|leader-down|cornered", to: <a temperament>}]}. Use established identity and training, not HP or appearance. Omit temperament when personality is unknown; do not mistake negated traits for positive evidence. mind is how much thought it puts into a fight: mindless only for things that never think (constructs, oozes, zombies, skeletons, husks and other walking dead or blighted shells), instinct for animals, cunning for dim but scheming foes, tactical for anyone who plans, genius for brilliant ones (a lich, an ancient dragon, a sphinx). Give mind for every combatant, except where a ruleset bestiary listed below says it for that creature: then give it only when the story changes it (a dominated or maddened creature). Temperament mindless goes only with mind mindless. Temperament fanatical only for zealots who never break and give no thought to their own lives (cultists, a holy warrior sworn to die). Temperament arrogant only for the proud and mighty who think a fight beneath them until it hurts (a dragon, a lich, a vampire lord). Temperament territorial only for guardians who hold their ground and chase only those who shoot at them from afar (a golem at a gate, a treant in its grove). Temperament cruel only for the sadistic who relish suffering (a ghoul, a hag, a devil); whether it may strike the fallen is the game's setting, not yours. Temperament honourable only for those who fight fair and spare the beaten (a knight, a metallic dragon, a celestial). Temperament hungry only for predators that seize one victim and drag it off to feed (a giant crocodile, a roper, a grick). Give named: true only to a named individual of the story (a rival, a villain's lieutenant, a known NPC), never to a nameless guard or beast. morale is how steady an enemy is when the fight turns against it, on the old games' 2 to 12 scale (2 breaks at the first scare, 12 never does): give it only where its source states one or the story makes it plain (fanatics, a cowed press-gang); otherwise leave it out and the Engine reads it off mind and temperament. Give leader: true to the one enemy its side follows (a bandit chief, a pack's alpha), whose fall shakes the rest. Give shifts only where the story says a combatant changes as the fight turns (a proud duelist turns methodical once bloodied, a cornered thief turns reckless, a loyal guard turns reckless when its leader falls); the first that happens applies, once. These values are protocol enums and must not be translated.\n`;
  inst += `- For every attack include kind: "attack|heal|buff|debuff" and a nonnegative mpCost. For every enemy include numeric mp and maxMp, preserving established resources. Otherwise give a finite pool appropriate to its skills. Class hints (fighter|knight|rogue|archer|mage|healer) may be supplied in either combat mode. Do not invent abilities to fit a temperament.\n`;
  inst += `- Explicitly identify each actual boss enemy with boss: {points: 3, anticipation: true, attackCost: 1, defendCost: 1, moveCost: 1}; omit boss for ordinary enemies and elites. This also applies to a solo boss. Do not infer boss status from HP alone. Boss skills may have legendaryCost: 1..3 when they are appropriate additional actions.\n`;
  inst += `- Mark actual spellcasting abilities with spell: true. For an established area attack, supply areaRadius: 1..3 and friendlyFire: true/false for Tactical; targetScope: "all-enemies" supplies explicit non-spatial group damage in Classic. Omit these for single-target spells. Only when the established kit includes one, represent an interrupting spell with reaction: "counterspell", spell: true, range: 3, and its real mpCost/cooldown. A defensive ward/interception can use reaction: "guard" with its real cost/range. Reaction-only abilities are not ordinary turn attacks. Do not give every caster Counterspell. You may supply range: 1..12 tiles for Tactical abilities; an ability used on oneself takes range: 1 or none. Spell slots may be supplied as spellSlots: {"3": 2} and slotLevel: 3 ONLY when established; otherwise use finite MP and omit slot fields. These are generic Engine rules, not a claim of 5e compliance.\n`;
  if (tactical)
    inst += `- battlefield.terrainBrief.size goes by the place, not the head count: small to large for a room, a clearing or a street; huge (24 by 16 squares) for a great hall, a wide cavern or an open field; vast (40 by 26) for a lair or a ruin, such as a dragon's castle ruins; colossal (64 by 40) only for a war's battlefield. Omit it to let the Engine size it by the fighters. battlefield.terrainBrief.outline is the shape of the place: round for a tower, an arena or a ring of stones; cavern for a cave; valley for a pass or a ravine between slopes; broken for a ruin, a dungeon or a castle whose walls have fallen; box for a hall, a street or open ground. Omit it to let the Engine shape it by the environment.\n`;
  inst += `- battlefield.terrainBrief.exposure: exposed only when the actual combat site is open to outdoor weather; sheltered for enclosed/covered sites; unknown if context cannot establish either. Apply this in both Classic and Tactical. Do not invent current weather.\n`;
  inst += `- On each combatant, projectile and requiresSight are optional boolean traits of their BASIC attack. On each attack/skill, supply its own projectile/requiresSight booleans when grounded in its actual mechanics (arrows are projectiles; sight-aimed attacks require sight). These flags control weather penalties. Do not infer traits from translated names or grant weather immunity. Omitted flags receive no weather accuracy modifier.\n`;
  inst += `- Describe the environment at THIS encounter's current location, using current scene details. Do not reuse a world-creation terrain template.\n`;
  inst += `- attacks: each has "name" and "type" (single-target, AoE, or both). Add cooldown/status/element only when useful.\n`;
  inst += `- allies: include ${personaName} and any party members or nearby NPCs clearly fighting on ${personaName}'s side. Every party member at the scene fights, however hurt: one on 1 health is in the fight unless the story has them unconscious, held or elsewhere. Give allies battle-specific attacks inspired by their cards/context.\n`;
  inst += `- enemies: weak enemies can have one simple attack; bosses and elites should have multiple attacks and one memorable mechanic.\n`;
  inst += items.guess
    ? `- items: DO NOT invent inventory. itemEffects must only describe how existing inventory items from context work in this encounter. Examples: potion heals, bottle of alcohol can wet/prime a target for fire.${
        items.ruleset.length
          ? ` The game's ruleset already says what these items do, so give no itemEffects for them: ${items.ruleset.join(", ")}.`
          : ""
      }\n`
    : `- items: the game's ruleset says what its own items do in a fight, so give no itemEffects.\n`;
  inst += `- mechanics: use sparingly. Boss charge attacks should include interval, counterplay, effectType, and a matching dialogueCue with trigger "charge".\n`;
  inst += `- dialogueCues: optional, short, and only for named allies, named enemies, bosses, or important NPCs. Generic unnamed enemies should not get voiced lines.\n`;
  if (ttsEmotionIndicatorsEnabled) {
    inst += `- Inside spoken dialogueCues.content strings only: ${TTS_EMOTION_CUE_GUIDANCE} Keep the JSON structure and the speaker, type, expression, and trigger fields unchanged.\n`;
  }
  inst += `- visuals: set isBossFight true only for bosses/story-significant enemies. backgroundPrompt/illustrationPrompt are optional and only for important fights.\n`;
  inst += `- visuals.encounterTier: classify the whole encounter — "common" for ordinary fights, "miniboss" for elites or named mid-tier threats, "boss" for true bosses, "special" for unique story encounters (rivals, scripted duels, otherworldly events). When unsure, use "common".\n`;
  if (tactical) {
    inst += `- battlefield.formation: pick the arrangement matching how the scene led into combat — ambushed → ambush, encircled → surrounded, holding/defending a position → defense, sudden chance encounter → skirmish, otherwise line.\n`;
    inst += `- class: pick each combatant's tactical role from how they fight — ranged bow/gun users → archer, spellcasters → mage, dedicated healers → healer, fast skirmishers/assassins → rogue, armored defenders → knight, otherwise fighter.\n`;
    inst += `- movementMode: use fly only when established context says the combatant can sustain battlefield flight, teleport only when established context says they can reliably teleport during combat, otherwise walk. Do not invent movement powers.\n`;
    inst += `- battlefield.terrainBrief: describe at most four important semantic terrain features supported by the scene. A barrier may use only wall, water, or mountain. Do not repeat the same terrain/placement/shape combination. The server generates and validates exact tiles. scatter turns a share of the open ground (0.05 to 0.6) into one terrain spread over the board: 0.5 is every other cell, 0.25 one cell in four, 0.1 a few patches. Pick the share the scene describes (a flooded field or a dense wood is 0.4 to 0.6, a rubble-strewn ruin 0.2 to 0.3); omit it for a place that is not mostly that ground.\n`;
    // The setting's own words for the tiles (worldgen W6d), so the model knows what each id stands for here.
    const tileWords = TACTICAL_TERRAINS.filter(
      (terrain) => battlefields && battlefields.tiles[terrain] !== WORLD_DEFAULT_BATTLEFIELDS.tiles[terrain],
    ).map((terrain) => `${terrain} is ${battlefields!.tiles[terrain]}`);
    if (tileWords.length) {
      inst += `- battlefield.terrainBrief.features: in this setting ${tileWords.join(", ")}. Write the terrain id, not the setting's word.\n`;
    }
  }
  inst += `- statuses: format {"name":"Status","emoji":"💀","duration":X,"modifier":-2,"stat":"attack|defense|speed|hp"}\n`;
  inst += `- HP values: if the persona section above lists a configured Max HP (from stat bars named HP/Health/etc, or from "Max HP" under Persona RPG Stats), use that EXACT number for the player's maxHp, and set hp = maxHp so combat starts at full health. If a character ally has a "Max HP: N" line in its block, do the same for that ally. Do NOT invent or "rebalance" a defined Max HP, and do NOT start any combatant below full HP at combat init. Only invent HP for combatants (enemies, unstatted allies) that have no defined HP in the context.\n`;
  inst += `- RPG attribute scaling: when the context lists Attributes for the player or an ally (STR/DEX/CON/INT/WIS/CHA, on a roughly 8-20 D&D-style scale), let those values shape the generated stats: high STR → stronger physical attack power; high DEX → higher speed and accuracy; high CON → larger HP pool when HP is not already defined; high INT/WIS/CHA → stronger magical/support attack power for casters. Treat 10 as average and scale proportionally. Do NOT override an explicitly configured Max HP using these attributes.\n`;
  inst += `- Use the player's stats/inventory from the context to populate their data. Return ONLY the JSON.\n`;
  inst += `- Write ALL text values (environment, descriptions, attack names, item names, etc.) in the same language the chat history is written in.\n`;
  inst += `- Surprise: give "surprised": true to every party member or enemy the scene shows was caught unaware (it did not notice the ambush or the attackers before the fight began). Leave it out for anyone who saw it coming, and for everybody when nobody was caught off guard.\n`;
  if (ruleset) {
    inst += `\nTHIS GAME'S RULESET RESOLVES ITS OWN FIGHTS. Describe every enemy in the ruleset's own terms as well:\n`;
    inst += `- Threat tiers, hardest rung last. Use an id exactly as written: ${ruleset.tiers.map((tier) => `${tier.id} (${tier.label}${tier.worth !== undefined ? `, worth ${tier.worth}` : ""})`).join(", ") || "this ruleset declares none"}.\n`;
    const budget = ruleset.budget;
    if (budget) {
      inst += `- Budget: this game is played at ${budget.step.label} for a party of ${budget.members} (level${budget.levels.length === 1 ? "" : "s"} ${budget.levels.join(", ")}), so the enemies' worths together should come to at most ${budget.worth}${budget.bossWorth > budget.worth ? `, or ${budget.bossWorth} for a fight with a boss in it` : ""}.${ruleset.budgetTop ? ` One enemy alone, a boss too, fits it at ${ruleset.budgetTop.id} at most: give no invented enemy a higher tier.` : ""} Many weak enemies or a few strong ones, never more than that. A party that has not rested since its last fight is weaker than its levels say: spend less. An invented enemy is brought down a tier by the Engine while the fight is over budget; a bestiary creature is counted as it is, so choose fewer of them, and one far beyond the budget alone does not come: lesser creatures of its kind that fit come in its place, and it stays out of the fight for the story to keep.\n`;
    }
    inst += `- Bestiary this ruleset already ships: ${ruleset.bestiary.map((entry) => `${entry.label} [${entry.tier}]`).join(", ") || "it ships none"}.\n`;
    if (ruleset.named?.length)
      inst += `- Named in the story and in the bestiary: ${ruleset.named.map((entry) => (entry.tier ? `${entry.label} [${entry.tier}]` : entry.label)).join(", ")}.\n`;
    inst += `- When the story or a player names a creature the bestiary holds, use that entry rather than inventing one.\n`;
    inst += `- For each enemy, give "creature" with a bestiary name when one of them IS this enemy. One of a kind on the list with its own name, a rank or a flourish of gear is still that creature: a raider, a chief or an armoured one of a listed kind is that kind, named in "creature" while its own name stays in "name". Only an enemy that is no kind on the list goes without "creature": then give "tier" with the rung this enemy belongs on, judged from the scene and the party, never from its hp.\n`;
    inst += `- Add "proposed" only for an enemy that is in no bestiary and needs its own numbers. The Engine pulls a proposal onto the tier's scale, so write what the enemy IS and let it be adjusted.\n`;
    inst += `- Inside "proposed", every id must come from this ruleset: budgets are ${ruleset.budgets.join(", ") || "none"}; saves are ${ruleset.saves.join(", ") || "none"}; damage types are ${ruleset.damageTypes.join(", ") || "untyped only"}. A name this ruleset does not have is dropped.\n`;
    inst += `- A breath, or an attack that lands in a cone, a line or an area, is one of its "attacks" named for what it is (a breath has Breath in its name), with "areaRadius" or the word cone or line in its "description": the Engine makes it an area its targets save against for half, back on a recharge, as this ruleset's bestiary breaths are. Inside "proposed", such an action may give its own "area" ({"shape":"cone|line|burst","size":N}), "save" ({"save":"save id","difficulty":N,"onSuccess":"half"}) and "recharge" ({"dice":{"count":1,"sides":N},"from":N}) in place of "toHit".\n`;
    inst += `- Keep the hp, attack, defense, speed and level fields as well. They are the Engine's own numbers and are used outside the fight.\n`;
    inst += `- An enemy the story already hurt before this fight (a blow, a spell or a fall that landed on it in the narration, not one only tried or refused) is the one exception to starting at full HP: give it hp below its maxHp by the share it lost, and the Engine begins it with that share of its health. Every other enemy has hp equal to maxHp. The party's health comes from their sheets.\n`;
    inst += `- Gear: an enemy has on it only what its bestiary entry rolls for, which is often nothing. Give any enemy things to carry whenever it fits who they are and where the fight is: a bandit with a healing potion, a guard with the cell key, a cultist with the letter that names their master, a scout with a horn. Not every enemy needs something, but an encounter where nobody carries anything is the exception. To decide what it carries yourself (a bandit with two healing potions, a guard with the cell key), give "carrying": ["item name", "item name"], one line an item, named exactly as this ruleset's items are, and coins as one line with how many ("9 gold pieces": the purse a thief took, which drops when it is beaten); it then has exactly those, and [] means nothing at all. It uses what it can in the fight, and what is left drops when it is beaten. Leave it out to let its bestiary decide. Whatever the scene or your own narration says an enemy has (the stolen salves, the key on a belt) goes in its "carrying", or the fight never knows it is there.\n`;
    inst += ruleset.reactions?.length
      ? `- Reactions: an enemy's reaction is one of its "attacks" with "kind": "buff", named exactly as this ruleset's bestiary has it, and only these work: ${ruleset.reactions.join(", ")}. Write no other reaction for it.\n`
      : `- Reactions: this ruleset's bestiary has none, so write no reaction for an enemy.\n`;
    if (ruleset.returning?.length) {
      inst += `- Enemies that got away from an earlier fight, which the Engine keeps as they left it: ${ruleset.returning.join(", ")}. One of them back in this fight is written under exactly that name, never a new one or a new title; the Engine brings it back with the tier and the wounds it left with, whatever else is written for it.\n`;
    }
    inst += `- Lair: give "inLair": true to an enemy the party is fighting inside its own lair (a dragon in its cave, a lich in its tomb). Its lair then acts each round. Leave it out anywhere else.\n`;
    if (tactical) {
      inst += `- Where each begins on the board: you place every enemy. Give an enemy "start" when the scene says where it is: "front" or "rear" of its own side, "ahead" of it alone, on the party's "flank", "behind" the party, "among" them, or "hidden" in cover. Leave it out to keep it in its side's formation. The players place their own characters, so give a party member "start" ONLY when the story put them somewhere as the fight began (the wizard who walked into the cavern first is at the "front" when the goblins spring); leave it out for everybody else.\n`;
    }
    inst += `- Set up beforehand: give "standing": [{"entry": "its own spell's name", "at": "between" or "self"}] to a party member or enemy the scene shows set up a lasting ward, glyph or hallowed ground before the fight began (a Glyph of Warding on the door, Hallow over the shrine). "between" puts it between them and their foes, "self" where they stand; for a glyph holding a spell, add "stores": "that spell's name". A spell cast beforehand that is not a ward on the ground (Heroes' Feast, Foresight, a buff) may be listed the same way with "on": ["names of those it was cast on"], and is in effect as the fight starts. A ward that works on one sort of creature (Hallow's extra effect) may add "kind": "that creature type". A spell cast beforehand that is done one of several ways (the creature Find Familiar calls, or the damage type Forbiddance deals) adds "mode": "that way's name". A ward that strikes the sorts of creature its caster named (Forbiddance's) adds "kinds": ["those creature types"]. A creature a party member's sheet already keeps ("With them") comes into the fight on its own, and so does a shape it keeps ("In the shape of"), so neither is listed; never list a party member's change of their own shape (Wild Shape). A spell cast beforehand into something that stores it (a Ring of Spell Storing, a shield guardian) adds "into": "that item's or creature's name", with "on": ["its holder's name"] when somebody else holds it. Only for what the scene says was really done; leave it out otherwise.\n`;
    const sheet = ruleset.sheet;
    inst += `- An enemy whose power comes from this ruleset's own lists and pools (a spellcaster, say) may be proposed as a SHEET instead of numbers: "proposed": {"tier":"tier id","sheet":{"abilities":{},"skills":{},"saves":{},"fields":{},"lists":{}}}. Give no health, defense, initiativeModifier, speed, abilities or saves beside a sheet: the Engine builds it exactly as it builds a character, fills in anything left out with the ruleset's defaults, and then holds it to the tier. Every id must come from this sheet:\n`;
    inst += `  - abilities: ${sheet.abilities.join(", ") || "none"}\n`;
    inst += `  - skills, each set to one of ${sheet.skills.tiers.join("|")}: ${sheet.skills.ids.join(", ") || "none"}\n`;
    inst += `  - saves, each set to one of ${sheet.saves.tiers.join("|")}: ${sheet.saves.ids.join(", ") || "none"}\n`;
    inst += `  - fields: ${sheet.fields.join("; ") || "none"}\n`;
    for (const list of sheet.lists) {
      inst += `  - lists.${list.id}: rows of ${list.columns.join(", ")}${list.counts ? `; ${list.counts}` : ""}\n`;
      if (list.nameColumn && list.names.length > 0) {
        inst += `    A row may name an entry this ruleset offers, as {"${list.nameColumn}":"<name>"}, and the Engine fills in the rest of it: ${list.names.join(", ")}${list.more > 0 ? `, and ${list.more} more` : ""}. Give an invented creature only names this ruleset offers: one it does not have does nothing in a fight, so pick the nearest one it has.\n`;
      }
      if (list.openBy.length > 0) {
        inst += `    Which of these a creature may have depends on ${list.openBy.map((field) => `fields.${field}`).join(" and ")}, so set it.\n`;
      }
    }
    inst += `  - An enemy that is not a boss may only have what this ruleset opens to its sheet, and only needs the entries it should certainly have: the Engine fills its other choices from its aiHints, by temperament and proficiency. A boss is written in full by you and may be the exception: it may have anything this ruleset offers, and nothing is filled in for it.\n`;
    inst += `  - A caster you make up has one role (it blasts, heals, or holds the party back) and spells that fit its theme and tier: two or three that cost nothing and at most ${RULESET_INVENTED_CASTER_MOST} that spend its pools, its class level about what its tier would have, and every spell one its class can learn (a sorcerer has no warlock's spells; give it the class whose spells you want). At most one or two that take somebody out of the fight on one failed save, and a spell that stops another spell only on a boss. A spell its sheet cannot pay for is dropped, and past ${RULESET_INVENTED_CASTER_MOST} the rest go, unless it is a boss of legend (with legendaryResistance or signature actions): a famed archmage, a god. Prefer a caster from the bestiary above when one fits, and give a caster others to stand in front of it, or make it the boss.\n`;
  }

  if (marinara && !ruleset) {
    inst += `- This game fights with Classic Marinara classes. Add a top-level "encounterDifficulty": "easy|normal|hard|deadly" for how hard the story means this fight to be (normal for most fights; deadly only for a true climax).\n`;
    inst += `- Give every enemy a tier: minion (fodder that goes down fast), standard, elite (a captain, a veteran beast) or boss (one per fight at most, only a true boss, never below party level 5). The Engine fits the fight to the party: too many or too strong enemies are lowered a tier or held back.\n`;
    inst += `- A boss only when the story calls for one (a climax, a named villain), never in a chance encounter.\n`;
    inst += `- Add a top-level "encounterKind": "chance" for a chance meeting (wandering beasts, roadside bandits, whatever the party stumbles on), or "story" for a fight the story set up. In a chance encounter the Engine now and then adds a rare treasure creature that flees after a few rounds. Add "treasure": true only when the story itself has found such a rare treasure creature.\n`;
    if (marinara.region) inst += `- ${marinara.region}\n`;
    if (marinara.menu.length) {
      inst += `- ${marinara.region ? "Bestiary of what lives where this fight is" : "Bestiary for this setting at the party's level"}. When an enemy is one of these, give its family id exactly as written and keep its name as listed or the story's own name for it; HP and attacks you write for it are ignored, the bestiary decides them:\n`;
      for (const one of marinara.menu)
        inst += `  - ${one.familyId}: ${one.name} (${one.kind}, ${one.role}; tiers ${one.tiers.join("/")}). ${one.summary}\n`;
    }
  }
  msgs.push({ role: "user", content: inst });
  return msgs;
}

function buildActionPrompt(
  personaName: string,
  personaCtx: string,
  characterCtx: string,
  chatHistory: ChatMessage[],
  action: string,
  combatStats: { party: CombatPartyMember[]; enemies: CombatEnemy[]; environment: string },
  playerActions: CombatPlayerActions | null,
  encounterLog: EncounterLogEntry[],
  narrative: NarrativeStyle,
  spellbookCtx: string,
): ChatMessage[] {
  const msgs: ChatMessage[] = [];

  let system = `You are the game master managing this combat encounter. You must not play as ${personaName} — only describe what happens as a result of their actions and control NPCs/enemies.\n\n`;
  if (characterCtx) {
    system += `<characters>\n${characterCtx}</characters>\n\n`;
  }
  system += `<persona>\n${personaCtx}\n</persona>\n\n`;
  if (spellbookCtx) {
    system += `Available spells and abilities:\n<spellbook>\n${spellbookCtx}</spellbook>\n\n`;
  }
  msgs.push({ role: "system", content: system });

  // Recent chat history for context (already sliced to historyDepth by caller)
  for (const m of chatHistory) {
    msgs.push({ role: m.role as "user" | "assistant", content: m.content });
  }

  // Previous combat actions
  if (encounterLog.length) {
    let log = "Previous Combat Actions:\n";
    for (const e of encounterLog) {
      log += `- ${e.action}\n`;
      if (e.result) log += `  ${e.result}\n`;
    }
    msgs.push({ role: "user", content: log });
  }

  // Current combat state + action + response format
  let state = `Current Combat State:\n`;
  state += `Environment: ${combatStats.environment || "Unknown location"}\n\n`;
  state += `Party Members:\n`;
  for (const m of combatStats.party) {
    state += `- ${m.name}${m.isPlayer ? " (Player)" : ""}: ${m.hp}/${m.maxHp} HP\n`;
    const attacks = m.isPlayer && playerActions?.attacks ? playerActions.attacks : m.attacks;
    const items = m.isPlayer && playerActions?.items ? playerActions.items : m.items;
    if (attacks?.length) state += `  Attacks: ${attacks.map((a) => (typeof a === "string" ? a : a.name)).join(", ")}\n`;
    if (items?.length) state += `  Items: ${items.join(", ")}\n`;
    if (m.statuses?.length) state += `  Status Effects: ${m.statuses.map((s) => `${s.emoji} ${s.name}`).join(", ")}\n`;
  }
  state += `\nEnemies:\n`;
  for (const e of combatStats.enemies) {
    state += `- ${e.name} (${e.sprite || ""}): ${e.hp}/${e.maxHp} HP\n`;
    if (e.description) state += `  ${e.description}\n`;
    if (e.attacks?.length) state += `  Attacks: ${e.attacks.map((a) => a.name).join(", ")}\n`;
    if (e.statuses?.length) state += `  Status Effects: ${e.statuses.map((s) => `${s.emoji} ${s.name}`).join(", ")}\n`;
  }

  state += `\n${personaName}'s Action: ${action}\n\n`;
  state += `Respond ONLY with a JSON object:\n`;
  state += `{\n`;
  state += `  "combatStats": {\n`;
  state += `    "party": [{"name":"Name","hp":X,"maxHp":X,"statuses":[],"isPlayer":true|false}],\n`;
  state += `    "enemies": [{"name":"Name","hp":X,"maxHp":X,"statuses":[]}]\n`;
  state += `  },\n`;
  state += `  "playerActions": {\n`;
  state += `    "attacks": [{"name":"Attack","type":"single-target|AoE|both"}],\n`;
  state += `    "items": ["Item Name x3"]\n`;
  state += `  },\n`;
  state += `  "enemyActions": [{"enemyName":"Name","action":"what they do","target":"target"}],\n`;
  state += `  "partyActions": [{"memberName":"Name","action":"what they do","target":"target"}],\n`;
  state += `  "narrative": "The roleplay description of what happens"\n`;
  state += `}\n\n`;
  state += `If all enemies defeated: add "combatEnd": true, "result": "victory".\n`;
  state += `If all party defeated: add "combatEnd": true, "result": "defeat".\n`;
  state += `If interrupted: add "combatEnd": true, "result": "interrupted".\n\n`;
  state += `Update items/attacks if consumed. Status durations decrease each turn (remove at 0).\n`;
  state += `Scale difficulty: powerful foes take multiple rounds, weak foes fall quickly.\n`;
  state += `Write the narrative in ${narrative.tense} tense ${narrative.person}-person ${narrative.narration} from ${narrative.pov}'s point of view.\n`;
  state += `Build novel prose, vary structures, avoid GPTisms and purple prose. No asterisks or em-dashes. Under 150 words. Do not play for ${personaName}.\n`;
  state += `Write in the same language the chat history is written in.\n`;

  msgs.push({ role: "user", content: state });
  return msgs;
}

function buildSummaryPrompt(
  personaName: string,
  personaCtx: string,
  characterCtx: string,
  encounterLog: EncounterLogEntry[],
  result: string,
  narrative: NarrativeStyle,
): ChatMessage[] {
  const msgs: ChatMessage[] = [];

  let system = `You are summarizing a combat encounter that just concluded.\n\n`;
  if (characterCtx) {
    system += `<characters>\n${characterCtx}</characters>\n\n`;
  }
  system += `<persona>\n${personaCtx}\n</persona>\n\n`;
  msgs.push({ role: "system", content: system });

  let user = `Combat has ended with result: ${result}\n\nFull Combat Log:\n`;
  encounterLog.forEach((entry, i) => {
    user += `\nRound ${i + 1}:\n${entry.action}\n${entry.result}\n`;
  });
  user += `\n\nProvide a narrative summary of the entire fight.\n`;
  user += `Write in ${narrative.tense} tense ${narrative.person}-person ${narrative.narration} from ${narrative.pov}'s point of view.\n`;
  user += `Build novel prose, vary structures, avoid GPTisms and purple prose. Include dialogue from enemies/NPCs in direct quotes. Express ${personaName}'s actions using only indirect speech.\n`;
  user += `No asterisks, ellipses, or em-dashes. Explicit content allowed. Finish naturally.\n`;
  user += `Write in the same language the combat log is written in.\n`;

  msgs.push({ role: "user", content: user });
  return msgs;
}

// ──────────────────────────────────────────────
// Routes
// ──────────────────────────────────────────────

export async function encounterRoutes(app: FastifyInstance) {
  const chats = createChatsStorage(app.db);
  const connections = createConnectionsStorage(app.db);
  const chars = createCharactersStorage(app.db);
  const gsStorage = createGameStateStorage(app.db);
  const lbStorage = createLorebooksStorage(app.db);

  /** Load spellbook entries and format them as context text. */
  async function loadSpellbookContext(spellbookId: string | null | undefined): Promise<string> {
    if (!spellbookId) return "";
    const entries = await lbStorage.listEntriesByLorebooks([spellbookId]);
    if (!entries.length) return "";
    let ctx = "";
    for (const entry of entries) {
      if (!entry.enabled) continue;
      const e = entry as Record<string, unknown>;
      ctx += `<spell name="${e.name}">\n${e.content}\n</spell>\n`;
    }
    return ctx;
  }

  // ───────────────────────── INIT ─────────────────────────
  // One fight setup at a time for a chat (playtest B1): a second request while one is running, from
  // the chat opened again or another tab, waits for it and gets the same answer instead of asking the
  // model again, which may take minutes.
  const settingUp = new Map<string, Promise<{ status: number; body: unknown }>>();
  type SetupReply = { status(code: number): { send(body: unknown): unknown } };
  app.post<{ Body: EncounterInitRequest }>("/init", async (req, reply) => {
    const chatId = typeof req.body?.chatId === "string" ? req.body.chatId : "";
    let pending = chatId ? settingUp.get(chatId) : undefined;
    if (!pending) {
      const answered = { status: 200, body: undefined as unknown };
      const recorder: SetupReply = {
        status: (code) => ({
          send: (body) => {
            answered.status = code;
            answered.body = body;
            return answered;
          },
        }),
      };
      const running = initEncounter(req.body, recorder).then((result) => {
        if (result !== answered) answered.body = result;
        return answered;
      });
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
    const answer = await pending;
    return reply.status(answer.status).send(answer.body);
  });

  async function initEncounter(body: EncounterInitRequest, reply: SetupReply): Promise<unknown> {
    const { chatId, connectionId, settings, spellbookId, debugMode } = body;
    const debugLog = (message: string, ...args: unknown[]) => {
      logDebugOverride(debugMode === true, message, ...args);
    };

    // Every refusal is logged with its reason: a setup that fails is otherwise silent on the server,
    // and the screen shows only that it failed.
    const refuse = (body: { error: string; reason?: string }, status = 502, err?: unknown) => {
      logger.warn(err ?? {}, "[game/combat:init] chatId=%s refused: %s", chatId || "(none)", body.error);
      return reply.status(status).send(body);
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
      // theirs, and every other player's is in the party (room playtest 2026-10-27: the guest's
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
        await loadCharacterTrackerFieldsOff(createAgentsStorage(app.db)),
      );
      const spellbookCtx = await loadSpellbookContext(spellbookId);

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
            away: await gameRulesetCardsAway(app.db, chatId, resolved.definition, chatMeta, chat.personaId),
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
      const storyFightFirst = await latestStoryFight(app.db, chatId, chatMeta);
      const regionGame =
        !fightRuleset && !storyFightFirst
          ? regionSpawnGame(
              await loadGameWorld(app.db, chatId, chatMeta),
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
        gameTtsEmotionIndicatorsEnabled(await createAppSettingsStorage(app.db).get(TTS_SETTINGS_KEY)),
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
          world: await loadGameWorld(app.db, chatId, chatMeta),
          replies: await dungeonSiteReplies(app.db, chatId, chatMeta),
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
      // that is no scene (cheap-GM playtest 2026-10-26: an iron arena and an underground cistern were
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
        combatState = { ...combatState, itemEffects: (await loadGameFightItems(app.db, chatMeta, guessed)).effects };
      }
      // Each party member fights with their own temperament, kept from fight to fight (Alyssa
      // 2026-10-31); one whose card has none yet keeps the one this fight read for them from now on.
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

      return { combatState };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      return refuse({ error: `Encounter init failed: ${message}` }, 500, err);
    }
  }

  // ───────────────────────── ACTION ─────────────────────────
  app.post<{ Body: EncounterActionRequest }>("/action", async (req, reply) => {
    const { chatId, connectionId, action, combatStats, playerActions, encounterLog, settings, spellbookId } = req.body;

    if (!chatId || !action || !combatStats || !settings) {
      return reply.status(400).send({ error: "Missing required fields: chatId, action, combatStats, settings" });
    }

    try {
      const chat = await chats.getById(chatId);
      if (!chat) return notFound(reply, "Chat not found");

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
      const spellbookCtx = await loadSpellbookContext(spellbookId);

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
        return { result: fallbackActionResult(req.body), invalid: true };
      }

      let actionResult: Record<string, unknown>;
      try {
        actionResult = parseJSON(result.content) as Record<string, unknown>;
      } catch {
        return { result: fallbackActionResult(req.body), invalid: true };
      }

      if (!actionResult?.combatStats) {
        return { result: fallbackActionResult(req.body), invalid: true };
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

      return { result: actionResult };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      return reply.status(500).send({ error: `Encounter action failed: ${message}` });
    }
  });

  // ───────────────────────── SUMMARY ─────────────────────────
  app.post<{ Body: EncounterSummaryRequest }>("/summary", async (request, reply) => {
    const { chatId, connectionId, encounterLog, result: combatResult, settings } = request.body;

    const validResults = ["victory", "defeat", "fled", "interrupted"];
    if (!chatId || !encounterLog?.length || !combatResult || !settings) {
      return reply.status(400).send({ error: "Missing required fields: chatId, encounterLog, result, settings" });
    }
    if (!validResults.includes(combatResult)) {
      return reply.status(400).send({ error: `Invalid result. Must be one of: ${validResults.join(", ")}` });
    }

    try {
      const chat = await chats.getById(chatId);
      if (!chat) return notFound(reply, "Chat not found");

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
        return reply.status(502).send({ error: "No response from AI for summary" });
      }

      const summary = result.content.replace(/\[FIGHT CONCLUDED\]\s*/i, "").trim();

      // #9117: the window was closed, or its request dropped, while the summary was written: it is not added, and the
      // chat is left as a fight that ended, not one still marked in progress.
      if (request.signal.aborted) {
        await chats.patchMetadata(chatId, { encounterActive: false }, { touchUpdatedAt: false }).catch(() => undefined);
        return reply.status(499).send({ error: "Summary cancelled" });
      }

      // Save the summary as a narrator message (not attributed to a specific character)
      const msg = await chats.createMessage({
        chatId,
        role: "assistant",
        characterId: null,
        content: summary,
      });

      await chats.patchMetadata(chatId, { encounterActive: false }, { touchUpdatedAt: false });

      return { summary, messageId: msg?.id ?? "" };
    } catch (err) {
      // #9117: the fight this summary belongs to is over either way; a failed write leaves the chat marked in
      // progress otherwise, and the next attempt would find a fight that never ended (Dottore LOW).
      await chats.patchMetadata(chatId, { encounterActive: false }, { touchUpdatedAt: false }).catch(() => undefined);
      const message = err instanceof Error ? err.message : "Unknown error";
      return reply.status(500).send({ error: `Encounter summary failed: ${message}` });
    }
  });
}
