import type {
  AgentContext,
  AgentResult,
  CharacterTrackerField,
  CharacterStat,
  ChatMetadata,
  GameMap,
  GameNpc,
  LorebookEntry,
  SourceMessageRef,
} from "@marinara-engine/shared";
import type { applyTrackerCharacterCardIdentity } from "../../../routes/generate/generate-route-utils.js";
import type { DB } from "../../../db/connection.js";
import type { ResolvedAgent } from "../../agents/agent-pipeline.js";
import type { createChatsStorage } from "../../storage/chats.storage.js";
import type { createLorebooksStorage } from "../../storage/lorebooks.storage.js";
import type { PinnedSceneBackground } from "../location-background-pins.js";
import type { PersonaWardrobeOwner, TrackerWardrobeChangeEvent } from "./tracker-wardrobe.js";

/** `backfill`: a step of a tracker backfill (#11942), whose state is a scratch copy and never the chat's. */
export type AgentResultEffectOrigin = "generate" | "retry" | "backfill";

/** A game-state snapshot row as the tracker effects read it. */
export type TrackerSnapshotRow = {
  id: string;
  playerStats?: unknown;
  personaStats?: unknown;
  personaPools?: unknown;
} & Record<string, unknown>;

/**
 * What the tracker effects need from the route. Finding the snapshot stays with each route, because the two differ on
 * purpose: generate falls back to the generation baseline (with the sibling swipe's locks on a regeneration); retry
 * projects the owner's location and can run without an assistant message.
 */
export interface TrackerEffectTarget {
  db: DB;
  /** Card definitions initialize bars; model output can only change their current totals. */
  personaStats: NonNullable<AgentContext["persona"]>["personaStats"];
  personaPools?: CharacterStat[];
  /** The persona card's tracker custom fields, for a chat that has none yet (#11940). */
  personaCustomFields?: NonNullable<AgentContext["persona"]>["customFields"];
  /** The card the user plays, when Persona Stats may change its outfit or Form (#10465). */
  personaWardrobe?: PersonaWardrobeOwner | null;
  /** The Quest Tracker's updates make a new list instead of changing the stored one; locked quests stay. */
  replaceQuests?: boolean;
  /** The capability gate: built-in agents always pass, a custom agent needs "edit trackers". */
  canEditTrackers: (result: AgentResult) => boolean;
  /** The snapshot for this message and swipe, created from the route's baseline when it doesn't exist yet. */
  loadSnapshot: () => Promise<TrackerSnapshotRow | null>;
  /** Sends a `game_state_patch` event so the HUD updates without a reload. */
  emitGameStatePatch: (patch: Record<string, unknown>) => void;
  characters: CharacterTrackerTarget;
  world: WorldStateTarget;
}

/**
 * What the World State effect needs from the route. The two routes differ on purpose in each of these:
 * - generate: the row before this turn, its spatial transition, a fresh row per swipe, every field to the HUD;
 * - retry: the retried row (or its base), never a spatial transition, a patch, only the agent's fields to the HUD.
 */
export interface WorldStateTarget {
  /** The row the agent's missing fields fall back to and the field locks are read from. */
  loadPrevious: () => Promise<TrackerSnapshotRow | null>;
  /**
   * The location the Game's spatial map owns, or null when the agent's location stands. Generate may move the party
   * on the map from the agent's guidance first; retry never does.
   */
  resolveAuthoritativeLocation: (guidance: string | null) => Promise<string | null>;
  /**
   * `full`: every world field, missing ones from `loadPrevious` (generate's new row and its HUD patch).
   * `sent`: only the fields the agent returned (retry's patch, which the client applies to whatever is loaded).
   */
  patchScope: "full" | "sent";
  /** Writes the locked world fields. Generate creates the row and keeps the rest from `previous`; retry patches it. */
  save: (fields: Record<string, unknown>, context: WorldStateSaveContext) => Promise<unknown>;
  /** The route's own copy of the chat metadata; it reads the moved party marker from it later in the request. */
  chatMeta: Record<string, unknown>;
  /** The Game's spatial map owns the location, so the old game map's party marker is not moved. */
  mapOwnedBySpatial: boolean;
  emitGameMapUpdate: (map: GameMap) => void;
}

