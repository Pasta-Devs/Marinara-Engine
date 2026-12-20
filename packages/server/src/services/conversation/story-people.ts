// What the Roleplay's Character Tracker last saved about the characters texting in one of its DM chats (#11202). It only
// reads what the Roleplay already has: no tracker runs in the Conversation.
import {
  characterCustomFieldTrackerLockKey,
  isTrackerFieldHidden,
  normalizeNameAliases,
  omitCharacterTrackerFields,
  parseTrackerHiddenFields,
  worldTrackerLockKey,
} from "@marinara-engine/shared";

import {
  collectLatestTrackerCharacters,
  resolveActiveCharacterIds,
  trackerCharacterFormerIds,
  type TrackerCharacterCardIdentity,
} from "../../routes/generate/generate-route-utils.js";
import { parseJsonRecord } from "../../utils/large-json.js";
import {
  compactCharacterTrackerHistoryForContext,
  loadCharacterTrackerFieldsOff,
} from "../agents/agent-tracker-context.js";

/** How many saved tracker states are read for someone who is not in the scene now, as the tracker's own history does. */
const RECENT_STATES = 100;
/** Goal has no field of its own: it is a custom field people add, as the tracker's settings suggest. */
const GOAL_FIELD = /^goals?$/iu;

export type StoryPerson = {
  characterId: string;
  /** In the Roleplay's current scene; otherwise the rest is from when the story last showed them. */
  inScene: boolean;
  /** Where they are, or where and when the story last showed them, if its World State tracker said so. */
  seen: string | null;
  mood: string | null;
  outfit: string | null;
  /** For this character's own prompt only, like the goal. */
  thoughts: string | null;
  goal: string | null;
};

type StateRow = Record<string, unknown>;

const text = (value: unknown) => (typeof value === "string" ? value.replace(/\s+/gu, " ").trim() : "") || null;

/** The goal in a row's custom fields, unless it is hidden under any id the person had. */
function readGoal(row: StateRow, hidden: ReturnType<typeof parseTrackerHiddenFields>): string | null {
  const name = typeof row.name === "string" ? row.name : "";
  const ids = [String(row.characterId ?? ""), "", ...trackerCharacterFormerIds(row)];
  for (const [field, value] of Object.entries(parseJsonRecord(row.customFields))) {
    if (!GOAL_FIELD.test(field.trim()) || !text(value)) continue;
    const isHidden = ids.some((characterId) =>
      isTrackerFieldHidden(hidden, characterCustomFieldTrackerLockKey({ characterId, name }, 0, field, "value")),
    );
    if (!isHidden) return text(value);
  }
  return null;
}

/**
 * The Roleplay's latest word on these characters. Fields hidden from the AI or switched off in the Character Tracker's
 * settings stay out, and with that tracker off in the Roleplay there is nobody: what it saved before would read as now.
 */
