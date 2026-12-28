import {
  activePersonaStatRange,
  compactQuestProgressForContext,
  findPersonaStatBar,
  formatCustomTrackerFieldForPrompt,
  omitCharacterTrackerFields,
  parseTrackerHiddenFields,
  personaStatMin,
  resolvePersonaStatsFieldSettings,
  trackerReplyText,
  type CharacterTrackerField,
  type PersonaStatBar,
  type PersonaStatRange,
  type PersonaStatsFieldSettings,
} from "@marinara-engine/shared";
import { compactPresentCharactersForHiddenFields } from "../agents/agent-tracker-context.js";
import { formatBeholderStateForPrompt, normalizeBeholderState } from "../agents/beholder-state.js";
import { wrapContent } from "../prompt/format-engine.js";
import { parseJsonOrNull, trimmedStringOrNull } from "../../utils/large-json.js";

type WrapFormat = "xml" | "markdown" | "none";

type PromptMessage = {
  role: "system" | "user" | "assistant";
  content: string;
  contextKind?: "prompt" | "history" | "injection";
};

type GameStateSnapshotLike = {
  date?: string | null;
  time?: string | null;
  location?: string | null;
  weather?: string | null;
  temperature?: string | null;
  worldCustomFields?: unknown;
  presentCharacters?: unknown;
  personaStats?: unknown;
  personaPools?: unknown;
  playerStats?: unknown;
  hiddenTrackerFields?: unknown;
};

export const COMMITTED_TRACKER_AGENT_TYPES = new Set([
  "world-state",
  "character-tracker",
  "persona-stats",
  "quest",
  "custom-tracker",
  "inventory-tracker",
  "beholder",
]);

export const MAX_WORLD_CUSTOM_FIELDS_IN_COMMITTED_CONTEXT = 64;

const WORLD_RESERVED_CUSTOM_FIELD_NAMES = new Set(["date", "time", "location", "weather", "temperature"]);
const CHARACTER_RESERVED_CUSTOM_FIELD_NAMES = new Set([
  "emoji",
  "name",
  "mood",
  "appearance",
  "outfit",
  "thoughts",
  "stats",
]);

function finiteNumberText(value: unknown): string | null {
  const numberValue =
    typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : Number.NaN;
  return Number.isFinite(numberValue) ? String(numberValue) : null;
}

function formatStatValue(value: unknown, max: unknown): string {
  const valueText = finiteNumberText(value);
  const maxText = finiteNumberText(max);
  if (!valueText) return "unknown";
  return maxText ? `${valueText}/${maxText}` : valueText;
}

function isNonEmptyLine(line: string | null): line is string {
  return !!line;
}

function formatStatLine(stat: any): string | null {
  const name = trimmedStringOrNull(stat?.name);
  if (!name) return null;
  return `- ${name}: ${formatStatValue(stat?.value, stat?.max)}`;
}

/** What the persona's card adds to its bars' lines. */
interface PersonaStatLineArgs {
  /** The persona card's own bars, for the parts a saved row doesn't carry. */
  personaStatBars?: readonly PersonaStatBar[];
  /** Only the story's prompt has one: the text of the range the value is in, from `personaStatEffectReader`. */
  readPersonaStatEffect?: (range: PersonaStatRange) => string;
}

/**
 * Resolves the macros of a range's effect when its line is written, and only once: a block that is built twice for one
 * reply (a preset section and the shared context) then shows the same roll. Make a new one for each generation.
 */
export function personaStatEffectReader(resolve: (text: string) => string): (range: PersonaStatRange) => string {
  const effects = new Map<PersonaStatRange, string>();
  return (range) => {
    const read = effects.get(range);
    if (read !== undefined) return read;
    const effect = range.effect?.trim() ? resolve(range.effect).replace(/\s+/gu, " ").trim() : "";
    effects.set(range, effect);
    return effect;
  };
}

/** A persona's bar. One that doesn't start at 0 names both ends, which value/max can't. */
function formatPersonaStatLine(stat: any, args: PersonaStatLineArgs): string | null {
  const name = trimmedStringOrNull(stat?.name);
  const bar = name ? findPersonaStatBar(args.personaStatBars, name) : undefined;
  if (!bar) return formatStatLine(stat);
  const max = Number(stat.max);
  const min = personaStatMin(bar, max);
  const range = args.readPersonaStatEffect && activePersonaStatRange(bar, Number(stat.value), max);
  const effect = range ? args.readPersonaStatEffect!(range) : "";
  const label = range?.label.trim();
  const details = [min === 0 ? "" : `${min} to ${max}`, effect && label ? `${label}: ${effect}` : effect].filter(
    Boolean,
  );
  if (details.length === 0) return formatStatLine(stat);
  const value = min === 0 ? formatStatValue(stat.value, stat.max) : (finiteNumberText(stat.value) ?? "unknown");
  return `- ${name}: ${value} (${details.join("; ")})`;
}

