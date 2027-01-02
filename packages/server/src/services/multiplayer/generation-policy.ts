import type { messages, messageSwipes, gameStateSnapshots } from "../../db/schema/index.js";
import type { GameDicePoolRow } from "../storage/game-dice-pools.storage.js";
import type { ChatUserIdentity } from "../chat-user-identity.js";
import { createAsyncContext } from "../../platform/async-context.js";
import { CONVERSATION_COMMAND_KEYS, ROLEPLAY_COMMAND_KEYS, recordOrEmpty } from "@marinara-engine/shared";
import { buildPartyNpcId, isPartyNpcId } from "../generation/game-party-utils.js";

/** Only the host's room coordinator constructs this authority; it is never request JSON. */
export interface GenerationRoomContext {
  roomId: string;
  epoch: string;
  operationId: string;
  signal?: AbortSignal;
}

type Participant = {
  id: string;
  displayName: string;
  persona: { name: string; description: string; concept?: string; classic?: { tree?: string } };
  isHost: boolean;
  /** The game card bound to them, when it goes by another name than their persona. */
  character?: string;
};
export interface RoomGenerationPolicy extends GenerationRoomContext {
  chatId: string;
  characterIds: readonly string[];
  characters: readonly { id: string; name: string; role: "character" | "gm" }[];
  lorebookIds: readonly string[];
  participants: readonly Participant[];
  memories: Record<string, Array<{ from: string; summary: string }>>;
}

const roomGeneration = createAsyncContext<RoomGenerationPolicy | null>();
export const currentRoomGeneration = (): RoomGenerationPolicy | undefined => roomGeneration.getStore() ?? undefined;
export function runWithRoomGeneration<T>(policy: RoomGenerationPolicy | null, operation: () => T): T {
  return roomGeneration.run(policy, operation);
}

export interface RoomMessageRows {
  message: typeof messages.$inferSelect;
  swipe: typeof messageSwipes.$inferSelect;
}

export interface PendingGameReply {
  roomId: string;
  epoch: string;
  messageId: string;
  content: string;
  /** Present on disk only while the chat, reply and game state are being flushed. */
  writing?: RoomMessageRows & {
    state: typeof gameStateSnapshots.$inferSelect | null;
    dice?: GameDicePoolRow;
  };
  players: Array<{ id: string; name: string; isHost: boolean; classic?: unknown }>;
}

// A finish receipt only replays the shard writes. The chat already contains the
// applied turn or ended room, so running the GM commands again would double them.
export interface PendingGameFinish {
  roomId: string;
  epoch: string;
  finishing:
    | { weather: { snapshotId: string; messageId: string; weather?: string; temperature?: string } }
    | { archive: RoomMessageRows[] };
}

export function pendingGameWrite(metadata: Record<string, unknown>) {
  const room = recordOrEmpty(metadata.multiplayer);
  const pending = metadata.multiplayerGamePending as PendingGameReply | PendingGameFinish | undefined;
  if (
    pending &&
    typeof pending === "object" &&
    room.role === "host" &&
    pending.roomId === room.roomId &&
    pending.epoch === room.epoch
  )
    return pending;
}

export function pendingGameReply(metadata: Record<string, unknown>) {
  const pending = pendingGameWrite(metadata);
  if (pending && !("finishing" in pending)) return pending;
}

export function assertRoomGameSettled(metadata: Record<string, unknown>) {
  assertSoloGameSettled(metadata);
  if (pendingGameWrite(metadata))
    throw Object.assign(new Error("Retry or resume the pending multiplayer Game turn before continuing."), {
      statusCode: 409,
    });
}

export function assertRoomRepliesRemovable(metadata: Record<string, unknown>, ids: readonly string[]) {
  const pending = pendingGameWrite(metadata);
  if (!pending) return;
  const blocked =
    "finishing" in pending
      ? "archive" in pending.finishing
        ? pending.finishing.archive.some(({ message }) => ids.includes(message.id))
        : ids.includes(pending.finishing.weather.messageId)
      : ids.includes(pending.messageId);
  if (blocked)
    throw Object.assign(
      new Error(
        "The multiplayer Game turn still needs this reply. Retry or resume the turn before deleting it. If the room ended, restart the Engine with multiplayer enabled for recovery.",
      ),
      { statusCode: 409 },
    );
}

