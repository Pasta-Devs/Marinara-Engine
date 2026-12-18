import {
  applyGameInventoryOps,
  gameInventoryBagKey,
  normalizeGameInventoryStacks,
  gameInventoryBearerStatus,
  marinaraGameItemPlace,
  marinaraOwnedGear,
  readMarinaraCardProgression,
  rulesetMoreUsesOf,
  rulesetOwnUsesMax,
  rulesetStackCharges,
  type GameInventoryItemRules,
  type GameInventoryOp,
  type GameInventoryStack,
  type MultiplayerAction,
  type MultiplayerStoredRoom,
  type MultiplayerGameState,
  type RulesetItemBook,
  type RulesetItemUse,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { newId } from "../../utils/id-generator.js";
import { sha256Base64Url } from "../../utils/sha256.js";
import { applyGameInventoryChangeHeld, loadGameInventoryItemBook } from "../game/game-inventory.service.js";
import { roomGameCard } from "./game-sheet.js";
import { MultiplayerError } from "./room-store.js";

export function roomItemBook(db: DB, room: MultiplayerStoredRoom, metadata: Record<string, unknown>) {
  const playerName = room.participants.find((p) => p.isHost)?.persona.name;
  return loadGameInventoryItemBook(db, { metadata, playerName }, "player");
}

type ItemControl = NonNullable<MultiplayerGameState["bag"][number]["control"]>;

/** Match the solo bag's apparent uses, including rolled availability and duration picks.
 * Recompute under the room lock before spending. A client cannot supply an item or effect. */
export function roomItemUseOptions(stack: GameInventoryStack, book?: RulesetItemBook) {
  const options: NonNullable<ItemControl["useOptions"]> = [];
  const item = stack.item ? book?.itemOf(stack.item)?.entry.item : undefined;
  if (!item?.use && !item?.moreUsesRolled) return options;
  const charges = rulesetStackCharges(item, stack);
  function add(label: string, use: RulesetItemUse | undefined, more?: number) {
    if (!use || (use.charges !== undefined && charges < use.charges)) return;
    const lasts = use.makesItems?.lasts;
    if (!lasts || lasts.length < 2) options.push({ label, more });
    else
      lasts.forEach((pick, index) =>
        options.push({
          label: [label, pick.label ?? String(index + 1)].filter(Boolean).join(" · ").slice(0, 160),
          more,
          lasts: index + 1,
        }),
      );
  }
  add("", item.use);
  item.moreUses?.forEach((more, n) => {
    const at = more.usesOf ? rulesetMoreUsesOf(item, more) : n;
    if (at < 0) return;
    const counted = item.moreUses?.[at]?.uses;
    if (counted) {
      const max = rulesetOwnUsesMax(counted, stack.id, at + 1, item.moreUsesRolled);
      if (Math.min(max, stack.usesLeft?.[String(at + 1)] ?? max) < 1) return;
    }
    add(more.label, more.use ?? item.use, n + 1);
  });
  return options;
}

/** The version detects a changed stack. It grants no right to the bag that holds it. */
export function roomItemControl(
  stack: GameInventoryStack,
  book?: RulesetItemBook,
  ruleset = false,
  inspect = false,
): ItemControl {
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
  const options = ruleset ? roomItemUseOptions(stack, book) : [];
  if (options.length) actions.push("use");
  return {
    actions,
    ...(options.length && (options.length > 1 || options[0]?.more) ? { useOptions: options } : {}),
    ...(inspect && item ? { inspect: true as const } : {}),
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

/** One offer per person. Only its recipient can accept it, before either person acts.
 * The sender keeps the stack until the acceptance and both bags commit together. */
export async function roomGearExchangeHeld(
  db: DB,
  chatId: string,
  room: MultiplayerStoredRoom,
  metadata: Record<string, unknown>,
  participantId: string,
  action: Extract<MultiplayerAction, { type: "gear-offer" | "gear-response" }>,
  rules: GameInventoryItemRules | undefined,
) {
  const round = room.round;
  if (!round || round.id !== action.roundId || round.phase !== "collecting") throw new MultiplayerError("stale-action");
  const offers = (round.offers ??= []);
  // The host can replace an item with a disguised copy while an offer is open.
  // Keep the real identity private even when a player knows the visible stack ID.
  const identity = (stack: GameInventoryStack) =>
    sha256Base64Url(
      JSON.stringify([stack.truly, metadata.gameRuleset, metadata.gameInventedItems, metadata.gameWorldKit]),
    );
  if (action.type === "gear-offer") {
    const recipient = action.recipientId;
    if (
      recipient === participantId ||
      !roomGameCard(room, metadata, recipient) ||
      !round.requiredParticipantIds.includes(recipient) ||
      round.submissions[recipient]
    )
      throw new MultiplayerError("stale-action");
    if (offers.some((o) => [participantId, recipient].some((id) => id === o.sender || id === o.recipient)))
      throw new MultiplayerError("busy");
    const stack = roomItemStack(
      normalizeGameInventoryStacks(metadata.gameInventory),
      room,
      metadata,
      participantId,
      action.version,
    );
    if (!stack.item || stack.bound || stack.equipped || stack.quantity < action.count || !rules?.itemOf(stack.item))
      throw new MultiplayerError("restricted-command");
    offers.push({
      id: newId(),
      identity: identity(stack),
      sender: participantId,
      recipient,
      item: (stack.nickname || stack.name).slice(0, 120),
      count: action.count,
      version: action.version,
    });
    return;
  }
  const offer = offers.find(
    (o) => o.id === action.offerId && (o.recipient === participantId || (!action.accept && o.sender === participantId)),
  );
  if (!offer || round.submissions[offer.sender] || round.submissions[offer.recipient])
    throw new MultiplayerError("stale-action");
  if (action.accept) {
    const stack = roomItemStack(
      normalizeGameInventoryStacks(metadata.gameInventory),
      room,
      metadata,
      offer.sender,
      offer.version,
    );
    if (identity(stack) !== offer.identity) throw new MultiplayerError("stale-action");
    await applyRoomGameItemHeld(
      db,
      chatId,
      room,
      offer.sender,
      {
        type: "game-item",
        roundId: round.id,
        version: offer.version,
        sequence: action.sequence,
        operationId: action.operationId,
        command: { op: "give", recipientId: offer.recipient, count: offer.count },
      },
      rules,
      true,
    );
  }
  round.offers = offers.filter((o) => o !== offer);
}

/** The room holds the metadata queue and transaction through the action receipt. */
export async function applyRoomGameItemHeld(
  db: DB,
  chatId: string,
  room: MultiplayerStoredRoom,
  participantId: string,
  action: Extract<MultiplayerAction, { type: "game-item" }>,
  rules: GameInventoryItemRules | undefined,
  acceptedGear = false,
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
    let gift: { holder: string; recipient: string; sender: string } | undefined;
    if (command.op === "give") {
      // Some ruleset items inflict damage on receipt, even when disguised as something else.
      if (
        !!(stack.item || stack.truly) !== acceptedGear ||
        stack.bound ||
        stack.equipped ||
        command.recipientId === participantId
      )
        throw new MultiplayerError("invalid-message");
      // MRPG wears copies by name on the card, independently of the bag stack's equipped flag.
      const owner = roomGameCard(room, metadata, participantId);
      const worn = readMarinaraCardProgression(owner?.card.marinara)?.equipment;
      if (worn) {
        const bag = gameInventoryBagKey(stack.holder);
        const own = stacks.filter((one) => gameInventoryBagKey(one.holder) === bag);
        const gear = marinaraOwnedGear(own, marinaraGameItemPlace(metadata)).find(
          (one) => one.name.trim().toLowerCase() === stack.name.trim().toLowerCase(),
        );
        const equipped = [worn.weapon, worn.armor, ...(worn.accessories ?? [])];
        if (gear && equipped.filter((id) => id === gear.id).length > gear.count - command.count)
          throw new MultiplayerError("invalid-message");
      }
      const recipient = roomGameCard(room, metadata, command.recipientId);
      if (!recipient) throw new MultiplayerError("stale-action");
      const to = recipient.participant.isHost ? undefined : recipient.participant.persona.name;
      if (acceptedGear) {
        if (!owner) throw new MultiplayerError("stale-action");
        gift = {
          holder: to ?? "",
          recipient: recipient.participant.persona.name,
          sender: owner.participant.persona.name,
        };
      }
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
      gift,
      stacks: outcome.stacks,
      journal: outcome.journal,
      value: null,
    };
  });
  if (!committed) throw new MultiplayerError("stale-action");
}