/** The saved rows the Persona Stats section shows: none while that tracker or its status bars are off. */
function shownPersonaStatRows(args: {
  activeAgentIds: readonly string[];
  latestGameState: GameStateSnapshotLike | null | undefined;
  personaFieldSettings?: PersonaStatsFieldSettings;
}): any[] {
  if (!args.activeAgentIds.includes("persona-stats")) return [];
  if (args.personaFieldSettings && !args.personaFieldSettings.fieldsOn.includes("stats")) return [];
  const rows = parseJsonOrNull(args.latestGameState?.personaStats);
  return Array.isArray(rows) ? rows : [];
}

/** The effects the story's prompt is about to show, as written, for what their macros need read or decided first. */
export function shownPersonaStatEffects(args: {
  chatEnableAgents: boolean;
  activeAgentIds: readonly string[];
  latestGameState: GameStateSnapshotLike | null | undefined;
  personaFieldSettings?: PersonaStatsFieldSettings;
  personaStatBars: readonly PersonaStatBar[];
}): string[] {
  if (!args.chatEnableAgents) return [];
  return shownPersonaStatRows(args).flatMap((stat) => {
    const bar = findPersonaStatBar(args.personaStatBars, stat?.name);
    return activePersonaStatRange(bar, Number(stat?.value), Number(stat?.max))?.effect || [];
  });
}

function formatStatSummary(stat: any): string | null {
  const name = trimmedStringOrNull(stat?.name);
  if (!name) return null;
  return `${name}: ${formatStatValue(stat?.value, stat?.max)}`;
}

function normalizeTrackerFieldName(value: string) {
  return value.normalize("NFKC").trim().toLocaleLowerCase("en-US").replace(/\s+/gu, " ");
}

function formatNamedValueLine(field: unknown, reservedNames?: ReadonlySet<string>): string | null {
  if (!field || typeof field !== "object" || Array.isArray(field)) return null;
  const record = field as Record<string, unknown>;
  const name = trimmedStringOrNull(record.name);
  if (!name || reservedNames?.has(normalizeTrackerFieldName(name))) return null;
  // Data from before #11762 can hold a bare number.
  const value = trimmedStringOrNull(trackerReplyText(record.value));
  return value ? `${name}: ${value}` : null;
}

function formatCharacterLine(character: any): string | null {
  if (typeof character === "string") {
    const name = trimmedStringOrNull(character);
    return name ? `- ${name}` : null;
  }
  const name = trimmedStringOrNull(character?.name);
  if (!name) return null;

  const details: string[] = [];
  if (character.mood) details.push(`mood: ${character.mood}`);
  if (character.appearance) details.push(`appearance: ${character.appearance}`);
  if (character.outfit) details.push(`outfit: ${character.outfit}`);
  if (character.thoughts) details.push(`thoughts: ${character.thoughts}`);
  if (character.customFields && typeof character.customFields === "object" && !Array.isArray(character.customFields)) {
    for (const [fieldName, fieldValue] of Object.entries(character.customFields)) {
      const line = formatNamedValueLine({ name: fieldName, value: fieldValue }, CHARACTER_RESERVED_CUSTOM_FIELD_NAMES);
      if (line) details.push(line);
    }
  }
  if (Array.isArray(character.stats) && character.stats.length > 0) {
    const statStr = (character.stats as unknown[]).map(formatStatSummary).filter(isNonEmptyLine).join(", ");
    if (statStr) details.push(`stats: ${statStr}`);
  }

  const label = [trimmedStringOrNull(character.emoji), name].filter(Boolean).join(" ");
  const detailStr = details.length > 0 ? ` (${details.join("; ")})` : "";
  return `- ${label}${detailStr}`;
}