/** Ending a room revokes access immediately. A deferred turn must settle before solo play can change its state. */
export function assertSoloGameSettled(metadata: Record<string, unknown>) {
  if (recordOrEmpty(metadata.multiplayer).status === "ended" && pendingGameWrite(metadata))
    throw Object.assign(
      new Error(
        "The last multiplayer Game turn needs recovery. Restart the Engine with multiplayer enabled before continuing this Game.",
      ),
      { statusCode: 409 },
    );
}

/** A chat that hosts a live room: its replies get no connected-chat context, so previews of them get none either. */
export function hostsLiveRoom(metadata: Record<string, unknown>): boolean {
  const room = recordOrEmpty(metadata.multiplayer);
  return room.role === "host" && room.status !== "ended";
}

export function resolveRoomGenerationPolicy(
  chatId: string,
  metadata: Record<string, unknown>,
  _characterIds: readonly string[],
  authority?: GenerationRoomContext,
): RoomGenerationPolicy | null {
  authority?.signal?.throwIfAborted();
  const room = recordOrEmpty(metadata.multiplayer);
  if (!hostsLiveRoom(metadata)) {
    assertSoloGameSettled(metadata);
    if (authority) throw new Error("The room generation authority is no longer active.");
    return null;
  }
  if (
    room.version !== 1 ||
    room.status !== "active" ||
    !authority ||
    room.roomId !== authority.roomId ||
    room.epoch !== authority.epoch ||
    room.generationOperationId !== authority.operationId ||
    typeof authority.operationId !== "string" ||
    !/^[A-Za-z0-9_-]{8,64}$/u.test(authority.operationId)
  )
    throw new Error("Shared-room generation must be coordinated by the active host room.");
  const participants = Array.isArray(room.participants)
    ? room.participants.filter((value): value is Participant => {
        const participant = recordOrEmpty(value);
        const persona = recordOrEmpty(participant.persona);
        return (
          participant.joinsNextRound !== true &&
          typeof participant.id === "string" &&
          typeof participant.displayName === "string" &&
          typeof persona.name === "string" &&
          typeof persona.description === "string" &&
          typeof participant.isHost === "boolean"
        );
      })
    : [];
  if (!participants.length || participants.filter((participant) => participant.isHost).length !== 1)
    throw new Error("The room's approved roster is invalid.");
  // In a game each player plays the card bound to them, which the Game Master must not voice either
  // (the GM spoke for a guest's "Guest Hero" in the opening).
  const cards = Array.isArray(metadata.gameCharacterCards) ? metadata.gameCharacterCards.map(recordOrEmpty) : [];
  for (const [index, participant] of participants.entries()) {
    const bound = cards.find((card) => card.multiplayerParticipantId === participant.id);
    const name = typeof bound?.name === "string" ? bound.name.trim().slice(0, 80) : "";
    if (name && name !== participant.persona.name) participants[index] = { ...participant, character: name };
  }
  const characters: RoomGenerationPolicy["characters"] = Array.isArray(room.characters)
    ? room.characters.flatMap((value) => {
        const character = recordOrEmpty(value);
        return typeof character.id === "string" &&
          typeof character.name === "string" &&
          (character.role === "character" || character.role === "gm")
          ? [{ id: character.id, name: character.name, role: character.role }]
          : [];
      })
    : [];
  const approvedCharacterIds = characters.map((character) => character.id);
  const memories: RoomGenerationPolicy["memories"] = {};
  for (const [id, values] of Object.entries(recordOrEmpty(metadata.multiplayerCharacterMemories))) {
    if (!approvedCharacterIds.includes(id) || !Array.isArray(values)) continue;
    memories[id] = values
      .flatMap((value) => {
        const memory = recordOrEmpty(value);
        return typeof memory.from === "string" && typeof memory.summary === "string"
          ? [{ from: memory.from, summary: memory.summary }]
          : [];
      })
      .slice(-12);
  }
  const lorebookIds = Array.isArray(metadata.activeLorebookIds)
    ? metadata.activeLorebookIds.filter((id): id is string => typeof id === "string")
    : [];
  return { ...authority, chatId, characterIds: approvedCharacterIds, characters, lorebookIds, participants, memories };
}

