import { stripAdventureFields } from "./legacy-snapshot.js";
import { gameNarrationForParticipant } from "./game-projection.js";
import {
  getRoleplayWhispers,
  isNarratorMessage,
  messageSpeakerOverride,
  MULTIPLAYER_LIMITS,
  multiplayerSnapshotSchema,
  multiplayerMessageSchema,
  NARRATOR_SPEAKER_NAME,
  stripGmTagsKeepReadables,
  type MultiplayerMessage,
  type MultiplayerSnapshot,
  type MultiplayerStoredRoom,
  utf8ByteLength,
  gameDmPublicText,
} from "@marinara-engine/shared";
import { RoleplayCommandStreamFilter } from "../generation/roleplay-commands.js";

export function record(value: unknown): Record<string, unknown> {
  if (typeof value === "string") {
    try {
      return record(JSON.parse(value));
    } catch {
      return {};
    }
  }
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

/** Model prose can contain private Game dialogue even when its renderer is inert. */
export function roomVisibleText(
  content: string,
  mode: string,
  room: MultiplayerStoredRoom,
  selfId: string,
  audienceSnapshot?: unknown,
): string {
  let text = content.slice(0, 64_000);
  // Provider reasoning delimiters never become shared narration, including truncated blocks.
  text = text.replace(/<(think|thinking|analysis|reasoning)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/giu, "");
  if (mode === "game") {
    text = gameNarrationForParticipant(text, room, selfId, audienceSnapshot);
    text = stripGmTagsKeepReadables(text);
    // The ordinary presentation keeps malformed tags visible for debugging; peers do not receive them.
    text = text.replace(/\[\w+:[^\]]*$/u, "");
  }
  const commands = new RoleplayCommandStreamFilter();
  return (commands.push(text) + commands.flush()).trim().slice(0, MULTIPLAYER_LIMITS.text);
}

type MessageRow = {
  id: string;
  role: string;
  characterId: string | null;
  content: string;
  extra: unknown;
  createdAt: string;
};

export class MultiplayerSnapshotTooLargeError extends Error {
  constructor() {
    super("The room update exceeds the safe transfer size.");
  }
}

/** A player's message as the room shows it: a fight's result keeps its words to the story and drops
 *  the recap written for the Game Master, rewards instruction and board counts included. */
export function roomUserText(content: string): string {
  // Engine results end the move. A player or item name can contain a closing tag, so
  // removing just the first matched pair could reveal the private stats after that name.
  // The DM's scene and directions are the host's secret: the room sees the Game Master's staged scene instead.
  return gameDmPublicText(content)
    .replace(/\[(?:combat_result|item_used)\][\s\S]*$/iu, "")
    .replace(/\n{3,}/gu, "\n\n")
    .trim();
}

/** The only shared transcript projection. No metadata, debug fields, assets or provider events cross this boundary. */
export function projectRoomSnapshot(input: {
  room: MultiplayerStoredRoom;
  chat: { name: string; mode: string };
  selfId: string;
  connected: ReadonlySet<string>;
  messages: readonly MessageRow[];
  game?: import("@marinara-engine/shared").MultiplayerGameState | null;
  /** The room's fight as this player sees it. */
  fight?: import("@marinara-engine/shared").MultiplayerFight | null;
  /** Trusted local management must remain available to reduce an oversized shared update. */
  forLocalHost?: boolean;
  legacy?: boolean;
  /** Whether this peer reads turn notices (`brokenTurn`, the `wordless-turn` event); a guest that doesn't gets none,
   *  so they never take room from its history or other fields. Defaults to true. */
  turnNotices?: boolean;
  scene?: MultiplayerSnapshot["scene"];
}): MultiplayerSnapshot {
  const { room, chat, selfId, connected } = input;
  const self = room.participants.find((p) => p.id === selfId);
  if (!self) throw new Error("Participant is not admitted");
  const messages: MultiplayerMessage[] = [];
  let suggestions: string[] = [];
  const notices = chat.mode === "game" && input.turnNotices !== false;
  const hidden = (row: MessageRow, extra = record(row.extra)) =>
    row.role === "system" || extra.hiddenFromUser === true || extra.commandOnly === true;
  const notice = (row: MessageRow, extra = record(row.extra)) =>
    notices && row.role !== "user" && extra.gameBrokenTurn === "wordless";
  // The window counts what this peer is shown: a hidden turn's notice only for a peer that reads notices, so for any
  // other peer it never pushes a message out.
  let windowStart = input.messages.length;
  for (let shown = 0; windowStart > 0 && shown < MULTIPLAYER_LIMITS.messages;) {
    const row = input.messages[--windowStart]!;
    const extra = record(row.extra);
    if (!hidden(row, extra) || notice(row, extra)) shown++;
  }
  for (const row of input.messages.slice(windowStart)) {
    const extra = record(row.extra);
    if (hidden(row, extra)) {
      // A Game turn that stopped while thinking left only its state changes: tell the room it told nothing.
      if (notice(row, extra))
        messages.push({
          id: row.id,
          actorId: null,
          actorName: "GM",
          kind: "event",
          text: "",
          createdAt: row.createdAt,
          event: { type: "wordless-turn" },
        });
      continue;
    }
    const attribution = record(extra.multiplayer);
    const rawEvent = record(extra.multiplayerEvent);
    const event = multiplayerMessageSchema.shape.event.safeParse(rawEvent);
    const brokenTurn = multiplayerMessageSchema.shape.brokenTurn.unwrap().safeParse(extra.gameBrokenTurn);
    const persona = record(extra.personaSnapshot);
    const narrated = chat.mode !== "game" && isNarratorMessage(row);
    const character = narrated ? undefined : room.characters.find((c) => c.id === row.characterId);
    const storedActor = record(extra.multiplayerActor);
    const actor =
      !narrated &&
      messageSpeakerOverride(extra) === null &&
      (storedActor.id === null ||
        (typeof storedActor.id === "string" && /^[A-Za-z0-9_-]{8,64}$/u.test(storedActor.id))) &&
      typeof storedActor.name === "string" &&
      storedActor.name.trim() &&
      storedActor.name.length <= 80 &&
      (storedActor.role === "character" || storedActor.role === "gm")
        ? (storedActor as { id: string | null; name: string; role: "character" | "gm" })
        : character;
    const actorId =
      row.role === "user"
        ? typeof attribution.participantId === "string"
          ? attribution.participantId
          : null
        : (actor?.id ?? null);
    // Reject unattributed user messages: ordinary/private history is never made public by a room flag.
    if (row.role === "user" && !actorId) continue;
    const name =
      row.role === "user" && typeof persona.name === "string"
        ? persona.name
        : (actor?.name ?? (narrated ? NARRATOR_SPEAKER_NAME : "GM"));
    let text =
      row.role === "user"
        ? roomUserText(row.content).slice(0, MULTIPLAYER_LIMITS.text)
        : roomVisibleText(row.content, chat.mode, room, selfId, extra.multiplayerGameAudience);
    if (row.role !== "user") {
      const whispers = getRoleplayWhispers(extra).filter(
        ({ recipient }) => recipient.kind === "persona" && recipient.id === selfId,
      );
      for (const { command } of whispers) text += `\n\n${command.text}`;
    }
    if (!text.trim()) continue;
    if (chat.mode !== "game" && !event.success) {
      suggestions =
        row.role === "assistant" && Array.isArray(extra.cyoaChoices)
          ? extra.cyoaChoices
              .slice(0, 8)
              .map((value) => record(value).text)
              .filter(
                (text): text is string =>
                  typeof text === "string" && !!text.trim() && !text.trimStart().startsWith("/") && text.length <= 300,
              )
          : [];
    }
    const reactions = (Array.isArray(extra.reactions) ? extra.reactions : []).slice(0, 12).flatMap((value) => {
      const reaction = record(value);
      if (typeof reaction.emoji !== "string" || !reaction.emoji || reaction.emoji.length > 64) return [];
      const by = Array.isArray(reaction.by)
        ? [...new Set(reaction.by)].flatMap((id) => {
            const actor = room.characters.find((character) => character.id === id);
            return actor ? [actor.name] : [];
          })
        : [];
      return by.length ? [{ emoji: reaction.emoji, by }] : [];
    });
    messages.push({
      id: row.id,
      actorId,
      actorName: name.slice(0, 80) || "GM",
      kind: event.success
        ? "event"
        : row.role === "user"
          ? "user"
          : narrated || row.role === "narrator" || actor?.role === "gm"
            ? "narrator"
            : "assistant",
      text: text.slice(0, MULTIPLAYER_LIMITS.text),
      createdAt: row.createdAt,
      ...(event.success ? { event: event.data } : {}),
      ...(reactions.length ? { reactions } : {}),
      ...(notices && row.role !== "user" && brokenTurn.success ? { brokenTurn: brokenTurn.data } : {}),
    });
  }
  const round = room.round;
  const offer = round?.offers?.find((o) => o.sender === selfId || o.recipient === selfId);
  const snapshot = multiplayerSnapshotSchema.parse({
    version: 1,
    roomId: room.roomId,
    revision: room.revision,
    name: chat.name.slice(0, 80) || "Room",
    mode: chat.mode,
    selfId,
    nextSequence: self.lastSequence + 1,
    status: room.status,
    generation: room.generation,
    scene: input.scene,
    usage: {
      generations: room.generations,
      maxGenerations: room.maxGenerations,
      automaticReplies: room.automaticReplies,
    },
    players: room.participants.map((p) => ({
      id: p.id,
      displayName: p.displayName,
      personaName: p.persona.name,
      isHost: p.isHost,
      connected: connected.has(p.id),
      ready: !!round?.submissions[p.id],
      joinsNextRound: p.joinsNextRound,
      ...(p.personaChangeRejected ? { personaChangeRejected: true } : {}),
    })),
    characters: room.characters,
    messages,
    game: input.game ?? null,
    ...(suggestions.length ? { suggestions } : {}),
    ...(input.fight ? { fight: input.fight } : {}),
    round: round
      ? {
          id: round.id,
          number: round.number,
          phase: round.phase,
          requiredParticipantIds: round.requiredParticipantIds,
          submittedParticipantIds: Object.keys(round.submissions),
          ...(offer && {
            offer: {
              id: offer.id,
              sender: offer.sender,
              recipient: offer.recipient,
              item: offer.item,
              count: offer.count,
            },
          }),
          ownSubmission: round.submissions[selfId]
            ? {
                revision: round.submissions[selfId]!.revision,
                text: round.submissions[selfId]!.text,
                pass: round.submissions[selfId]!.pass,
                ...(round.submissions[selfId]!.itemResult && { itemUsed: true }),
              }
            : null,
        }
      : null,
  });
  // Budget only the fields this peer receives, before trimming any of its history.
  if (input.legacy) stripAdventureFields(snapshot);
  // Keep the latest complete move ahead of optional previews and large item pickers.
  // Count each message once. A full roster must still fail closed if it cannot fit.
  const limit = MULTIPLAYER_LIMITS.snapshotBytes - 512;
  const bytes = (value: unknown) => utf8ByteLength(JSON.stringify(value));
  // The latest move is the newest real message: a turn notice after it is not one.
  const isNotice = (message: MultiplayerMessage) => message.event?.type === "wordless-turn";
  const latestMove = () => {
    let at = snapshot.messages.length - 1;
    while (at > 0 && isNotice(snapshot.messages[at]!)) at--;
    return at;
  };
  let required = bytes({ ...snapshot, messages: snapshot.messages.slice(Math.max(0, latestMove())) });
  if (required > limit && snapshot.scene?.current) {
    required -= bytes(snapshot.scene.current) - 4;
    snapshot.scene.current = null;
  }
  if (required > limit && snapshot.game) {
    for (const { control } of [...snapshot.game.bag].reverse()) {
      if (!control?.useOptions) continue;
      const before = bytes(control);
      delete control.useOptions;
      control.actions = control.actions.filter((action) => action !== "use");
      required -= before - bytes(control);
      if (required <= limit) break;
    }
  }
  let total = bytes(snapshot);
  while (total > limit && snapshot.messages.length) {
    // Oldest first, but a notice after the latest move goes before the move itself.
    const at =
      snapshot.messages.length > 1 && latestMove() === 0 && !isNotice(snapshot.messages[0]!)
        ? snapshot.messages.length - 1
        : 0;
    const [removed] = snapshot.messages.splice(at, 1) as [MultiplayerMessage];
    total -= bytes(removed) + (snapshot.messages.length ? 1 : 0);
  }
  if (!input.forLocalHost && total > limit) throw new MultiplayerSnapshotTooLargeError();
  return snapshot;
}