function formatQuestLine(quest: any): string | null {
  const name = trimmedStringOrNull(quest?.name);
  if (!name) return null;
  const objectives = Array.isArray(quest.objectives)
    ? quest.objectives
        .map((objective: any) => {
          const text = trimmedStringOrNull(objective?.text);
          return text ? `  ${objective.completed ? "[x]" : "[ ]"} ${text}` : null;
        })
        .filter(isNonEmptyLine)
        .join("\n")
    : "";
  return `- ${name}${objectives ? "\n" + objectives : ""}`;
}

function formatInventoryTrackerLine(item: any): string | null {
  const name = trimmedStringOrNull(item?.name);
  if (!name) return null;
  const quantity = finiteNumberText(item?.qty);
  const details = [
    formatNamedValueLine({ name: "description", value: item?.description }),
    formatNamedValueLine({ name: "location", value: item?.location }),
  ].filter(isNonEmptyLine);
  return `- ${name}${quantity && Number(quantity) > 1 ? ` x${quantity}` : ""}${details.length ? ` (${details.join("; ")})` : ""}`;
}

/** The `<context>` block before the newest message: the trackers' saved state and the present message range. */
export function buildCommittedTrackerContextBlock(
  args: Parameters<typeof committedTrackerParts>[0] & {
    /** Leave out the Markdown line telling the narrator not to re-describe this state. */
    omitNarratorNote?: boolean;
    /** The sentence naming the messages the prompt sends word for word, when Chat Summary headers are on. */
    presentRange?: string | null;
  },
): string | null {
  const trackerParts = committedTrackerParts(args);
  const parts = args.presentRange ? [args.presentRange, ...trackerParts] : trackerParts;
  if (parts.length === 0) return null;
  const note = !args.omitNarratorNote && trackerParts.length > 0;

  return args.wrapFormat === "none"
    ? `Context:\n${parts.join("\n\n")}`
    : args.wrapFormat === "xml"
      ? `<context>\n${parts.map((part) => "    " + part.replace(/\n/g, "\n    ")).join("\n")}\n</context>`
      : `# Context\n${note ? "*(Established state as of the last message. Do not re-describe — advance from here.)*\n" : ""}${parts.join("\n")}`;
}

