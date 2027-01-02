import type {
  MultiplayerAction,
  MultiplayerErrorCode,
  MultiplayerPersona,
  MultiplayerStoredParticipant,
  MultiplayerStoredRoom,
  MultiplayerStoredRound,
} from "@marinara-engine/shared";
import {
  gameDmSettingsFromMetadata,
  hasGameDmTag,
  neutralizeGameDmTags,
  normalizeCharacterLookupName,
  normalizeGameInventoryStacks,
} from "@marinara-engine/shared";
import { logger } from "../../lib/logger.js";
import type { DB } from "../../db/connection.js";
import { ItemUseRefused, useGameRulesetItemHeld } from "../game/game-item-use.service.js";
import { loadGameRulesetSheetContext } from "../game/ruleset-sheet-turn.service.js";
import { createChatsStorage, withChatMetadataPatchQueue } from "../storage/chats.storage.js";
import { newId, now } from "../../utils/id-generator.js";
import {
  finishRoomReplyWrite,
  flushRoomGameFinish,
  pendingGameReply,
  pendingGameWrite,
  recoverRoomGameFinish,
  savedGameMessage,
} from "./pending-game-reply.js";
import type { PendingGameFinish } from "./generation-policy.js";
import { record } from "./room-projection.js";
import { roomPlayerCommand } from "./player-commands.js";
import {
  applyRoomGameItemHeld,
  roomItemBook,
  roomItemStack,
  roomItemUseOptions,
  roomGearExchangeHeld,
} from "./game-items.js";
import { editRoomGameSheet, roomGameCard } from "./game-sheet.js";
import { roomBuildRules, roomGameBuild } from "./game-progression.js";
import {
  applyRoomPersonaChanges,
  ensureRoomHumanGameCards,
  validateNewRoomHumanGameName,
  validateRoomPersonaChange,
  RoomPersonaConflictError,
} from "./game-persona.js";

export class MultiplayerError extends Error {
  constructor(readonly code: MultiplayerErrorCode) {
    super(code);
  }
}
type RoomChats = ReturnType<typeof createChatsStorage> & { paidMoves: string[] };

export type RoomClaim = {
  roomId: string;
  epoch: string;
  operationId: string;
  roundId: string | null;
  effectsOnly?: boolean;
};

export function nextRound(room: MultiplayerStoredRoom): MultiplayerStoredRound {
  for (const participant of room.participants) {
    participant.joinsNextRound = false;
    if (participant.pendingPersona) {
      participant.persona = participant.pendingPersona;
      delete participant.pendingPersona;
    }
  }
  return {
    id: newId(),
    number: (room.round?.number ?? 0) + 1,
    phase: "collecting",
    requiredParticipantIds: room.participants.map((p) => p.id),
    submissions: {},
    resolutionId: null,
  };
}

/** Invisible characters (zero-width space, soft hyphen) are dropped, so a name cannot pass for another one. */
export function roomNameKey(name: string) {
  return normalizeCharacterLookupName(name.replace(/\p{Default_Ignorable_Code_Point}/gu, ""));
}

export function assertRoomPersonaName(room: MultiplayerStoredRoom, name: string, participantId?: string) {
  const normalized = roomNameKey(name);
  if (
    !normalized ||
    room.participants.some(
      (p) =>
        p.id !== participantId &&
        [p.persona.name, p.pendingPersona?.name].some((n) => n && roomNameKey(n) === normalized),
    ) ||
    room.characters.some((c) => roomNameKey(c.name) === normalized)
  )
    throw new MultiplayerError("identity-conflict");
}