const ROOM_TOOLS = new Set([
  "roll_dice",
  "set_expression",
  "update_game_state",
  "trigger_event",
  "search_lorebook",
  "read_chat_summary",
  "append_chat_summary",
  "read_chat_variable",
  "write_chat_variable",
]);
const ROOM_CONVERSATION_COMMANDS = new Set(["schedule_update", "memory", "react"]);
const ROOM_ROLEPLAY_COMMANDS = new Set([
  "notes",
  "dismiss_notes",
  "memory",
  "dismiss_memory",
  "roll",
  "whisper",
  "mask",
]);
const ROOM_AGENT_RESULTS: Record<string, readonly string[]> = {
  "world-state": ["game_state_update"],
  combat: ["game_state_update"],
  "character-tracker": ["character_tracker_update"],
  "persona-stats": ["persona_stats_update"],
  "inventory-tracker": ["inventory_tracker_update"],
  "custom-tracker": ["custom_tracker_update"],
  quest: ["quest_update"],
  expression: ["sprite_change"],
  cyoa: ["cyoa_choices"],
  director: ["director_event", "secret_plot"],
  "prose-guardian": ["text_rewrite"],
  continuity: ["text_rewrite"],
};

export function roomToolAllowed(name: string): boolean {
  const room = currentRoomGeneration();
  return !room || (!room.signal?.aborted && ROOM_TOOLS.has(name));
}

export function roomConversationCommandAllowed(type: string): boolean {
  const room = currentRoomGeneration();
  return !room || (!room.signal?.aborted && ROOM_CONVERSATION_COMMANDS.has(type));
}

export function roomRoleplayCommandAllowed(type: string): boolean {
  const room = currentRoomGeneration();
  return !room || (!room.signal?.aborted && ROOM_ROLEPLAY_COMMANDS.has(type));
}

export function roomAgentAllowed(type: string, settings?: unknown): boolean {
  const room = currentRoomGeneration();
  if (!room) return true;
  if (room.signal?.aborted) return false;
  const results = ROOM_AGENT_RESULTS[type];
  if (!results) return false;
  const resultType = recordOrEmpty(settings).resultType;
  return resultType === undefined || (typeof resultType === "string" && results.includes(resultType));
}

/** Tracked NPC companions are room state; they never authorize a library-card lookup. */
export function filterRoomGamePartyCharacterIds(
  metadata: Record<string, unknown>,
  approvedCharacterIds: readonly string[],
): string[] {
  const trackedNpcIds = new Set(
    (Array.isArray(metadata.gameNpcs) ? metadata.gameNpcs : []).flatMap((value) => {
      const name = recordOrEmpty(value).name;
      return typeof name === "string" && name.trim() ? [buildPartyNpcId(name)] : [];
    }),
  );
  return Array.isArray(metadata.gamePartyCharacterIds)
    ? metadata.gamePartyCharacterIds.filter(
        (id): id is string =>
          typeof id === "string" && (isPartyNpcId(id) ? trackedNpcIds.has(id) : approvedCharacterIds.includes(id)),
      )
    : [];
}