function committedTrackerParts(
  args: PersonaStatLineArgs & {
    chatEnableAgents: boolean;
    activeAgentIds: string[];
    latestGameState: GameStateSnapshotLike | null | undefined;
    beholderState?: unknown;
    chatMetadata: Record<string, unknown>;
    wrapFormat: WrapFormat;
    excludeAgentIds?: ReadonlySet<string>;
    /** Character Tracker fields switched off in its settings (#10266): left out of the Present Characters lines. */
    characterFieldsOff?: readonly CharacterTrackerField[];
    personaFieldSettings?: PersonaStatsFieldSettings;
  },
): string[] {
  if (!args.chatEnableAgents || args.activeAgentIds.length === 0) return [];

  const active = new Set(args.activeAgentIds);
  if (!args.activeAgentIds.some((id) => COMMITTED_TRACKER_AGENT_TYPES.has(id))) return [];
  for (const id of args.excludeAgentIds ?? []) active.delete(id);
  const hasWorldState = active.has("world-state");
  const hasCharTracker = active.has("character-tracker");
  const hasPersonaStats = active.has("persona-stats");
  const personaFields = args.personaFieldSettings ?? resolvePersonaStatsFieldSettings(undefined);
  const hasQuest = active.has("quest");
  const hasCustomTracker = active.has("custom-tracker");
  const hasInventoryTracker = active.has("inventory-tracker");
  const hasBeholder = active.has("beholder");

  const snap = args.latestGameState ?? {};

  const trackerParts: string[] = [];

  if (hasWorldState) {
    const wsParts: string[] = [];
    if (snap.date) wsParts.push(`Date: ${snap.date}`);
    if (snap.time) wsParts.push(`Time: ${snap.time}`);
    if (snap.location) wsParts.push(`Location: ${snap.location}`);
    if (snap.weather) wsParts.push(`Weather: ${snap.weather}`);
    if (snap.temperature) wsParts.push(`Temperature: ${snap.temperature}`);
    const worldCustomFields = parseJsonOrNull(snap.worldCustomFields);
    if (Array.isArray(worldCustomFields)) {
      const customLines: string[] = [];
      for (const field of worldCustomFields) {
        const line = formatNamedValueLine(field, WORLD_RESERVED_CUSTOM_FIELD_NAMES);
        if (!line) continue;
        customLines.push(line);
        if (customLines.length >= MAX_WORLD_CUSTOM_FIELDS_IN_COMMITTED_CONTEXT) break;
      }
      wsParts.push(...customLines);
    }
    if (wsParts.length > 0) trackerParts.push(wrapContent(wsParts.join("\n"), "World", args.wrapFormat));
  }

  if (hasCharTracker) {
    const presentChars = parseJsonOrNull(snap.presentCharacters);
    if (Array.isArray(presentChars) && presentChars.length > 0) {
      // Hidden fields keep their stored text, so they are dropped here, by the row's own index.
      const visibleChars = omitCharacterTrackerFields(
        compactPresentCharactersForHiddenFields(presentChars, parseTrackerHiddenFields(snap.hiddenTrackerFields)),
        args.characterFieldsOff ?? [],
      ) as unknown[];
      const charLines = visibleChars.map(formatCharacterLine).filter(isNonEmptyLine);
      if (charLines.length > 0)
        trackerParts.push(wrapContent(charLines.join("\n"), "Present Characters", args.wrapFormat));
    }
  }

  if (hasPersonaStats) {
    const barLines = shownPersonaStatRows(args)
      .map((bar) => formatPersonaStatLine(bar, args))
      .filter(isNonEmptyLine);
    if (barLines.length > 0) trackerParts.push(wrapContent(barLines.join("\n"), "Persona Stats", args.wrapFormat));
  }

  if (hasPersonaStats && personaFields.fieldsOn.includes("pools")) {
    const pools = parseJsonOrNull(snap.personaPools);
    if (Array.isArray(pools)) {
      const lines = pools.map(formatStatLine).filter(isNonEmptyLine);
      if (lines.length) trackerParts.push(wrapContent(lines.join("\n"), "Persona Pools", args.wrapFormat));
    }
  }

  if (snap.playerStats) {
    const stats = parseJsonOrNull(snap.playerStats) as any;
    if (stats) {
      if (hasPersonaStats && personaFields.fieldsOn.includes("status") && stats.status) {
        trackerParts.push(wrapContent(`Status: ${stats.status}`, "Status", args.wrapFormat));
      }

      if (hasPersonaStats && personaFields.fieldsOn.includes("outfit") && trimmedStringOrNull(stats.personaOutfit)) {
        trackerParts.push(
          wrapContent(`Outfit: ${trimmedStringOrNull(stats.personaOutfit)}`, "Persona Outfit", args.wrapFormat),
        );
      }
      if (
        hasPersonaStats &&
        personaFields.fieldsOn.includes("customFields") &&
        Array.isArray(stats.personaCustomFields)
      ) {
        const lines = stats.personaCustomFields
          .map((field: unknown) => formatNamedValueLine(field))
          .filter(isNonEmptyLine);
        if (lines.length) trackerParts.push(wrapContent(lines.join("\n"), "Persona Custom Fields", args.wrapFormat));
      }

      if (hasQuest && Array.isArray(stats.activeQuests) && stats.activeQuests.length > 0) {
        const activeQuestsForContext = compactQuestProgressForContext(stats.activeQuests);
        const questLines = activeQuestsForContext.map(formatQuestLine).filter(isNonEmptyLine);
        if (questLines.length > 0) {
          trackerParts.push(wrapContent(questLines.join("\n"), "Active Quests", args.wrapFormat));
        }
      }

      if (
        hasPersonaStats &&
        personaFields.fieldsOn.includes("stats") &&
        Array.isArray(stats.stats) &&
        stats.stats.length > 0
      ) {
        const statLines = (stats.stats as unknown[]).map(formatStatLine).filter(isNonEmptyLine);
        if (statLines.length > 0) trackerParts.push(wrapContent(statLines.join("\n"), "Stats", args.wrapFormat));
      }

      if (hasCustomTracker && Array.isArray(stats.customTrackerFields) && stats.customTrackerFields.length > 0) {
        const customLines = stats.customTrackerFields.map(formatCustomTrackerFieldForPrompt);
        trackerParts.push(wrapContent(customLines.join("\n"), "Custom Tracker", args.wrapFormat));
      }

      if (hasInventoryTracker) {
        const inventoryGroups = [
          ["Currencies", stats.inventoryTrackerCurrencies],
          ["Equipped", stats.inventoryTrackerEquipped],
          ["Inventory", stats.inventoryTrackerInventory],
        ] as const;
        const groupBlocks = inventoryGroups.flatMap(([label, rows]) => {
          if (!Array.isArray(rows) || rows.length === 0) return [];
          const lines = rows.map(formatInventoryTrackerLine).filter(isNonEmptyLine);
          return lines.length > 0 ? [`${label}:\n${lines.join("\n")}`] : [];
        });
        if (groupBlocks.length > 0) {
          trackerParts.push(wrapContent(groupBlocks.join("\n"), "Inventory Tracker", args.wrapFormat));
        }
      }
    }
  }

  if (hasBeholder) {
    const beholderState = normalizeBeholderState(args.beholderState);
    if (beholderState && beholderState.characters.length > 0) {
      trackerParts.push(wrapContent(formatBeholderStateForPrompt(beholderState), "Physical State", args.wrapFormat));
    }
  }

  const playerNotes =
    typeof args.chatMetadata.gamePlayerNotes === "string" ? args.chatMetadata.gamePlayerNotes.trim() : "";
  if (playerNotes) {
    trackerParts.push(
      wrapContent(
        `The player has written these personal notes. Consider them when narrating — they reflect what the player is tracking, their theories, and plans:\n${playerNotes}`,
        "Player Notes",
        args.wrapFormat,
      ),
    );
  }

  return trackerParts;
}