export async function readStoryPeople(args: {
  roleplay: { id: string; metadata?: unknown };
  /** The Roleplay's characters, switched-off ones too. Only they are read, and they link a tracked NPC to its card. */
  roleplayCharacterIds: string[];
  /** The Conversation's characters. */
  characterIds: string[];
  /** The state the Roleplay shows now. It may not be committed yet, so `getRecent` alone would miss it. */
  currentState: StateRow | null;
  chars: { getById(id: string): Promise<{ data?: unknown } | null> };
  agentsStore: Parameters<typeof loadCharacterTrackerFieldsOff>[0];
  gameStateStore: { getRecent(chatId: string, limit?: number, through?: string | null): Promise<StateRow[]> };
}): Promise<StoryPerson[]> {
  const { roleplay, currentState } = args;
  const meta = parseJsonRecord(roleplay.metadata);
  const activeAgents = Array.isArray(meta.activeAgentIds) ? meta.activeAgentIds : [];
  if (!currentState || meta.enableAgents !== true || !activeAgents.includes("character-tracker")) return [];

  const activeIds = resolveActiveCharacterIds(args.roleplayCharacterIds, meta);
  const cards: TrackerCharacterCardIdentity[] = [];
  for (const id of args.roleplayCharacterIds) {
    const data = parseJsonRecord((await args.chars.getById(id))?.data);
    if (typeof data.name !== "string") continue;
    const nameAliases = normalizeNameAliases(parseJsonRecord(data.extensions).nameAliases);
    cards.push({ id, name: data.name, nameAliases, ...(activeIds.includes(id) ? {} : { inactive: true }) });
  }
  // Active cards first, as the tracker links them.
  cards.sort((a, b) => Number(a.inactive ?? false) - Number(b.inactive ?? false));

  const earlier = await args.gameStateStore.getRecent(roleplay.id, RECENT_STATES, text(currentState.createdAt));
  const states = [currentState, ...earlier.filter((state) => state.id !== currentState.id)];
  const fieldsOff = await loadCharacterTrackerFieldsOff(args.agentsStore);
  const people = new Map(
    collectLatestTrackerCharacters(states, cards).map((person) => [String(person.row.characterId ?? ""), person]),
  );

  return args.characterIds.flatMap((characterId) => {
    const person = args.roleplayCharacterIds.includes(characterId) ? people.get(characterId) : null;
    if (!person) return [];
    const { row, snapshot } = person;
    // Someone who left may no longer be in the current state's list of hidden fields.
    const hidden = {
      ...parseTrackerHiddenFields(snapshot.hiddenTrackerFields),
      ...parseTrackerHiddenFields(currentState.hiddenTrackerFields),
    };
    const [visible] = omitCharacterTrackerFields(
      compactCharacterTrackerHistoryForContext([row], { hiddenTrackerFields: hidden }) as StateRow[],
      fieldsOff,
    );
    const inScene = snapshot === currentState;
    // The time now has its own line; a place alone is enough for someone who is there.
    const seen = (inScene ? (["location"] as const) : (["location", "time", "date"] as const)).map((field) =>
      isTrackerFieldHidden(hidden, worldTrackerLockKey(field)) ? null : text(snapshot[field]),
    );
    return [
      {
        characterId,
        inScene,
        seen: activeAgents.includes("world-state") ? seen.filter((value) => value !== null).join(", ") || null : null,
        mood: text(visible?.mood),
        outfit: text(visible?.outfit),
        thoughts: text(visible?.thoughts),
        goal: readGoal(row, hidden),
      },
    ];
  });
}

/**
 * What everyone in the Conversation may read: whether they are in the scene, where, their mood and what they wear. With
 * `withThoughts`, for a prompt that writes everyone's reply at once, their thoughts and goal too.
 */
export function storyPersonLine(person: StoryPerson, name: string, options: { withThoughts?: boolean } = {}): string {
  const then = person.inScene ? "" : " then";
  const details = [
    person.inScene ? "in the scene now" : "not in the scene now",
    person.seen ? `${person.inScene ? "location" : "last seen"}: ${person.seen}` : null,
    person.mood ? `mood${then}: ${person.mood}` : null,
    person.outfit ? `outfit${then}: ${person.outfit}` : null,
    options.withThoughts && person.thoughts ? `thoughts${then}: ${person.thoughts}` : null,
    options.withThoughts && person.goal ? `goal${then}: ${person.goal}` : null,
  ].filter(Boolean);
  return `- ${name} (${details.join("; ")})`;
}

/** Their own thoughts and goal, for a prompt only they get. Out of character, they are those of the character they play. */
export function storyPersonPrivateLines(person: StoryPerson, options: { outOfCharacter?: boolean } = {}): string[] {
  const whose = options.outOfCharacter ? "Your character's" : "Your";
  const when = person.inScene
    ? "in the roleplay right now"
    : `when the roleplay last showed ${options.outOfCharacter ? "them" : "you"}`;
  const lines = [
    person.thoughts ? `${whose} thoughts ${when}: ${person.thoughts}` : null,
    person.goal ? `${whose} goal ${when}: ${person.goal}` : null,
  ].filter((line) => line !== null);
  return lines.length > 0
    ? [
        ...lines,
        options.outOfCharacter
          ? "That is the story, not you in this chat. Nobody else here knows it unless you tell them."
          : "Nobody else in this chat knows this. Let it shape what you write; don't recite it.",
      ]
    : [];
}