/** Preserve prompts and user text verbatim; restrict executable configuration, not prose. */
export function roomGenerationMetadata(metadata: Record<string, unknown>): Record<string, unknown> {
  const room = currentRoomGeneration();
  if (!room) return metadata;
  return {
    ...metadata,
    crossChatAwareness: false,
    gamePartyCharacterIds: filterRoomGamePartyCharacterIds(metadata, room.characterIds),
    discordWebhookUrl: "",
    conversationCommandToggles: {
      ...recordOrEmpty(metadata.conversationCommandToggles),
      ...Object.fromEntries(
        CONVERSATION_COMMAND_KEYS.filter((key) => !ROOM_CONVERSATION_COMMANDS.has(key)).map((key) => [key, false]),
      ),
    },
    roleplayCommandToggles: {
      ...recordOrEmpty(metadata.roleplayCommandToggles),
      ...Object.fromEntries(
        ROLEPLAY_COMMAND_KEYS.filter((key) => !ROOM_ROLEPLAY_COMMANDS.has(key)).map((key) => [key, false]),
      ),
    },
    activeAgentIds: Array.isArray(metadata.activeAgentIds)
      ? metadata.activeAgentIds.filter((id) => typeof id === "string" && roomAgentAllowed(id))
      : [],
    gameUseMusicDj: false,
    gameUseSpotifyMusic: false,
  };
}

/** `narratedFights`: the game tells its fights in the story, so no `[combat_result]` ever comes. */
export function roomRosterPrompt(narratedFights = false): string | null {
  const room = currentRoomGeneration();
  if (!room) return null;
  return [
    "[Shared room human participants]",
    "Each participant controls only their own persona. Never invent actions or dialogue for any human-controlled persona. AI characters and the GM remain separate from these human players. The existing user macro does not change ownership when another participant speaks. In Game mode, name the acting persona with who= on every skill check or sheet/inventory command; never substitute one participant's stats or possessions for another's.",
    ...room.participants.map(
      (participant) =>
        `${participant.displayName} controls ${participant.persona.name}${
          participant.character ? ` and plays the game character ${participant.character}` : ""
        }${participant.isHost ? " (host)" : ""}:\n${participant.persona.description}${
          participant.persona.concept?.trim()
            ? `\nTheir character concept, from their player to you, to fit them into the story: ${participant.persona.concept.trim()}`
            : ""
        }${participant.persona.classic?.tree ? `\nThe MRPG starting tree they picked: ${participant.persona.classic.tree}` : ""}`,
    ),
    `Played by these people, never by you: ${room.participants
      .flatMap((participant) => [participant.persona.name, ...(participant.character ? [participant.character] : [])])
      .join(
        ", ",
      )}. Never write a line of dialogue labelled with one of these names, nor decide what they do or think: say only what their own player wrote they do, and end there. They stay in the party while their people play: never write a party_change for one of them.${narratedFights ? "" : " After a fight too, where a [combat_result] lists them with the party, tell only how they stand, never a line or a deed of theirs."}`,
    "[End shared room human participants]",
    "[Approved AI roles]",
    "AI characters speak and act as their own characters. An approved GM narrates the shared scene, manages the situation and adjudicates declared actions in this mode, without taking over human personas. Follow the approved role of the current speaker.",
    ...room.characters.map((character) => `${character.name}: ${character.role === "gm" ? "GM" : "AI character"}`),
    "[End approved AI roles]",
  ].join("\n\n");
}

/** Prompt-local identity: a guest message never switches the host's {{user}} binding. */
export function roomHostIdentity(): ChatUserIdentity | null {
  const host = currentRoomGeneration()?.participants.find((participant) => participant.isHost);
  if (!host) return null;
  return {
    source: "persona",
    id: host.id,
    name: host.persona.name,
    description: host.persona.description,
    phoneticName: "",
    personality: "",
    scenario: "",
    backstory: "",
    appearance: "",
    outfit: "",
    currentWardrobe: [],
    wardrobeTriggers: [],
    publicFace: "",
    imageAppearanceOverride: "",
    wardrobeOutfitTags: null,
    wardrobeSpriteLink: null,
    wardrobeReferenceImages: [],
    wardrobeSpriteFolderIds: [],
    wardrobeChoices: null,
    imageNegativeTags: "",
    avatarPath: null,
    avatarCrop: null,
    nameColor: null,
    dialogueColor: null,
    boxColor: null,
    tags: [],
    aboutMe: "",
    convoDisplayName: "",
    characterSheetImageId: null,
    useCharacterSheetAsReference: false,
  };
}