/**
 * Each active tracker's saved state, by agent type, as its preset Agent Data section shows it.
 * Agents read it without the narrator's Markdown note; preset sections pass `omitNarratorNote: false`.
 */
export function buildCommittedTrackerSections(
  args: PersonaStatLineArgs & {
    chatEnableAgents: boolean;
    activeAgentIds: Iterable<string>;
    latestGameState: GameStateSnapshotLike | null | undefined;
    beholderState?: unknown;
    wrapFormat: WrapFormat;
    omitNarratorNote?: boolean;
    characterFieldsOff?: readonly CharacterTrackerField[];
    personaFieldSettings?: PersonaStatsFieldSettings;
  },
): Record<string, string> {
  const sections: Record<string, string> = {};
  for (const agentType of new Set(args.activeAgentIds)) {
    const content = buildCommittedTrackerContextBlock({
      ...args,
      activeAgentIds: [agentType],
      // Player notes belong to the shared context, never to an individual tracker.
      chatMetadata: {},
      omitNarratorNote: args.omitNarratorNote ?? true,
      // The range belongs to the shared context as well.
      presentRange: null,
    });
    if (content) sections[agentType] = content;
  }
  return sections;
}

export function injectCommittedTrackerContext(
  args: PersonaStatLineArgs & {
    messages: PromptMessage[];
    chatEnableAgents: boolean;
    activeAgentIds: string[];
    latestGameState: GameStateSnapshotLike | null | undefined;
    beholderState?: unknown;
    chatMetadata: Record<string, unknown>;
    wrapFormat: WrapFormat;
    characterFieldsOff?: readonly CharacterTrackerField[];
    personaFieldSettings?: PersonaStatsFieldSettings;
    /** The sentence naming the messages the prompt sends word for word; it goes in even without trackers. */
    presentRange?: string | null;
    /** Return true only when an enabled preset section consumed this saved state. */
    placeSection?(agentType: string, content: string): boolean;
    dedupeLastMessageWrappers(messages: PromptMessage[]): void;
    findTrackerContextInsertIndex(messages: PromptMessage[]): number;
  },
): void {
  const placedAgentIds = new Set<string>();
  if (args.placeSection) {
    const sections = buildCommittedTrackerSections({ ...args, omitNarratorNote: false });
    for (const [agentType, sectionContent] of Object.entries(sections)) {
      if (args.placeSection(agentType, sectionContent)) placedAgentIds.add(agentType);
    }
  }
  const contextBlock = buildCommittedTrackerContextBlock({
    chatEnableAgents: args.chatEnableAgents,
    activeAgentIds: args.activeAgentIds,
    latestGameState: args.latestGameState,
    beholderState: args.beholderState,
    chatMetadata: args.chatMetadata,
    wrapFormat: args.wrapFormat,
    excludeAgentIds: placedAgentIds,
    characterFieldsOff: args.characterFieldsOff,
    personaFieldSettings: args.personaFieldSettings,
    personaStatBars: args.personaStatBars,
    readPersonaStatEffect: args.readPersonaStatEffect,
    presentRange: args.presentRange,
  });

  if (!contextBlock) return;

  args.dedupeLastMessageWrappers(args.messages);
  args.messages.splice(args.findTrackerContextInsertIndex(args.messages), 0, {
    role: "user",
    content: contextBlock,
    contextKind: "injection",
  });
}
