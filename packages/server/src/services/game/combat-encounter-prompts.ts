// The combat encounter's prompts: the fight's setup (with the briefs a ruleset or Classic Marinara classes lend it),
// a turn of a model-run fight, and the summary when it ends.
import {
  marinaraBestiaryBeyond,
  marinaraBestiaryMenu,
  marinaraBestiarySetting,
  readMarinaraCardProgression,
  normalizeCharacterLookupName,
  rulesetBestiaryReactionNames,
  rulesetBestiaryNamedIn,
  rulesetBudgetLevel,
  rulesetEncounterBudget,
  rulesetFightWorth,
  rulesetUninventedLists,
  rulesetSheetBuildsByName,
  rulesetSheetDead,
  TACTICAL_TERRAINS,
  WORLD_DEFAULT_BATTLEFIELDS,
  RULESET_INVENTED_CASTER_MOST,
  type RulesetCatalogEntriesById,
  type RulesetDefinition,
  type WorldElementSet,
  type WorldBattlefields,
  type GameDifficulty,
  type RulesetEncounterBudget,
  type RulesetLiveStates,
  type NarrativeStyle,
  type CombatPartyMember,
  type CombatEnemy,
  type CombatPlayerActions,
  type EncounterLogEntry,
} from "@marinara-engine/shared";
import { logger } from "../../lib/logger.js";
import type { ChatMessage } from "../llm/base-provider.js";
import { TTS_EMOTION_CUE_GUIDANCE } from "../tts-emotion-guidance.js";
import { loadRulesetCatalogEntries } from "./ruleset-catalog.service.js";
import type { TacticalBattlefieldSetup } from "./tactical-battlefield.service.js";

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
  /** The highest tier one enemy alone fits that budget at, a boss's included (every invented boss was asked at CR 5 and brought down to CR 3). */
  budgetTop?: { id: string; label: string };
  bestiary: Array<{ label: string; tier: string }>;
  /** Bestiary creatures the latest words of the story name, whether or not the list above reaches them
   *  (a player's Giant Crocodile, past the list's sixty, was made up as another). */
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
 *  kept last. Only a name the Game Master writes again brings one back as it left (a foe that fled the first fight came back renamed, a tier higher and at full health),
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
  // A list closed to invented opponents is not one they are offered, even where an attack source or
  // another ability source reads it too.
  for (const id of rulesetUninventedLists(definition)) readBy.delete(id);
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

/** The brief for a game whose ruleset declares `combat`, or null for every other game. */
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
): {
  menu: ReturnType<typeof marinaraBestiaryMenu>;
  others?: ReturnType<typeof marinaraBestiaryMenu>;
  region?: string;
} | null {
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
  if (!setting) return { menu: [] };
  const menu = marinaraBestiaryMenu(setting, level);
  return { menu, others: marinaraBestiaryBeyond(setting, level, menu) };
}