/** Uses the existing per-chat queue, then the existing transaction: state and attributed messages commit together. */
export function createMultiplayerRoomStore(db: DB, chatId: string, roomId: string, epoch: string) {
  async function advanceRound(room: MultiplayerStoredRoom, transaction: DB) {
    const changes = room.participants
      .filter((p) => p.pendingPersona)
      .map((p) => ({
        participantId: p.id,
        previousName: p.persona.name,
        name: p.pendingPersona!.name,
      }));
    const { rejectedParticipantIds } = await applyRoomPersonaChanges(transaction, chatId, changes);
    for (const participant of room.participants) {
      if (rejectedParticipantIds.includes(participant.id)) {
        delete participant.pendingPersona;
        participant.personaChangeRejected = true;
      }
    }
    room.round = nextRound(room);
    await ensureRoomHumanGameCards(transaction, chatId, room);
  }
  async function change<T>(
    operation: (
      room: MultiplayerStoredRoom,
      chats: RoomChats,
      chat: NonNullable<Awaited<ReturnType<ReturnType<typeof createChatsStorage>["getById"]>>>,
      transaction: DB,
    ) => Promise<T> | T,
    mode?: "stop",
  ): Promise<T> {
    return withChatMetadataPatchQueue(chatId, () =>
      db.transaction(async (tx) => {
        const chats = Object.assign(createChatsStorage(tx), { paidMoves: [] as string[] });
        const chat = await chats.getById(chatId);
        const metadata = record(chat?.metadata);
        const room = record(metadata.multiplayer) as unknown as MultiplayerStoredRoom;
        if (
          !chat ||
          room.version !== 1 ||
          room.role !== "host" ||
          room.roomId !== roomId ||
          room.epoch !== epoch ||
          (room.status === "ended" && (mode !== "stop" || !pendingGameWrite(metadata)))
        )
          throw new MultiplayerError("room-ended");
        const result = await operation(room, chats, chat, tx);
        const round = room.round;
        if (round?.offers)
          round.offers = round.offers.filter(
            (o) =>
              round.phase === "collecting" &&
              [o.sender, o.recipient].every(
                (id) => round.requiredParticipantIds.includes(id) && !round.submissions[id],
              ),
          );
        room.revision++;
        const patch: { multiplayer: MultiplayerStoredRoom; multiplayerGamePending?: PendingGameFinish } = {
          multiplayer: room,
        };
        if (chats.paidMoves.length) {
          const archive = [];
          for (const id of chats.paidMoves) {
            const message = await chats.getMessage(id);
            const swipe = (await chats.getSwipes(id)).find((row) => row.index === message?.activeSwipeIndex);
            if (!message || !swipe) throw new Error("Missing archived Game move.");
            archive.push({ message, swipe });
          }
          patch.multiplayerGamePending = { roomId, epoch, finishing: { archive } };
        }
        await chats.patchMetadata(chatId, patch, { metadataQueueHeld: true });
        if (patch.multiplayerGamePending) await flushRoomGameFinish(tx, chatId);
        return result;
      }),
    );
  }
  async function read() {
    const chats = createChatsStorage(db);
    const chat = await chats.getById(chatId);
    const room = record(record(chat?.metadata).multiplayer) as unknown as MultiplayerStoredRoom;
    if (!chat || room.version !== 1 || room.role !== "host" || room.roomId !== roomId || room.epoch !== epoch)
      throw new MultiplayerError("room-ended");
    return { chat, room, metadata: record(chat.metadata) };
  }
  function claim(room: MultiplayerStoredRoom): RoomClaim | null {
    const effectsOnly = room.round?.effectsPending === true;
    if (
      room.status !== "active" ||
      room.generation === "running" ||
      (!effectsOnly && room.generations >= room.maxGenerations) ||
      (!room.round && !room.characters.length)
    )
      return null;
    const operationId = newId();
    room.generation = "running";
    room.generationOperationId = operationId;
    if (!effectsOnly) room.generations++;
    room.pendingResponse = false;
    if (room.round) {
      room.round.phase = "resolving";
      room.round.resolutionId = operationId;
    }
    return { roomId, epoch, operationId, roundId: room.round?.id ?? null, ...(effectsOnly && { effectsOnly }) };
  }
  async function appendUser(
    chats: ReturnType<typeof createChatsStorage>,
    participant: MultiplayerStoredParticipant,
    text: string,
    operationId: string,
  ) {
    const message = await chats.createMessage({
      chatId,
      role: "user",
      characterId: null,
      content: text,
      extra: {
        personaSnapshot: { personaId: participant.id, source: "persona", name: participant.persona.name },
        multiplayer: { participantId: participant.id, operationId },
      },
    });
    return message!.id;
  }
  async function appendSubmission(
    chats: RoomChats,
    participant: MultiplayerStoredParticipant,
    submission: MultiplayerStoredRound["submissions"][string],
  ) {
    const id = await appendUser(
      chats,
      participant,
      submission.pass
        ? `[Passes this round]`
        : submission.itemResult
          ? `${submission.text}\n\n[item_used]\n${submission.itemResult}\n[/item_used]`
          : submission.text,
      submission.operationId,
    );
    // Every way of retiring a paid draft must survive the chat shard being
    // written before its transcript, including a kick or a session handoff.
    if (submission.itemResult) chats.paidMoves.push(id);
  }
  async function appendEvent(
    chats: ReturnType<typeof createChatsStorage>,
    type: "host-pass" | "kick" | "pause" | "resume",
    targetName?: string,
  ) {
    const content =
      type === "host-pass"
        ? `The host recorded a pass for ${targetName}.`
        : type === "kick"
          ? `The host removed ${targetName} from the session.`
          : type === "pause"
            ? "The host paused the session."
            : "The host resumed the session.";
    await chats.createMessage({
      chatId,
      role: "narrator",
      characterId: null,
      content,
      extra: { multiplayerEvent: { type, ...(targetName ? { targetName } : {}) } },
    });
  }
  async function closeRound(
    room: MultiplayerStoredRoom,
    chats: RoomChats,
    /** A round a fight's result closed: everyone played in the fight, so nobody "passes" in the story. */
    quietPasses = false,
  ): Promise<RoomClaim | null> {
    const round = room.round;
    if (!round || round.phase !== "collecting" || !round.requiredParticipantIds.every((id) => round.submissions[id]))
      return null;
    const claimed = claim(room);
    if (!claimed) return null;
    // The host's move carries the DM's scene and directions in a game a human DM runs: it comes last,
    // after the moves it answers. Only the host's text can hold a DM tag (guests' are made plain words).
    const hostId = room.participants.find((p) => p.isHost)?.id;
    const order =
      hostId && hasGameDmTag(round.submissions[hostId]?.text)
        ? [
            ...round.requiredParticipantIds.filter((id) => id !== hostId),
            ...round.requiredParticipantIds.filter((id) => id === hostId),
          ]
        : round.requiredParticipantIds;
    for (const id of order) {
      const participant = room.participants.find((p) => p.id === id);
      const submission = round.submissions[id]!;
      if (participant && !(quietPasses && submission.pass)) await appendSubmission(chats, participant, submission);
    }
    return claimed;
  }
  return {
    read,
    change,
    /** A concluded session from an older host can still hold moves, including a spent item's result. */
    async archiveSubmissions(room: MultiplayerStoredRoom, chats: RoomChats) {
      if (room.round?.phase !== "collecting") return;
      for (const participant of room.participants) {
        const move = room.round.submissions[participant.id];
        if (move) await appendSubmission(chats, participant, move);
      }
    },
    async admit(participant: MultiplayerStoredParticipant) {
      return change(async (room, _chats, chat, transaction) => {
        assertRoomPersonaName(room, participant.persona.name);
        try {
          await validateNewRoomHumanGameName(transaction, chatId, participant.persona.name);
        } catch (error) {
          if (error instanceof RoomPersonaConflictError) throw new MultiplayerError("identity-conflict");
          throw error;
        }
        participant.joinsNextRound = chat.mode === "game" && (!!room.round || room.generation === "running");
        room.participants.push(participant);
        await ensureRoomHumanGameCards(transaction, chatId, room, true);
      });
    },
    async action(participantId: string, action: MultiplayerAction, signal?: AbortSignal, isActive?: () => boolean) {
      // Read the same catalogs as the solo bag before taking the chat lock. Verify the turn,
      // item and owner again in the transaction that records the operation.
      const source =
        action.type === "game-build" ||
        action.type === "game-item" ||
        action.type === "gear-response" ||
        action.type === "gear-offer"
          ? await read()
          : null;
      const owner =
        action.type === "game-build" && source?.chat.mode === "game"
          ? roomGameCard(source.room, source.metadata, participantId)
          : undefined;
      const buildRules = owner && source ? await roomBuildRules(db, source.metadata, owner.card) : undefined;
      const rules =
        action.type !== "game-build" && source?.chat.mode === "game"
          ? await roomItemBook(db, source.room, source.metadata)
          : undefined;
      const useContext =
        rules && action.type === "game-item" && action.command.op === "use"
          ? await loadGameRulesetSheetContext(db, chatId)
          : null;
      return change(async (room, chats, chat, transaction) => {
        const requireActive = () => {
          if (signal?.aborted || (isActive && !isActive())) throw new MultiplayerError("disconnected");
        };
        requireActive();
        const participant = room.participants.find((p) => p.id === participantId);
        if (!participant) throw new MultiplayerError("revoked");
        const receipt = room.receipts.find(
          (r) => r.operationId === action.operationId && r.participantId === participantId,
        );
        if (receipt) {
          if (receipt.sequence !== action.sequence) throw new MultiplayerError("stale-action");
          return { claim: null, duplicate: true };
        }
        if (action.sequence !== participant.lastSequence + 1) throw new MultiplayerError("stale-action");
        const messageIds: string[] = [];
        let claimed: RoomClaim | null = null;
        if (action.type === "message") {
          if (chat.mode === "game" || room.status !== "active" || room.generation === "running")
            throw new MultiplayerError("busy");
          const command = roomPlayerCommand(action.text);
          if (command.text && !participant.isHost) command.text = neutralizeGameDmTags(command.text);
          if (command.text) messageIds.push(await appendUser(chats, participant, command.text, action.operationId));
          if (command.response === "request" || (room.automaticReplies && command.response === "automatic")) {
            room.pendingResponse = true;
            claimed = claim(room);
            if (!claimed && command.response === "request") throw new MultiplayerError("busy");
          }
        } else if (action.type === "submit-action" || action.type === "pass") {
          const round = room.round;
          if (
            record(chat.metadata).gameSessionStatus === "concluded" ||
            room.status !== "active" ||
            !round ||
            round.phase !== "collecting" ||
            round.id !== action.roundId ||
            !round.requiredParticipantIds.includes(participantId)
          )
            throw new MultiplayerError("stale-action");
          const previous = round.submissions[participantId];
          if (previous?.itemResult || action.submissionRevision !== (previous ? previous.revision + 1 : 0))
            throw new MultiplayerError("stale-action");
          const command = action.type === "submit-action" ? roomPlayerCommand(action.text) : null;
          if (command?.response === "request") throw new MultiplayerError("restricted-command");
          // Only the host is the DM: another player's text can never direct the Game Master.
          if (command?.text && !participant.isHost) command.text = neutralizeGameDmTags(command.text);
          round.submissions[participantId] = {
            operationId: action.operationId,
            revision: action.submissionRevision,
            text: command?.text ?? "",
            pass: action.type === "pass",
          };
          const dm = gameDmSettingsFromMetadata(record(chat.metadata));
          // The Dungeon Master's scene is the turn: whoever has not acted yet passes.
          if (dm.mode === "player" && participant.isHost && action.type === "submit-action")
            for (const id of round.requiredParticipantIds)
              round.submissions[id] ??= { operationId: newId(), revision: 0, text: "", pass: true };
          claimed = await closeRound(room, chats);
        } else if (
          action.type === "gear-response" ||
          action.type === "gear-offer" ||
          action.type === "edit-sheet" ||
          action.type === "game-build" ||
          action.type === "game-item"
        ) {
          const meta = record(chat.metadata);
          const usingItem = action.type === "game-item" && action.command.op === "use";
          if (chat.mode !== "game" || (participant.isHost && action.type !== "gear-response" && !usingItem))
            throw new MultiplayerError("restricted-command");
          if (
            room.status !== "active" ||
            room.generation !== "idle" ||
            meta.gameSessionStatus !== "active" ||
            meta.gameActiveState === "combat" ||
            participant.joinsNextRound ||
            room.round?.phase !== "collecting" ||
            room.round.id !== action.roundId ||
            !room.round.requiredParticipantIds.includes(participantId) ||
            room.round.submissions[participantId]
          )
            throw new MultiplayerError("stale-action");
          if (action.type === "edit-sheet") {
            await editRoomGameSheet(transaction, chatId, participantId, action.version, action.sheet);
          } else {
            if (
              !source ||
              ["gameRuleset", "gameCharacterCards", "gameInventedItems", "gameWorldKit"].some(
                (key) => JSON.stringify(meta[key]) !== JSON.stringify(source.metadata[key]),
              )
            )
              throw new MultiplayerError("stale-action");
            if (action.type === "gear-response" || action.type === "gear-offer") {
              await roomGearExchangeHeld(transaction, chatId, room, meta, participantId, action, rules);
            } else if (action.type === "game-build") {
              const build = roomGameBuild(chatId, room, meta, participantId, buildRules);
              if (!build || build.projection.version !== action.version) throw new MultiplayerError("stale-action");
              const { gameCharacterCards } = build.apply(action.field, action.value);
              await chats.patchMetadata(chatId, { gameCharacterCards }, { metadataQueueHeld: true });
            } else if (action.command.op === "use") {
              if (room.generations >= room.maxGenerations) throw new MultiplayerError("busy");
              const stack = roomItemStack(
                normalizeGameInventoryStacks(meta.gameInventory),
                room,
                meta,
                participantId,
                action.version,
              );
              const { more, lasts } = action.command;
              const option = roomItemUseOptions(stack, rules).find(
                (pick) => pick.more === more && pick.lasts === lasts,
              );
              if (!rules || !useContext || !option || (stack.truly && !rules.itemOf(stack.truly)))
                throw new MultiplayerError("restricted-command");
              try {
                const context = participant.isHost
                  ? { ...useContext, playerName: participant.persona.name }
                  : useContext;
                const used = await useGameRulesetItemHeld(transaction, chatId, stack.id, context, rules, {
                  room: true,
                  guestHolder: participant.isHost ? undefined : participant.persona.name,
                  more: option.more,
                  lasts: option.lasts,
                });
                // The same move as the solo Use button. Once spent, its result belongs to this turn.
                room.round.submissions[participantId] = {
                  operationId: action.operationId,
                  revision: 0,
                  text: `I use my ${stack.nickname || stack.name}${option.label ? `: ${option.label}` : ""}.`,
                  pass: false,
                  itemResult: used.line,
                };
                claimed = await closeRound(room, chats);
              } catch (error) {
                if (error instanceof ItemUseRefused) throw new MultiplayerError("restricted-command");
                throw error;
              }
            } else {
              await applyRoomGameItemHeld(transaction, chatId, room, participantId, action, rules);
            }
          }
        } else if (action.type === "share-scene" || action.type === "scene-access") {
          if (action.type === "scene-access" && !participant.isHost) throw new MultiplayerError("restricted-command");
          if (action.type === "share-scene" && action.media && (room.status !== "active" || participant.joinsNextRound))
            throw new MultiplayerError("busy");
        } else if (action.type === "fight-command") {
          // The fight itself checks the command once its receipt is kept; a room that is not
          // playing a Game has no fight to send it to.
          if (chat.mode !== "game" || room.status !== "active") throw new MultiplayerError("busy");
        } else if (action.type === "request-response") {
          if (chat.mode === "game") throw new MultiplayerError("restricted-command");
          claimed = claim(room);
          if (!claimed) throw new MultiplayerError("busy");
        } else if (action.type === "set-persona") {
          assertRoomPersonaName(room, action.persona.name, participantId);
          try {
            await validateRoomPersonaChange(transaction, chatId, {
              participantId,
              previousName: participant.persona.name,
              name: action.persona.name,
            });
          } catch (error) {
            if (error instanceof RoomPersonaConflictError) throw new MultiplayerError("identity-conflict");
            throw error;
          }
          delete participant.personaChangeRejected;
          if (room.round || (chat.mode === "game" && room.generation === "running"))
            participant.pendingPersona = action.persona;
          else participant.persona = action.persona;
        }
        // Proposals and Leave have in-memory session effects after this durable receipt commits.
        requireActive();
        participant.lastSequence = action.sequence;
        room.receipts.push({ operationId: action.operationId, sequence: action.sequence, participantId, messageIds });
        room.receipts = room.receipts.slice(-128);
        room.lastActivityAt = now();
        return { claim: claimed, duplicate: false };
      });
    },
    async hostPass(participantId: string) {
      return change(async (room, chats, chat) => {
        const round = room.round;
        if (
          record(chat.metadata).gameSessionStatus === "concluded" ||
          room.status !== "active" ||
          !round ||
          round.phase !== "collecting" ||
          !round.requiredParticipantIds.includes(participantId)
        )
          throw new MultiplayerError("stale-action");
        if (round.submissions[participantId]?.pass || round.submissions[participantId]?.itemResult) return null;
        round.submissions[participantId] = {
          operationId: newId(),
          revision: (round.submissions[participantId]?.revision ?? -1) + 1,
          text: "",
          pass: true,
        };
        await appendEvent(chats, "host-pass", room.participants.find((p) => p.id === participantId)!.persona.name);
        return closeRound(room, chats);
      });
    },
    /** The room's fight is over: its result is the host's turn, and the round closes on it,
     *  everybody yet to act passing, so the Game Master tells what came of it at once. */
    async fightResult(text: string | null, origin: { roomId: string; roundId: string; anchor?: string }) {
      return change(async (room, chats, chat) => {
        const round = room.round;
        if (room.roomId !== origin.roomId || round?.id !== origin.roundId) throw new MultiplayerError("stale-action");
        const host = room.participants.find((p) => p.isHost)!;
        const meta = record(chat.metadata);
        if (
          chat.mode !== "game" ||
          room.status !== "active" ||
          meta.gameSessionStatus === "concluded" ||
          !round ||
          round.phase !== "collecting" ||
          room.generations >= room.maxGenerations
        )
          throw new MultiplayerError("busy");
        if (text === null) {
          const anchor = record(meta.gameCombatState).startMessageId ?? record(meta.multiplayerGameTurn).messageId;
          if (!origin.anchor || meta.gameActiveState !== "combat" || anchor !== origin.anchor)
            throw new MultiplayerError("stale-action");
          text =
            "*The party flees from battle!*\n\n[combat_result]\nOUTCOME: FLEE (before combat began)\n[/combat_result]";
        }
        if (meta.gameActiveState === "combat")
          await chats.patchMetadata(
            chatId,
            { gameActiveState: "exploration", gameCombatState: null, gameTacticalCombatSnapshot: null },
            { metadataQueueHeld: true },
          );
        const previous = round.submissions[host.id];
        if (previous?.itemResult) await appendSubmission(chats, host, previous);
        round.submissions[host.id] = {
          operationId: newId(),
          revision: previous ? previous.revision + 1 : 0,
          text,
          pass: false,
        };
        if (!round.requiredParticipantIds.includes(host.id)) round.requiredParticipantIds.push(host.id);
        for (const id of round.requiredParticipantIds)
          round.submissions[id] ??= { operationId: newId(), revision: 0, text: "", pass: true };
        // The guests played their part in the fight itself.
        return closeRound(room, chats, true);
      });
    },
    async kick(participantId: string, fightActive = false) {
      return change(async (room, chats) => {
        const participant = room.participants.find((p) => p.id === participantId);
        if (!participant) return null;
        if (participant.isHost) throw new MultiplayerError("invalid-message");
        room.participants = room.participants.filter((p) => p.id !== participantId);
        // A resolving turn keeps its locked actions; revocation takes effect now and
        // the next collection uses the remaining roster. Never wait on a provider to revoke access.
        if (room.round?.phase === "collecting") {
          // A spent item has already changed the sheet. Keep the move with its
          // original attribution before deleting the seat's draft.
          const move = room.round.submissions[participantId];
          if (move?.itemResult) await appendSubmission(chats, participant, move);
          room.round.requiredParticipantIds = room.round.requiredParticipantIds.filter((id) => id !== participantId);
          delete room.round.submissions[participantId];
        }
        await appendEvent(chats, "kick", participant.persona.name);
        return fightActive ? null : closeRound(room, chats);
      });
    },
    async beginGeneration() {
      return change((room) => {
        if (room.round) return null;
        return claim(room);
      });
    },
    async finishGeneration(completed: RoomClaim, success: boolean, effectsPending = false) {
      return change(async (room, _chats, chat, transaction) => {
        if (room.generationOperationId !== completed.operationId) return null;
        room.generationOperationId = null;
        success = success && room.status === "active";
        room.generation = success ? "idle" : "failed";
        if (success && chat.mode === "game" && !room.round) await advanceRound(room, transaction);
        else if (room.round?.id === completed.roundId) {
          if (success) await advanceRound(room, transaction);
          else {
            if (effectsPending || pendingGameReply(record(chat.metadata))) room.round.effectsPending = true;
            room.round.phase = "interrupted";
            room.status = "paused";
          }
        }
        if (!success) {
          room.pendingResponse = false;
          if (chat.mode === "game") {
            if (room.round) {
              room.round.phase = "interrupted";
              room.status = "paused";
            } else room.status = "lobby"; // Explicit Start may inspect/recover setup; never retry it on a timer.
          }
        }
        // A failure is never automatically retried. The host must inspect the committed state first.
        return success && room.pendingResponse && !room.round ? claim(room) : null;
      });
    },
    async pause() {
      return change(async (room, chats) => {
        if (room.status === "paused") return;
        if (room.status !== "active") throw new MultiplayerError("busy");
        room.status = "paused";
        room.pendingResponse = false;
        if (room.round?.phase === "resolving") room.round.phase = "interrupted";
        await appendEvent(chats, "pause");
      });
    },
    async resume(fightActive = false) {
      return change(async (room, chats, chat, transaction) => {
        if (room.status !== "paused") throw new MultiplayerError("busy");
        if (room.generation === "running") throw new MultiplayerError("busy");
        room.status = "active";
        if (room.round?.effectsPending) {
          const pending = pendingGameReply(record(chat.metadata));
          if (pending && !(await savedGameMessage(chats, chatId, pending))) throw new MultiplayerError("missing-reply");
          const started = claim(room);
          if (started) await appendEvent(chats, "resume");
          return started;
        }
        // Explicit resume acknowledges ambiguous partial effects; move forward without replaying actions.
        if (room.round?.phase === "interrupted") await advanceRound(room, transaction);
        room.generation = "idle";
        await appendEvent(chats, "resume");
        return fightActive ? null : closeRound(room, chats);
      });
    },
    /** The interrupted round again, its actions as they were (a 503 mid-round lost
     *  both players' actions to Resume). Only while the Game Master wrote nothing of it, so nothing it
     *  did is done twice: its actions, or a pause notice after them, are still the newest messages. */
    async retry() {
      return change(async (room, chats, chat) => {
        // At the generation limit claim() cannot start it; refuse before the room is left active with nothing to run.
        if (
          room.status !== "paused" ||
          room.round?.phase !== "interrupted" ||
          room.generation === "running" ||
          (!room.round.effectsPending && room.generations >= room.maxGenerations)
        )
          throw new MultiplayerError("busy");
        if (room.round.effectsPending) {
          const pending = pendingGameReply(record(chat.metadata));
          if (pending && !(await savedGameMessage(chats, chatId, pending))) throw new MultiplayerError("missing-reply");
          room.status = "active";
          return claim(room);
        }
        const newest = (await chats.listMessagesPaginated(chatId, 8))
          .filter((message) => !(message.role === "narrator" && message.content === "The host paused the session."))
          .at(-1);
        if (newest?.role !== "user") throw new MultiplayerError("busy");
        room.status = "active";
        room.generation = "idle";
        return claim(room);
      });
    },
    async stop() {
      let attemptedReply: string | undefined;
      const endRoom = () =>
        change(async (room, chats, chat, tx) => {
          const metadata = record(chat.metadata);
          const pending = pendingGameWrite(metadata);
          if (pending && "finishing" in pending) {
            if (!attemptedReply) {
              attemptedReply = "finish";
              await recoverRoomGameFinish(tx, chatId, pending);
            }
          } else if (pending && attemptedReply !== pending.messageId) {
            attemptedReply = pending.messageId;
            await finishRoomReplyWrite(tx, chatId, pending);
            if (await savedGameMessage(chats, chatId, pending)) {
              const { applyRoomGameTurn } = await import("./game-runtime.js");
              await applyRoomGameTurn(
                tx,
                chatId,
                metadata,
                room.characters.map((one) => one.id),
              );
            } else {
              // Only a missing reply cancels effects. A storage error can be retried.
              await chats.createMessage({
                chatId,
                characterId: null,
                role: "narrator",
                content: "The Game Master reply was missing when the room ended. Its pending effects were cancelled.",
              });
              await chats.patchMetadata(chatId, { multiplayerGamePending: null }, { metadataQueueHeld: true });
            }
          }
          const round = room.round;
          if (round) delete round.effectsPending;
          // A resolving or interrupted round has already written its moves.
          if (round?.phase === "collecting") {
            for (const participant of room.participants) {
              const move = round.submissions[participant.id];
              if (move?.itemResult) await appendSubmission(chats, participant, move);
            }
          }
          room.status = "ended";
          room.pendingResponse = false;
          room.generationOperationId = null;
          if (room.generation === "running") room.generation = "failed";
          if (round) round.phase = "interrupted";
        }, "stop");
      try {
        await endRoom();
      } catch (error) {
        if (!attemptedReply) throw error;
        // The failed transaction rolled back. End access now and keep the exact saved
        // turn for the next startup, without replaying the provider or the party's moves.
        logger.warn({ err: error }, "[multiplayer] Saved turn deferred until the next startup");
        await endRoom();
      }
    },
  };
}

export function createRoomParticipant(
  displayName: string,
  persona: MultiplayerPersona,
  isHost = false,
): MultiplayerStoredParticipant {
  return { id: newId(), displayName, persona, isHost, joinsNextRound: false, lastSequence: -1 };
}
