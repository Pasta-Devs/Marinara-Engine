import {
  setAgentCardContextMode,
  type AgentContext,
  type ChatSummaryContextSources,
  type CustomAgentContextSources,
  type LorebookEntryTimingState,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { buildAgentReferenceSections, buildLoreBlock } from "../agents/agent-executor.js";
import { resolveLorebookScopeExclusions } from "../lorebook/game-lorebook-scope.js";
import { processLorebooks } from "../lorebook/index.js";
import { escapeXmlAttribute } from "../prompt/xml-escaping.js";
import { isRecord } from "../../utils/large-json.js";
import { resolveLorebookTokenBudget } from "./lorebook-generation-runtime.js";
import type { CharacterPromptInfo } from "./character-prompt-context.js";

/** The tracker's scene line at one message of the summarized range. */
export interface SummarySceneChange {
  messageNumber: number;
  date?: string;
  time?: string;
  location?: string;
}

const SCENE_KEYS = ["date", "time", "location"] as const;

function formatSceneChange(change: SummarySceneChange): string {
  return SCENE_KEYS.flatMap((key) => (change[key] ? [`${key} ${change[key]}`] : [])).join("; ");
}

/**
 * The scene line at each message where date, time or location differs from the message before it, so the
 * summary can place events in story time. A list of one says nothing the tracker state doesn't.
 */
export function collectSummarySceneChanges(
  snapshots: ReadonlyArray<{ messageNumber: number; state: Record<string, unknown> | null }>,
): SummarySceneChange[] {
  const changes: SummarySceneChange[] = [];
  let previous = "";
  for (const { messageNumber, state } of snapshots) {
    if (!state) continue;
    const change: SummarySceneChange = { messageNumber };
    for (const key of SCENE_KEYS) {
      const value = typeof state[key] === "string" ? (state[key] as string).trim() : "";
      if (value) change[key] = value;
    }
    const line = formatSceneChange(change);
    if (!line || line === previous) continue;
    previous = line;
    changes.push(change);
  }
  return changes;
}

/** The persona fields a summary request can carry, already macro-resolved. */
export interface SummaryPersonaContext {
  name: string;
  description: string;
  personality?: string;
  backstory?: string;
  appearance?: string;
  scenario?: string;
  publicFace?: string;
}

/**
 * The context block a Roleplay Chat Summary request carries before the previous summaries and the chat log
 * (#10946): every character in the chat by name, then the cards and persona its Context Sources choose, in the
 * agents' own `<lore>` format.
 */
export function buildSummaryContextBlock(args: {
  sources: ChatSummaryContextSources;
  /** Every character in the chat, disabled ones included, in chat order. */
  characters: readonly Pick<CharacterPromptInfo, "id" | "name">[];
  /** Their cards, loaded only when the Characters source is on. */
  characterCards: readonly CharacterPromptInfo[];
  persona: SummaryPersonaContext | null;
  /** The chat's author notes, macro-resolved; null when the source is off or there are none. */
  authorNotes?: string | null;
  /** Lorebook entries a scan of the summarized messages activated. */
  lorebookEntries?: readonly SummaryLorebookEntry[];
  /** `compactGameStateForAgentContext` JSON of the tracker as of the range's last message. */
  trackerStateJson?: string | null;
  /** Date, time and location as they changed inside the range, oldest first. */
  sceneChanges?: readonly SummarySceneChange[];
}): string {
  const blocks: string[] = [];
  const names = args.characters.map((character) => character.name.trim()).filter(Boolean);
  if (names.length > 0) {
    blocks.push(
      [
        "<characters_in_chat>",
        "Every character in this chat, including ones who are not in the current scene:",
        ...names.map((name) => `- ${name}`),
        "</characters_in_chat>",
      ].join("\n"),
    );
  }

  let cardSources = {} as CustomAgentContextSources;
  cardSources = setAgentCardContextMode(cardSources, "characters", args.sources.characters);
  cardSources = setAgentCardContextMode(cardSources, "persona", args.sources.persona);
  const wantsCards = args.sources.characters !== "off" && args.characterCards.length > 0;
  const wantsPersona = args.sources.persona !== "off" && !!args.persona;
  if (wantsCards || wantsPersona) {
    // buildLoreBlock reads only the cards and the persona from the context.
    const context = {
      characters: args.characterCards,
      persona: args.persona,
      gameState: null,
    } as unknown as AgentContext;
    blocks.push(buildLoreBlock(context, cardSources));
  }
  if (args.authorNotes) {
    const context = { authorNotes: args.authorNotes } as unknown as AgentContext;
    blocks.push(buildAgentReferenceSections(context, { authorNotes: true } as CustomAgentContextSources).authorNotes);
  }
  if (args.trackerStateJson) {
    blocks.push(
      [
        "<tracker_state>",
        "The tracker as of the last message being summarized:",
        args.trackerStateJson,
        "</tracker_state>",
      ].join("\n"),
    );
  }
  if (args.sceneChanges && args.sceneChanges.length > 1) {
    blocks.push(
      [
        "<scene_changes>",
        "Date, time and location from the tracker, at each message where they changed:",
        ...args.sceneChanges.map((change) => `- #${change.messageNumber}: ${formatSceneChange(change)}`),
        "</scene_changes>",
      ].join("\n"),
    );
  }
  if (args.lorebookEntries && args.lorebookEntries.length > 0) {
    blocks.push(
      [
        "<lorebook_entries>",
        "Lorebook entries the messages being summarized mention:",
        ...args.lorebookEntries.flatMap((entry) => [
          `<entry id="${escapeXmlAttribute(entry.id)}" name="${escapeXmlAttribute(entry.name ?? "")}">`,
          entry.content,
          "</entry>",
        ]),
        "</lorebook_entries>",
      ].join("\n"),
    );
  }
  return blocks.join("\n\n");
}

export interface SummaryLorebookEntry {
  id: string;
  name?: string;
  content: string;
}

/**
 * Keyword-scan the summarized messages for lorebook entries, as a preview: every message counts whatever the
 * scan depths say, nothing is saved and decision statements read as no. Of the chat's timing only the delay
 * counts: an entry still delayed today was delayed then too, while today's cooldown and sticky turns belong to
 * the present, not to the range (#10946).
 */
export async function scanSummaryLorebookEntries(args: {
  db: DB;
  chat: { id: string; mode?: string | null };
  chatMeta: Record<string, unknown>;
  messages: ReadonlyArray<{ role: string; content: string }>;
  gameState: Record<string, unknown> | null;
  characterIds: string[];
  personaId: string | null;
  resolveContent: (value: string) => string;
}): Promise<SummaryLorebookEntry[]> {
  if (args.messages.length === 0) return [];
  const mode = args.chat.mode ?? "roleplay";
  const exclusions = resolveLorebookScopeExclusions(mode, args.chatMeta, { chatId: args.chat.id });
  // Only the on/off choices: an ephemeral countdown is today's, not the range's.
  const rawOverrides = args.chatMeta.entryStateOverrides ?? args.chatMeta.lorebookEntryStateOverrides;
  const entryStateOverrides: Record<string, { enabled: boolean }> = {};
  if (isRecord(rawOverrides)) {
    for (const [entryId, override] of Object.entries(rawOverrides)) {
      if (isRecord(override) && typeof override.enabled === "boolean") {
        entryStateOverrides[entryId] = { enabled: override.enabled };
      }
    }
  }
  const rawTiming = args.chatMeta.entryTimingStates ?? args.chatMeta.lorebookEntryTimingStates;
  const entryTimingStates: Record<string, LorebookEntryTimingState> = {};
  if (isRecord(rawTiming)) {
    for (const [entryId, state] of Object.entries(rawTiming)) {
      if (!isRecord(state)) continue;
      entryTimingStates[entryId] = {
        lastActivatedAt: null,
        stickyCount: 0,
        cooldownRemaining: 0,
        delayRemaining: typeof state.delayRemaining === "number" ? state.delayRemaining : 0,
      };
    }
  }
  const result = await processLorebooks(
    args.db,
    args.messages.map((message) => ({ role: message.role, content: message.content })),
    args.gameState,
    {
      chatId: args.chat.id,
      characterIds: args.characterIds,
      personaId: args.personaId,
      activeLorebookIds: Array.isArray(args.chatMeta.activeLorebookIds)
        ? (args.chatMeta.activeLorebookIds as unknown[]).filter((id): id is string => typeof id === "string")
        : [],
      excludedLorebookIds: exclusions.excludedLorebookIds,
      excludedSourceAgentIds: exclusions.excludedSourceAgentIds,
      tokenBudget: resolveLorebookTokenBudget(args.chatMeta),
      entryStateOverrides,
      entryTimingStates,
      generationTriggers: Array.from(new Set([mode, "chat"])),
      previewOnly: true,
      scanAllMessages: true,
      resolveContent: args.resolveContent,
    },
  );
  return (
    result.activatedEntries
      // Keyword matches only: always-on (constant) lore is chat-wide, not what these messages mention, and would
      // ride along with every Backfill chunk.
      .filter((entry) => entry.matchType === "keyword" && entry.content.trim())
      .map((entry) => ({ id: entry.id, ...(entry.name ? { name: entry.name } : {}), content: entry.content.trim() }))
  );
}

/** The user message of a summary request: the context block, the previous summaries, then the chat log. */
export function formatRoleplaySummaryRequestContent(args: {
  contextBlock?: string;
  previousSummaryText: string;
  previousSummaryCount: number;
  chatLog: string;
}): string {
  const previousLabel = args.previousSummaryCount === 1 ? "Previous summary" : "Previous summaries";
  return (
    (args.contextBlock ? `${args.contextBlock}\n\n` : "") +
    (args.previousSummaryText ? `${previousLabel}:\n${args.previousSummaryText}\n\n` : "") +
    `Recent conversation:\n${args.chatLog}`
  );
}