export type WorldStateSaveContext = {
  /** The row the fallbacks and locks came from. */
  previous: TrackerSnapshotRow | null;
  /** The agent's `recentEvents`, untouched. Only generate stores them (the update path has no field for them). */
  recentEvents: unknown;
};

/**
 * What the expression sprite effect needs from the route. Validating the entries stays with each route; these only
 * say where the validated expressions go.
 */
export interface SpriteEffectTarget {
  /** The persona's id; its expression is saved on the user message instead of the reply. */
  userIdentityId: string | null;
  /** The chat's character ids. A persona that is also one of them keeps its expression on the reply. */
  characterIds: readonly string[];
  /**
   * The user message the persona's expression goes to. Generate knows this turn's message; retry finds the last one
   * before the reply.
   */
  findPersonaMessageId: () => Promise<string | null>;
  /** This turn's Individual replies by character (#7712). Retry runs for one message, so it has none. */
  individualReplyTargets: ReadonlyMap<string, { messageId: string; swipeIndex: number }>;
}

/**
 * What the Background agent effect needs from the route. Turning the agent's handle into a stored picture stays with
 * each route (it must happen before the result goes out); these say how to show and keep the resolved pick.
 */
export interface BackgroundEffectTarget {
  /** A custom agent needs the "change backgrounds" permission. */
  canChangeBackground: (result: AgentResult) => boolean;
  /**
   * The weather and time of day to show the pick in, empty when that version setting is off: this reply's tracker
   * state, else the Decision model's last pick when its check is on.
   */
  versionState: () => Promise<{ weather: string; time: string }>;
  /** Pinned places apply to this chat (its mode, its pins, its characters' gallery pins). */
  pinsApply: () => Promise<boolean>;
  /** The pinned place this reply is at, or null. */
  pinnedBackground: () => Promise<PinnedSceneBackground | null>;
  /**
   * The picture that showed before the agent's pick went out (the route's own copy). The client may already have saved
   * the pick by the time the effect reads the stored metadata, so a correction back to the picture that stays uses this.
   */
  shownBeforePick: () => string | null;
  /** The chat's stored metadata now (the picture showing, the pin already shown on arrival). */
  readMetadata: () => Promise<Record<string, unknown>>;
  /** Writes the picture and its choice note, and tells the client (a `metadata_patch`). */
  writeMetadata: (patch: Record<string, unknown>) => Promise<unknown>;
  /** Records the picture as shown this turn (generate's Illustrator background tail reads it). */
  markShown: (background: string) => void;
  /** Sends the final picture when a weather or time version replaced the agent's plain pick. */
  emitFinalPick: (result: AgentResult, chosen: string) => void;
}

/**
 * What the lorebook effect needs from the route. Each route finds the result's agent in its own resolved list and
 * anchors the entries to its own turn messages.
 */
export interface LorebookEffectTarget {
  lorebooksStore: ReturnType<typeof createLorebooksStorage>;
  /** The agent config behind a result: a custom agent's permissions, writable books, writer order and naming. */
  findAgent: (result: AgentResult) => ResolvedAgent | null;
  /** The keeper's writable books and target book (memory), and the world name (the first character's). */
  agentContext: Pick<AgentContext, "writableLorebookIds" | "memory" | "characters">;
  chatName: string | null | undefined;
  /** The turn messages the entries came from, so deleting the turn removes them again. */
  sourceMessageRefs: (result: AgentResult) => SourceMessageRef[] | undefined;
  /**
   * Embeds an updated entry again (its old embedding is cleared with its old content), so semantic recall keeps
   * finding it. Absent when the chat has no memory-recall embedding source.
   */
  revectorizeEntry?: (entry: LorebookEntry) => Promise<void>;
  /** Stops the write when the run is cancelled for its reply. Generate passes its agent signal here only. */
  signal?: AbortSignal;
  /** The outcome per agent (retry shows it for the custom lorebook backfill). */
  onStatus?: (agentId: string, status: "applied" | "pending_approval" | "failed") => void;
}