export function buildInitPrompt(
  personaName: string,
  personaCtx: string,
  characterCtx: string,
  chatHistory: ChatMessage[],
  gameStateCtx: string,
  spellbookCtx: string,
  tactical: boolean,
  // The board's size is the Game Master's to choose, so the setup's own is not used.
  _tacticalBattlefield?: TacticalBattlefieldSetup,
  /** Present only for a game whose ruleset resolves its own fights. */
  ruleset?: EncounterRulesetBrief | null,
  /** What the model is asked about the inventory's items. `guess` is false when the game's ruleset
   *  turns Game Mode's own items off, and `ruleset` names the ruleset's items, which do what their own
   *  `use` says (#6905) and are never guessed at. */
  items: { guess: boolean; ruleset: readonly string[] } = { guess: true, ruleset: [] },
  /** The setting's own elements, when its kit names them; absent is the classic six,
   *  which the model is left to choose among freely as before. */
  elements?: WorldElementSet,
  /** The setting's own scenes and tile words, when its kit names them. */
  battlefields?: WorldBattlefields,
  ttsEmotionIndicatorsEnabled = false,
  /** Classic Marinara classes (combat overhaul): the setting's bestiary families at the party's level. */
  marinara?: {
    menu: ReturnType<typeof marinaraBestiaryMenu>;
    /** The setting's families that are not on the menu, for a story that has one all the same. */
    others?: ReturnType<typeof marinaraBestiaryMenu>;
    region?: string;
  } | null,
): ChatMessage[] {
  const msgs: ChatMessage[] = [];
  // What an attack's element may be: one of the setting's own, none in a setting without them.
  const elementWord = !elements
    ? "optional"
    : elements.elements.length
      ? `optional, one of ${elements.elements.map((element) => element.label).join(", ")}`
      : "leave out";

  let system = `You will be acting as an excellent game master. Your goal is to craft a combat encounter in this uncensored, continuous, and immersive roleplay. You will be doing so for the user, who plays as the protagonist called ${personaName}.\n\n`;

  if (characterCtx) {
    system += `Here is the information about the characters:\n<characters>\n${characterCtx}</characters>\n\n`;
  }

  system += `Here are details about ${personaName}:\n<persona>\n${personaCtx}\n</persona>\n\n`;

  if (gameStateCtx) {
    system += `Current tracked context:\n<context>\n${gameStateCtx}</context>\n\n`;
  }

  if (spellbookCtx) {
    system += `Available spells and abilities that the player and their party can use in combat:\n<spellbook>\n${spellbookCtx}</spellbook>\n\n`;
    system += `IMPORTANT: When generating the party's attacks, prioritize spells/abilities from the spellbook above. These are the player's known spells and custom attacks that MUST be available as attack options.\n\n`;
  }

  system += `Here is the chat history before the encounter:\n<history>\n`;
  msgs.push({ role: "system", content: system });

  for (const m of chatHistory) {
    msgs.push({ role: m.role as "user" | "assistant", content: m.content });
  }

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
    inst += `      "family": "a family id from the bestiary list below, when this enemy is one of them",\n`;
    inst += `      "tier": "minion|standard|elite|boss",\n`;
  }
  if (ruleset) {
    inst += `      "creature": "a name from the bestiary list below, when this enemy is one of them",\n`;
    inst += `      "tier": "one of the threat tier ids listed below",\n`;
    inst += `      "carrying": ["the items it carries, each named exactly like one of this ruleset's items"],\n`;
    if (ruleset.creatureTypes.length > 0)
      inst += `      "creatureType": "what kind of creature it is, one of ${ruleset.creatureTypes.join("|")}. Always give this for an enemy that is in no bestiary, or whose creature entry is only a stand-in for it",\n`;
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
  inst += `- For each party member and enemy, include aiHints: {proficiency: "novice|trained|veteran|master", temperament: "mindless|reckless|cautious|opportunistic|protective|supportive|disciplined|cowardly|patient|methodical|coordinated|fanatical|arrogant|territorial|cruel|honourable|hungry", mind: "mindless|instinct|cunning|tactical|genius", named: true, morale: 2..12, leader: true, shifts: [{on: "bloodied|ally-down|leader-down|cornered", to: <a temperament>}]}. Use established identity and training, not HP or appearance. Omit temperament when personality is unknown; do not mistake negated traits for positive evidence. mind is how much thought it puts into a fight: mindless only for things that never think (constructs, oozes, zombies, skeletons, husks and other walking dead or blighted shells), instinct for animals, cunning for dim but scheming foes, tactical for anyone who plans, genius for brilliant ones (a lich, an ancient dragon, a sphinx). Give mind for every combatant, except where a ruleset bestiary listed below says it for that creature: then give it only when the story changes it (a dominated or maddened creature). Temperament mindless goes only with mind mindless. Temperament fanatical only for zealots who never break and give no thought to their own lives (cultists, a holy warrior sworn to die). Temperament arrogant only for the proud and mighty who think a fight beneath them until it hurts (a dragon, a lich, a vampire lord). Temperament territorial only for guardians who hold their ground and chase only those who shoot at them from afar (a golem at a gate, a treant in its grove). Temperament cruel only for the sadistic who relish suffering (a ghoul, a hag, a devil); the game's settings decide whether it may attack downed characters, so do not decide that yourself. Temperament honourable only for those who fight fair and spare defeated enemies (a knight, a metallic dragon, a celestial). Temperament hungry only for predators that seize one victim and drag it off to feed (a giant crocodile, a roper, a grick). Give named: true only to a named individual of the story (a rival, a villain's lieutenant, a known NPC), never to a nameless guard or beast. morale is how likely an enemy is to keep fighting when the fight goes badly, on the 2 to 12 scale of older games (at 2 it flees at the first scare, and at 12 it never flees): give a morale value only where the enemy's source states one or the story makes it plain (fanatics, a cowed press-gang); otherwise leave it out and the Engine works it out from mind and temperament. Give leader: true to the one enemy its side follows (a bandit chief, a pack's alpha), whose defeat shakes the morale of the others. Give shifts only where the story says a combatant changes as the fight turns (a proud duelist turns methodical once bloodied, a cornered thief turns reckless, a loyal guard turns reckless when its leader falls); only the first shift that is triggered applies, and only once. These values are protocol enums and must not be translated.\n`;
  inst += `- For every attack include kind: "attack|heal|buff|debuff" and a nonnegative mpCost. For every enemy include numeric mp and maxMp, preserving established resources. Otherwise give a finite pool appropriate to its skills. Class hints (fighter|knight|rogue|archer|mage|healer) may be supplied in either combat mode. Do not invent abilities to fit a temperament.\n`;
  inst += `- Explicitly identify each actual boss enemy with boss: {points: 3, anticipation: true, attackCost: 1, defendCost: 1, moveCost: 1}; omit boss for ordinary enemies and elites. This also applies to a solo boss. Do not infer boss status from HP alone. Boss skills may have legendaryCost: 1..3 when they are appropriate additional actions.\n`;
  inst += `- Mark actual spellcasting abilities with spell: true. For an established area attack, supply areaRadius: 1..3 and friendlyFire: true/false for Tactical; targetScope: "all-enemies" supplies explicit non-spatial group damage in Classic. Omit these for single-target spells. Only when the established kit includes one, represent an interrupting spell with reaction: "counterspell", spell: true, range: 3, and its real mpCost/cooldown. A defensive ward/interception can use reaction: "guard" with its real cost/range. Reaction-only abilities are not ordinary turn attacks. Do not give every caster Counterspell. You may supply range: 1..12 tiles for Tactical abilities; an ability used on oneself takes range: 1 or none. Spell slots may be supplied as spellSlots: {"3": 2} and slotLevel: 3 ONLY when established; otherwise use finite MP and omit slot fields. These are generic Engine rules, not a claim of 5e compliance.\n`;
  if (tactical)
    inst += `- Choose battlefield.terrainBrief.size from the place, not from the number of combatants: small to large for a room, a clearing or a street; huge (24 by 16 squares) for a great hall, a wide cavern or an open field; vast (40 by 26) for a lair or a ruin, such as a dragon's castle ruins; colossal (64 by 40) only for a war's battlefield. Omit it to let the Engine choose the size from the number of combatants. battlefield.terrainBrief.outline is the shape of the place: round for a tower, an arena or a ring of stones; cavern for a cave; valley for a pass or a ravine between slopes; broken for a ruin, a dungeon or a castle whose walls have fallen; box for a hall, a street or open ground. Omit it to let the Engine shape it by the environment.\n`;
  inst += `- battlefield.terrainBrief.exposure: exposed only when the actual combat site is open to outdoor weather; sheltered for enclosed/covered sites; unknown if context cannot establish either. Apply this in both Classic and Tactical. Do not invent current weather.\n`;
  inst += `- On each combatant, projectile and requiresSight are optional boolean traits of their BASIC attack. On each attack/skill, supply its own projectile/requiresSight booleans when grounded in its actual mechanics (arrows are projectiles; sight-aimed attacks require sight). These flags control weather penalties. Do not infer traits from translated names or grant weather immunity. Omitted flags receive no weather accuracy modifier.\n`;
  inst += `- Describe the environment at THIS encounter's current location, using current scene details. Do not reuse a world-creation terrain template.\n`;
  inst += `- attacks: each has "name" and "type" (single-target, AoE, or both). Add cooldown/status/element only when useful.\n`;
  inst += `- allies: include ${personaName} and any party members or nearby NPCs clearly fighting on ${personaName}'s side. Every party member at the scene fights, no matter how hurt they are. A party member with 1 health still fights unless the story has them unconscious, held or somewhere else. Give allies battle-specific attacks inspired by their cards/context.\n`;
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
    inst += `- battlefield.terrainBrief: describe at most four important semantic terrain features supported by the scene. A barrier may use only wall, water, or mountain. Do not repeat the same terrain/placement/shape combination. The server generates and validates exact tiles. scatter turns a share of the open ground (0.05 to 0.6) into one terrain spread over the board: 0.5 is every other cell, 0.25 one cell in four, 0.1 a few patches. Pick the share the scene describes (a flooded field or a dense wood is 0.4 to 0.6, a rubble-strewn ruin 0.2 to 0.3); omit it for a place that is not mostly covered in that terrain.\n`;
    // The setting's own words for the tiles, so the model knows what each id stands for here.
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
    inst += `- Threat tiers, listed from easiest to hardest. Use an id exactly as written: ${ruleset.tiers.map((tier) => `${tier.id} (${tier.label}${tier.worth !== undefined ? `, worth ${tier.worth}` : ""})`).join(", ") || "this ruleset declares none"}.\n`;
    const budget = ruleset.budget;
    if (budget) {
      inst += `- Budget: this game is played at ${budget.step.label} for a party of ${budget.members} (level${budget.levels.length === 1 ? "" : "s"} ${budget.levels.join(", ")}), so the total worth of all enemies should be at most ${budget.worth}${budget.bossWorth > budget.worth ? `, or ${budget.bossWorth} for a fight with a boss in it` : ""}.${ruleset.budgetTop ? ` A single enemy, even a boss, can be at most tier ${ruleset.budgetTop.id} within this budget, so do not give an invented enemy a higher tier.` : ""} You may use many weak enemies or a few strong ones, but never exceed the budget. A party that has not rested since its last fight is weaker than its levels say, so use less of the budget. While the fight is over budget, the Engine lowers invented enemies by a tier. It does not lower bestiary creatures, so choose fewer of them. A bestiary creature that is far beyond the budget on its own does not join the fight: weaker creatures of its kind that fit the budget take its place, and the original stays out of the fight so the story can still use it.\n`;
    }
    inst += `- Bestiary this ruleset already ships: ${ruleset.bestiary.map((entry) => `${entry.label} [${entry.tier}]`).join(", ") || "it ships none"}.\n`;
    if (ruleset.named?.length)
      inst += `- Named in the story and in the bestiary: ${ruleset.named.map((entry) => (entry.tier ? `${entry.label} [${entry.tier}]` : entry.label)).join(", ")}.\n`;
    inst += `- When the story or a player names a creature the bestiary holds, use that entry rather than inventing one.\n`;
    inst += `- For each enemy, give "creature" with a bestiary name when one of them IS this enemy. An enemy of a listed kind is still that creature even if it has its own name, a rank or special gear: a raider, a chief or an armoured member of a listed kind is that kind, so name the kind in "creature" and keep the enemy's own name in "name". Leave out "creature" only for an enemy that is not any kind on the list: then give "tier" with the tier this enemy belongs in, judged from the scene and the party, never from its hp.\n`;
    inst += `- Add "proposed" only for an enemy that is in no bestiary and needs its own numbers. The Engine adjusts the proposed numbers to fit the tier, so describe what the enemy IS and let the Engine adjust the numbers.\n`;
    inst += `- Inside "proposed", every id must come from this ruleset: budgets are ${ruleset.budgets.join(", ") || "none"}; saves are ${ruleset.saves.join(", ") || "none"}; damage types are ${ruleset.damageTypes.join(", ") || "untyped only"}. A name this ruleset does not have is dropped.\n`;
    inst += `- A breath, or an attack that lands in a cone, a line or an area, is one of its "attacks" named for what it is (a breath has Breath in its name), with "areaRadius" or the word cone or line in its "description": the Engine turns it into an area attack: targets make a save to take half damage, and the attack has to recharge before it can be used again, like the breath attacks in this ruleset's bestiary. Inside "proposed", such an action may give its own "area" ({"shape":"cone|line|burst","size":N}), "save" ({"save":"save id","difficulty":N,"onSuccess":"half"}) and "recharge" ({"dice":{"count":1,"sides":N},"from":N}) in place of "toHit".\n`;
    inst += `- Keep the hp, attack, defense, speed and level fields as well. They are the Engine's own numbers and are used outside the fight.\n`;
    inst += `- An enemy the story already hurt before this fight (a hit, spell or fall that actually landed on it in the narration, not one that was only attempted or refused) is the one exception to starting at full HP: lower its hp below its maxHp in proportion to the health it lost, and the Engine starts it with the same fraction of its health. Every other enemy has hp equal to maxHp. The party's health comes from their sheets.\n`;
    inst += `- Gear: an enemy carries only what its bestiary entry rolls for, which is often nothing. Give any enemy things to carry whenever it fits who they are and where the fight is: a bandit with a healing potion, a guard with the cell key, a cultist with the letter that names their master, a scout with a horn. Not every enemy needs something, but an encounter where nobody carries anything is the exception. To decide what it carries yourself (a bandit with two healing potions, a guard with the cell key), give "carrying": ["item name", "item name"], one entry per item, named exactly as this ruleset's items are, and give coins as a single entry with the amount (for example "9 gold pieces" for a purse a thief stole, which drops when the thief is defeated). The enemy then carries exactly those items, and [] means it carries nothing. The enemy uses what it can in the fight, and what is left drops when it is defeated. Leave out "carrying" to let its bestiary entry decide. Whatever the scene or your own narration says an enemy has (the stolen salves, the key on a belt) goes in its "carrying", otherwise the fight will not include it.\n`;
    inst += ruleset.reactions?.length
      ? `- Reactions: an enemy's reaction is one of its "attacks" with "kind": "buff", named exactly as in this ruleset's bestiary, and only these reactions work: ${ruleset.reactions.join(", ")}. Write no other reaction for it.\n`
      : `- Reactions: this ruleset's bestiary has none, so write no reaction for an enemy.\n`;
    if (ruleset.returning?.length) {
      inst += `- These enemies escaped from an earlier fight, and the Engine saved the state they left in: ${ruleset.returning.join(", ")}. If one of them returns in this fight, write it under exactly that name, never a new name or a new title. The Engine brings it back with the tier and the wounds it had when it left, regardless of anything else you write for it.\n`;
    }
    inst += `- Lair: give "inLair": true to an enemy the party is fighting inside its own lair (a dragon in its cave, a lich in its tomb). Its lair then acts each round. Leave it out anywhere else.\n`;
    if (tactical) {
      inst += `- Starting positions on the board: you decide where every enemy starts. Give an enemy "start" when the scene says where it is: "front" or "rear" of its own side, "ahead" (alone, in front of its side), on the party's "flank", "behind" the party, "among" them, or "hidden" in cover. Leave it out to keep it in its side's formation. The players place their own characters, so give a party member "start" ONLY when the story put them somewhere as the fight began (the wizard who walked into the cavern first is at the "front" when the goblins spring); leave it out for everybody else.\n`;
    }
    inst += `- Set up beforehand: give "standing": [{"entry": "its own spell's name", "at": "between" or "self"}] to a party member or enemy who, according to the scene, set up a lasting ward, glyph or hallowed ground before the fight began (a Glyph of Warding on the door, Hallow over the shrine). "between" places it between that combatant and their enemies, and "self" places it where that combatant stands; for a glyph holding a spell, add "stores": "that spell's name". A spell cast beforehand that is not a ward on the ground (Heroes' Feast, Foresight, a buff) may be listed the same way with "on": ["names of those it was cast on"], and is in effect as the fight starts. A ward that works on one sort of creature (Hallow's extra effect) may add "kind": "that creature type". A spell cast beforehand that has several variants (the creature Find Familiar calls, or the damage type Forbiddance deals) adds "mode": "that variant's name". A ward that damages the creature types its caster named (Forbiddance's) adds "kinds": ["those creature types"]. A creature that a party member's sheet already tracks ("With them") joins the fight automatically, and so does a shape the sheet tracks ("In the shape of"), so do not list either one; never list a party member's change of their own shape (Wild Shape). A spell cast beforehand into something that stores it (a Ring of Spell Storing, a shield guardian) adds "into": "that item's or creature's name", with "on": ["its holder's name"] when somebody else holds it. Only add "standing" for things the scene says were actually done; otherwise leave it out.\n`;
    const sheet = ruleset.sheet;
    inst += `- An enemy whose power comes from this ruleset's own lists and pools (a spellcaster, say) may be proposed as a SHEET instead of numbers: "proposed": {"tier":"tier id","sheet":{"abilities":{},"skills":{},"saves":{},"fields":{},"lists":{}}}. Do not give health, defense, initiativeModifier, speed, abilities or saves along with a sheet: the Engine builds it exactly as it builds a character, fills in anything left out with the ruleset's defaults, and then limits it to the tier. Every id must come from this sheet:\n`;
    inst += `  - abilities: ${sheet.abilities.join(", ") || "none"}\n`;
    inst += `  - skills, each set to one of ${sheet.skills.tiers.join("|")}: ${sheet.skills.ids.join(", ") || "none"}\n`;
    inst += `  - saves, each set to one of ${sheet.saves.tiers.join("|")}: ${sheet.saves.ids.join(", ") || "none"}\n`;
    inst += `  - fields: ${sheet.fields.join("; ") || "none"}\n`;
    for (const list of sheet.lists) {
      inst += `  - lists.${list.id}: rows of ${list.columns.join(", ")}${list.counts ? `; ${list.counts}` : ""}\n`;
      if (list.nameColumn && list.names.length > 0) {
        inst += `    A row may name an entry this ruleset offers, as {"${list.nameColumn}":"<name>"}, and the Engine fills in the rest of it: ${list.names.join(", ")}${list.more > 0 ? `, and ${list.more} more` : ""}. Give an invented creature only names this ruleset offers: a name the ruleset does not have does nothing in a fight, so pick the closest name it does have.\n`;
      }
      if (list.openBy.length > 0) {
        inst += `    Which of these a creature may have depends on ${list.openBy.map((field) => `fields.${field}`).join(" and ")}, so set it.\n`;
      }
    }
    inst += `  - An enemy that is not a boss may only have the entries this ruleset makes available to its sheet, and you only need to write the entries it should definitely have: the Engine chooses the rest from its aiHints, based on temperament and proficiency. You write a boss's sheet in full, and a boss is the exception to this limit: it may have anything this ruleset offers, and the Engine fills in nothing for it.\n`;
    inst += `  - Give each spellcaster you invent one role (damage, healing, or hindering the party) and spells that fit its theme and tier: two or three spells that cost nothing, and at most ${RULESET_INVENTED_CASTER_MOST} spells that spend its pools. Its class level should be about what its tier would have, and every spell must be one its class can learn (a sorcerer cannot learn a warlock's spells, so give it the class whose spells you want). Give it at most one or two spells that can take a character out of the fight on a single failed save, and give a spell that stops another spell only to a boss. A spell that its sheet cannot pay for is dropped, and paid spells past the first ${RULESET_INVENTED_CASTER_MOST} are dropped too, unless it is a legendary boss (with legendaryResistance or signature actions), such as a famed archmage or a god. Prefer a caster from the bestiary above when one fits, and give a caster other enemies to stand in front of it, or make it the boss.\n`;
  }

  if (marinara && !ruleset) {
    inst += `- This game fights with Classic Marinara classes. Add a top-level "encounterDifficulty": "easy|normal|hard|deadly" for how hard the story intends this fight to be (normal for most fights; deadly only for a true climax).\n`;
    inst += `- Give every enemy a tier: minion (a weak enemy that is defeated quickly), standard, elite (a captain, a veteran beast) or boss (one per fight at most, only a true boss, never below party level 5). The Engine fits the fight to the party: too many or too strong enemies are lowered a tier or held back.\n`;
    inst += `- Use a boss only when the story calls for one (a climax, a named villain), never in a chance encounter.\n`;
    inst += `- Add a top-level "encounterKind": "chance" for a chance meeting (wandering beasts, roadside bandits, whatever the party stumbles on), or "story" for a fight the story set up. In a chance encounter the Engine now and then adds a rare treasure creature that flees after a few rounds. Add "treasure": true only when the story itself has found such a rare treasure creature.\n`;
    if (marinara.region) inst += `- ${marinara.region}\n`;
    if (marinara.menu.length) {
      inst += `- ${marinara.region ? "Bestiary of what lives where this fight is" : "Bestiary for this setting at the party's level"}. When an enemy is one of these, give its family id exactly as written and keep its name as listed or the story's own name for it; HP and attacks you write for it are ignored, the bestiary decides them:\n`;
      const line = (one: (typeof marinara.menu)[number]) =>
        `  - ${one.familyId}: ${one.name} (${one.kind}, ${one.role}; tiers ${one.tiers.join("/")}). ${one.summary}\n`;
      for (const one of marinara.menu) inst += line(one);
      if (marinara.others?.length) {
        inst += `- Rarer families. Take one of these only when the story names a creature that none above is, such as a troll where the list has a giant only here:\n`;
        for (const one of marinara.others) inst += line(one);
      }
    }
  }
  msgs.push({ role: "user", content: inst });
  return msgs;
}

export function buildActionPrompt(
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

  if (encounterLog.length) {
    let log = "Previous Combat Actions:\n";
    for (const e of encounterLog) {
      log += `- ${e.action}\n`;
      if (e.result) log += `  ${e.result}\n`;
    }
    msgs.push({ role: "user", content: log });
  }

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

export function buildSummaryPrompt(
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
