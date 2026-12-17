import {
  applyGameInventoryOps,
  gameInventoryBagKey,
  gameInventoryBearerStatus,
  type GameInventoryItemRules,
  type GameInventoryOp,
  type GameInventoryStack,
  type MultiplayerAction,
  type MultiplayerStoredRoom,
  type MultiplayerGameState,
  type RulesetItemBook,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { sha256Base64Url } from "../../utils/sha256.js";
import { applyGameInventoryChangeHeld, loadGameInventoryItemBook } from "../game/game-inventory.service.js";
import { roomGameCard } from "./game-sheet.js";
import { MultiplayerError } from "./room-store.js";

export function roomItemBook(db: DB, room: MultiplayerStoredRoom, metadata: Record<string, unknown>) {
  const playerName = room.participants.find((p) => p.isHost)?.persona.name;
  return loadGameInventoryItemBook(db, { metadata, playerName }, "player");
}

/** The version detects a changed stack. It grants no right to the bag that holds it. */
export function roomItemControl(stack: GameInventoryStack, book?: RulesetItemBook, ruleset = false) {
  const { id, name, nickname, quantity, holder, item, equipped, bound, on } = stack;
  // An item can spend a charge, a stored spell or one of its uses without changing its count.
  const version = sha256Base64Url(
    JSON.stringify([
      id,
      name,
      nickname,
      quantity,
      holder,
      item,
      equipped,
      bound,
      on,
      stack.loaded,
      stack.charges,
      stack.usesLeft,
      stack.waits,
      stack.form,
      stack.storedEntries,
      stack.corroded,
      stack.absorbedEver,
      stack.callRoll,
      stack.vanishesIn,
    ]),
  );
  // Only the apparent item tells the player what they can try. A fake stays a secret until used.
  const known = item ? book?.itemOf(item) : undefined;
  const actions: NonNullable<MultiplayerGameState["bag"][number]["control"]>["actions"] = [];
  if (known?.slots) actions.push("wear");
  if (known?.binds) actions.push("bind");
  if (known?.toggle && quantity === 1) actions.push("switch");
  if (known?.entry.item?.use && ruleset) actions.push("use");
  return {
    actions,
    version,
    bound: bound === true,
    on: on === true,
    gear: !!(item || stack.truly),
  };
}

export function roomItemStack(
  stacks: GameInventoryStack[],
  room: MultiplayerStoredRoom,
  metadata: Record<string, unknown>,
  participantId: string,
  version: string,
): GameInventoryStack {
  const owner = roomGameCard(room, metadata, participantId);
  if (!owner) throw new MultiplayerError("stale-action");
  const { participant } = owner;
  const key = gameInventoryBagKey(participant.persona.name);
  const stack = stacks.find(
    (candidate) =>
      (candidate.holder ? gameInventoryBagKey(candidate.holder) === key : participant.isHost) &&
      roomItemControl(candidate).version === version,
  );
  if (!stack) throw new MultiplayerError("stale-action");
  return stack;
}

/** The room holds the metadata queue and transaction through the action receipt. */
export async function applyRoomGameItemHeld(
  db: DB,
  chatId: string,
  room: MultiplayerStoredRoom,
  participantId: string,
  action: Extract<MultiplayerAction, { type: "game-item" }>,
  rules: GameInventoryItemRules | undefined,
): Promise<void> {
  const committed = await applyGameInventoryChangeHeld(db, chatId, (stacks, metadata) => {
    const stack = roomItemStack(stacks, room, metadata, participantId, action.version);
    const { command } = action;
    if (command.op === "use") throw new MultiplayerError("invalid-message");
    // Missing catalogs cannot turn a cursed item into an ordinary one.
    for (const ref of [stack.item, stack.truly]) {
      if (ref && (rules?.actor !== "player" || !rules.itemOf(ref))) throw new MultiplayerError("invalid-message");
    }
    // Binding reveals a fake. Only allow the attempt if the apparent item can bind.
    if (command.op === "bind" && (!stack.item || !rules?.itemOf(stack.item)?.binds))
      throw new MultiplayerError("invalid-message");
    let op: GameInventoryOp;
    if (command.op === "give") {
      // Some ruleset items inflict damage on receipt, even when disguised as something else.
      if (stack.item || stack.truly || command.recipientId === participantId)
        throw new MultiplayerError("invalid-message");
      const recipient = roomGameCard(room, metadata, command.recipientId);
      if (!recipient) throw new MultiplayerError("stale-action");
      const to = recipient.participant.isHost ? undefined : recipient.participant.persona.name;
      op = { op: "give", id: stack.id, to, count: command.count };
    } else {
      op = { ...command, id: stack.id };
    }
    const outcome = applyGameInventoryOps(stacks, [op], undefined, rules);
    if (!outcome.results[0]?.ok || outcome.stacks === stacks) throw new MultiplayerError("invalid-message");
    // Switching off an item that freed a slot cannot claim it back while another item occupies it.
    if (
      command.op === "switch" &&
      !command.on &&
      gameInventoryBearerStatus(outcome.stacks, stack.holder, rules).slots.some(({ used, count }) => used > count)
    )
      throw new MultiplayerError("invalid-message");
    return {
      guestHolder: stack.holder,
      stacks: outcome.stacks,
      journal: outcome.journal,
      value: null,
    };
  });
  if (!committed) throw new MultiplayerError("stale-action");
}