/** What the Character Tracker effect needs on top of the other trackers. */
export interface CharacterTrackerTarget {
  /** The chat's active character cards; a tracked character matching one is a card character, not an NPC. */
  cards: Parameters<typeof applyTrackerCharacterCardIdentity>[1];
  /**
   * The chat's switched-off character cards: someone who walks into the scene while inactive is still that card, not
   * an NPC. Only for matching rows; the tracker agent isn't shown these cards, so it can't change their Wardrobe.
   */
  loadInactiveCards?: () => Promise<Parameters<typeof applyTrackerCharacterCardIdentity>[1]>;
  /** Recent tracked characters from earlier turns, so names and UI fields carry over. */
  history: Array<Record<string, unknown>>;
  /** The chat's stored NPCs (their portraits are reused as avatars). */
  gameNpcs: GameNpc[];
  /**
   * The chat's picked NPC portraits (`trackerNpcPortraits`) when generation read its baseline. A new reply has no row
   * of its own to show a pick made while it was written, so one that changed since then wins. Retry omits this: its
   * reply already has a row, and that row's own picture stays.
   */
  npcPortraitsAtStart?: ChatMetadata["trackerNpcPortraits"];
  /** The Character Tracker agent's settings (auto-generate avatars, image connection, outfit). */
  settings: Record<string, unknown> | null;
  /** Fields disabled when the run started, so mid-run re-enables still preserve omitted values on custom-only runs (#10266). */
  fieldsOffAtStart?: readonly CharacterTrackerField[];
  /**
   * The settings of the agent that returned this result: the built-in tracker or a custom agent with the tracker
   * ability. "Change outfits and forms from the story" is read from here (#10134).
   */
  agentSettings: (result: AgentResult) => Record<string, unknown> | null;
  /** Tells the client which Wardrobe outfits and Forms the tracker changed (a toast, and the chat reloads). */
  emitWardrobeChanged: (changes: TrackerWardrobeChangeEvent[]) => void;
  /** Tells the client the chat's metadata changed (a `metadata_patch`), so an open Journal shows filled-in NPCs. */
  emitMetadataPatch?: (patch: Record<string, unknown>) => void;
  /** The snapshot the new character list merges onto. Reads only; `save` creates the row when needed. */
  loadBaseline: () => Promise<TrackerSnapshotRow | null>;
  /** `movedKeys` only when an NPC row was handed over to its card: the lock and hidden maps under the card id. */
  save: (
    presentCharacters: Array<Record<string, unknown>>,
    movedKeys?: { fieldLocks: Record<string, boolean>; hiddenTrackerFields: Record<string, boolean> },
  ) => Promise<unknown>;
  /** Re-reads this message's row after the portraits are drawn, when the route has already answered. */
  loadForBackgroundSave: () => Promise<TrackerSnapshotRow | null>;
  /** Saves the drawn portraits. Must not depend on the route's abort signal, which may have fired by then. */
  saveInBackground: (presentCharacters: Array<Record<string, unknown>>) => Promise<unknown>;
  drawPortrait: (
    /** `characterId`: a card-backed row's card, whose negative image tags the portrait reads (#10009). */
    character: { name: string; appearance?: unknown; outfit?: unknown; mood?: unknown; characterId?: unknown },
    options: { connectionId: string; includeOutfit: boolean },
  ) => Promise<string>;
}

export interface AgentResultEffectDeps {
  origin: AgentResultEffectOrigin;
  /**
   * A tracker backfill, whose results are applied all or not at all: one that cannot be applied throws, instead of being
   * logged and left out. `afterAll` holds the background work that starts once every result is in.
   */
  strict?: { afterAll: Array<() => void> };
  chatId: string;
  /** The assistant message the agents ran for. */
  messageId: string | null;
  swipeIndex: number;
  chats: Pick<
    ReturnType<typeof createChatsStorage>,
    "updateMessageExtraForSwipe" | "updateMessageExtra" | "patchMetadata" | "getById"
  >;
  trackers: TrackerEffectTarget;
  sprites: SpriteEffectTarget;
  background: BackgroundEffectTarget;
  lorebook: LorebookEffectTarget;
  /** Stops the effect when the run was cancelled (retry passes its abort signal). */
  signal?: AbortSignal;
}

export type AgentResultEffect = (result: AgentResult, deps: AgentResultEffectDeps) => Promise<void>;
