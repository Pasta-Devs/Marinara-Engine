import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  characterStatTrackerLockKey,
  multiplayerActionSchema,
  characterTrackerLockPrefix,
  parseRulesetDefinition,
  defaultRulesetSheetBuild,
  resolveGameInventoryHolder,
  type MultiplayerStoredRoom,
} from "../../../packages/shared/src/index.js";

const dir = mkdtempSync(join(tmpdir(), "marinara-room-persona-"));
process.env.DATA_DIR = dir;
process.env.FILE_STORAGE_DIR = join(dir, "storage");
process.env.LOG_LEVEL = "silent";
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { createChatsStorage, withChatMetadataPatchQueue } =
  await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createGameStateStorage } = await import("../../../packages/server/src/services/storage/game-state.storage.js");
const {
  applyRoomPersonaChanges,
  validateRoomPersonaChange,
  validateNewRoomHumanGameName,
  ensureRoomHumanGameCards,
  RoomPersonaConflictError,
} = await import("../../../packages/server/src/services/multiplayer/game-persona.js");
const { parseGameStateRow } = await import("../../../packages/server/src/routes/generate/generate-route-utils.js");
const db = await getDB();
try {
  const chats = createChatsStorage(db);
  const chat = await chats.create({ name: "Persona boundary", mode: "game", characterIds: [] });
  assert.ok(chat);
  const participant = {
    id: "guest_fixture",
    persona: { name: "Rowan", description: "A traveller." },
    pendingPersona: { name: "Ash", description: "The same player's new persona." },
  };
  const room = { version: 1, role: "host", status: "active", participants: [participant] };
  const stacks = [
    { id: "host_potion", name: "Potion", quantity: 1 },
    { id: "guest_sword", name: "Sword", quantity: 1, holder: "Rowan", equipped: true },
    { id: "npc_bow", name: "Bow", quantity: 1, holder: "Companion" },
  ];
  const cards = [
    { name: "Rowan", rpgStats: { attributes: [{ name: "STR", value: 8 }] }, rulesetSheet: { proof: "preserved" } },
    { name: "Companion", rpgStats: { attributes: [{ name: "STR", value: 16 }] } },
  ];
  await chats.patchMetadata(chat.id, {
    multiplayer: room,
    gameCharacterCards: cards,
    gameInventory: stacks,
    gameInventoryTurn: { messageId: "prior", before: stacks, swipes: { "0": stacks } },
    gamePartyArcs: [{ name: "Rowan", arc: "Rowan searches for home." }],
    gameStartingGearTaken: { "": ["fighter"], rowan: ["acolyte"], companion: ["fighter"] },
  });
  const message = await chats.createMessage({ chatId: chat.id, role: "assistant", content: "Rowan takes watch." });
  const human = {
    characterId: "",
    name: "Rowan",
    emoji: "",
    mood: "Calm",
    appearance: null,
    outfit: null,
    customFields: {},
    stats: [{ name: "HP", value: 7, max: 12, color: "red" }],
    thoughts: "Private thought.",
  };
  const oldHiddenKey = characterStatTrackerLockKey(human, 0, human.stats[0], "value", 0);
  const states = createGameStateStorage(db);
  await states.create({
    chatId: chat.id,
    messageId: message.id,
    swipeIndex: 0,
    date: null,
    time: null,
    location: null,
    weather: null,
    temperature: null,
    presentCharacters: [human],
    recentEvents: [],
    personaStats: null,
    playerStats: {
      stats: [],
      attributes: null,
      skills: {},
      activeQuests: [],
      status: "",
      inventory: [{ name: "Potion", description: "Host bag", quantity: 1, location: "on_person" }],
    } as never,
    fieldLocks: { [oldHiddenKey]: true },
    hiddenTrackerFields: { [oldHiddenKey]: true },
    rulesetLive: { rowan: { pools: { hp: { value: 7 } } }, companion: { pools: { hp: { value: 20 } } } },
  });
  const change = [{ participantId: participant.id, previousName: "Rowan", name: "Ash" }];
  const apply = (after?: () => void) =>
    withChatMetadataPatchQueue(chat.id, () =>
      db.transaction(async (tx) => {
        await applyRoomPersonaChanges(tx, chat.id, change);
        after?.();
      }),
    );
  const metadata = async () => JSON.parse((await chats.getById(chat.id))!.metadata);
  const beforeMetadata = await metadata();
  const beforeState = await states.getLatest(chat.id);
  await validateRoomPersonaChange(db, chat.id, change[0]!);
  await assert.rejects(
    validateRoomPersonaChange(db, chat.id, { ...change[0]!, name: "Companion" }),
    (error) => error instanceof RoomPersonaConflictError && error.code === "identity-conflict",
  );
  assert.deepEqual(await metadata(), beforeMetadata, "admission checks never mutate metadata");
  assert.deepEqual(await states.getLatest(chat.id), beforeState);
  await assert.rejects(
    apply(() => {
      throw new Error("coordinator failure");
    }),
  );
  assert.deepEqual(await metadata(), beforeMetadata, "a failed boundary rolls all metadata back");
  assert.deepEqual(await states.getLatest(chat.id), beforeState, "and rolls the snapshot back with it");
  await apply();
  const after = await metadata();
  assert.deepEqual(after.gameCharacterCards[0], { ...cards[0], name: "Ash", multiplayerParticipantId: participant.id });
  assert.deepEqual(after.gameCharacterCards[1], cards[1]);
  assert.equal(after.gameInventory[1].holder, "Ash");
  assert.equal(after.gameInventoryTurn.before[1].holder, "Ash");
  assert.equal(after.gameInventoryTurn.swipes["0"][1].holder, "Ash");
  assert.equal(after.gamePartyArcs[0].name, "Ash");
  // The starting gear Rowan took follows them to their new name, so it is not offered again.
  assert.deepEqual(after.gameStartingGearTaken, { "": ["fighter"], ash: ["acolyte"], companion: ["fighter"] });
  assert.equal(after.gamePartyArcs[0].arc, "Rowan searches for home.", "story prose is not rewritten");
  const state = parseGameStateRow((await states.getLatest(chat.id))!);
  assert.deepEqual(state.rulesetLive, {
    ash: { pools: { hp: { value: 7 } } },
    companion: { pools: { hp: { value: 20 } } },
  });
  assert.deepEqual(state.presentCharacters[0], { ...human, name: "Ash", characterId: participant.id });
  const newHiddenKey = oldHiddenKey.replace(
    characterTrackerLockPrefix(human, 0),
    characterTrackerLockPrefix(state.presentCharacters[0], 0),
  );
  assert.deepEqual(state.hiddenTrackerFields, { [newHiddenKey]: true }, "persona rename cannot reveal hidden stats");
  assert.deepEqual(state.fieldLocks, { [newHiddenKey]: true });
  assert.equal(state.playerStats?.inventory[0]?.description, "Host bag");
  assert.equal((await chats.listMessages(chat.id))[0]?.content, "Rowan takes watch.");
  assert.deepEqual(
    await withChatMetadataPatchQueue(chat.id, () =>
      db.transaction((tx) => applyRoomPersonaChanges(tx, chat.id, [{ ...change[0]!, participantId: "someone_else" }])),
    ),
    { rejectedParticipantIds: ["someone_else"] },
    "one participant cannot rename another's state",
  );
  await chats.patchMetadata(chat.id, {
    multiplayer: {
      ...room,
      participants: [
        {
          ...participant,
          persona: { name: "Ash", description: "" },
          pendingPersona: { name: "Companion", description: "" },
        },
      ],
    },
  });
  const beforeConflict = await metadata();
  assert.deepEqual(
    await withChatMetadataPatchQueue(chat.id, () =>
      db.transaction((tx) =>
        applyRoomPersonaChanges(tx, chat.id, [{ ...change[0]!, previousName: "Ash", name: "Companion" }]),
      ),
    ),
    { rejectedParticipantIds: [participant.id] },
    "an existing NPC's sheet is never overwritten",
  );
  assert.deepEqual(await metadata(), beforeConflict);

  // A name can be free at admission and be used by a newly generated NPC before the round completes.
  const host = {
    id: "host_fixture",
    persona: { name: "Host", description: "" },
    pendingPersona: { name: "Captain", description: "" },
  };
  const nextGuest = {
    ...participant,
    persona: { name: "Ash", description: "" },
    pendingPersona: { name: "Briar", description: "" },
  };
  await chats.patchMetadata(chat.id, {
    multiplayer: { ...room, participants: [host, nextGuest] },
    gameCharacterCards: [
      ...after.gameCharacterCards,
      { name: "Host", rpgStats: { attributes: [{ name: "STR", value: 20 }] } },
    ],
  });
  const newChanges = [
    { participantId: participant.id, previousName: "Ash", name: "Briar" },
    { participantId: host.id, previousName: "Host", name: "Captain" },
  ];
  await validateRoomPersonaChange(db, chat.id, newChanges[0]!);
  await chats.patchMetadata(chat.id, { gameNpcs: [{ id: "new_npc", name: "Briar" }] });
  assert.deepEqual(
    await withChatMetadataPatchQueue(chat.id, () =>
      db.transaction((tx) => applyRoomPersonaChanges(tx, chat.id, newChanges)),
    ),
    { rejectedParticipantIds: [participant.id] },
    "a late NPC collision does not block the completed round",
  );
  const mixed = await metadata();
  assert.equal(mixed.gameCharacterCards[0].name, "Ash", "the rejected participant retains their old sheet");
  assert.equal(mixed.gameInventory[1].holder, "Ash");
  assert.equal(mixed.gameCharacterCards[2].name, "Captain", "other valid pending personas still migrate");
  assert.equal(mixed.gameCharacterCards[2].multiplayerParticipantId, host.id);
  assert.deepEqual(mixed.gameNpcs, [{ id: "new_npc", name: "Briar" }]);
  assert.deepEqual(parseGameStateRow((await states.getLatest(chat.id))!).rulesetLive, state.rulesetLive);

  const fresh = await chats.create({ name: "Missing and late human cards", mode: "game", characterIds: [] });
  assert.ok(fresh);
  const initialRoom = {
    ...room,
    round: null,
    participants: [
      { ...host, pendingPersona: undefined, joinsNextRound: false },
      { ...participant, pendingPersona: undefined, joinsNextRound: false },
    ],
  } as unknown as MultiplayerStoredRoom;
  const generatedHost = { name: "Host", rpgStats: { attributes: [{ name: "STR", value: 20 }] } };
  await chats.patchMetadata(fresh.id, { multiplayer: initialRoom, gameCharacterCards: [generatedHost] });
  await withChatMetadataPatchQueue(fresh.id, () =>
    db.transaction((tx) => ensureRoomHumanGameCards(tx, fresh.id, initialRoom)),
  );
  const initialCards = JSON.parse((await chats.getById(fresh.id))!.metadata).gameCharacterCards;
  assert.deepEqual(initialCards[0], { ...generatedHost, multiplayerParticipantId: host.id });
  assert.equal(initialCards[1].name, "Rowan");
  assert.equal(initialCards[1].multiplayerParticipantId, participant.id);
  assert.equal(initialCards[1].rpgStats, undefined, "a missing human card never borrows host HP or attributes");
  const lateRoom = {
    ...initialRoom,
    round: { id: "round_fixture" },
    participants: [
      ...initialRoom.participants,
      { id: "late_human", persona: { name: "Sorrel", description: "A ranger." }, joinsNextRound: true },
    ],
  } as MultiplayerStoredRoom;
  await withChatMetadataPatchQueue(fresh.id, () =>
    db.transaction((tx) => ensureRoomHumanGameCards(tx, fresh.id, lateRoom, true)),
  );
  const lateCards = JSON.parse((await chats.getById(fresh.id))!.metadata).gameCharacterCards;
  assert.equal(lateCards[2].name, "Sorrel", "admission reserves the passed roster's own card before the next round");
  assert.equal(lateRoom.participants[2]!.joinsNextRound, true, "reserving a sheet never activates a readiness slot");
  const ruleset = parseRulesetDefinition(
    JSON.parse(
      readFileSync(new URL("../../../docs/development/ruleset-5e-2014.example.json", import.meta.url), "utf8"),
    ),
  );
  assert.ok(ruleset.ok);
  const { sheetCommandCards } =
    await import("../../../packages/server/src/services/game/ruleset-sheet-turn.service.js");
  const sheets = sheetCommandCards(ruleset.definition, lateCards);
  assert.deepEqual(
    sheets.find((sheet) => sheet.name === "Sorrel")?.build,
    defaultRulesetSheetBuild(ruleset.definition),
  );
  assert.deepEqual(
    resolveGameInventoryHolder("Sorrel", {
      player: "Host",
      members: lateCards.map((card: { name: string }) => card.name),
    }),
    { ok: true, bag: { holder: "Sorrel" } },
    "late arrivals receive their own inventory holder",
  );
  await chats.patchMetadata(fresh.id, { multiplayer: lateRoom });
  await assert.rejects(
    validateNewRoomHumanGameName(db, fresh.id, "Sorrel"),
    RoomPersonaConflictError,
    "a seated player's hero is never handed to someone else",
  );
  // Removed by the host, Sorrel may come back as Sorrel: the card is rebound to the new seat.
  await chats.patchMetadata(fresh.id, { multiplayer: initialRoom });
  await validateNewRoomHumanGameName(db, fresh.id, "Sorrel");
  const rejoined = {
    ...initialRoom,
    participants: [
      ...initialRoom.participants,
      { id: "sorrel_again", persona: { name: "Sorrel", description: "A ranger." }, joinsNextRound: true },
    ],
  } as MultiplayerStoredRoom;
  await withChatMetadataPatchQueue(fresh.id, () =>
    db.transaction((tx) => ensureRoomHumanGameCards(tx, fresh.id, rejoined, true)),
  );
  const rejoinedCards = JSON.parse((await chats.getById(fresh.id))!.metadata).gameCharacterCards;
  assert.equal(rejoinedCards.length, lateCards.length, "no second Sorrel card");
  assert.equal(rejoinedCards[2].multiplayerParticipantId, "sorrel_again", "the removed hero's card is rebound");
  const { gamePartyRoster } = await import("../../../packages/server/src/services/game/ruleset-sheet-turn.service.js");
  const party = await gamePartyRoster(
    db,
    fresh.id,
    { gamePartyCharacterIds: [], gameCharacterCards: [{ name: "Sorrel", multiplayerParticipantId: "gone_seat" }] },
    "Host",
  );
  assert.ok(party?.has("sorrel"), "a room player's hero, seated or removed, stays in the party a long rest reaches");
  await assert.rejects(
    validateNewRoomHumanGameName(db, fresh.id, "Rowan"),
    RoomPersonaConflictError,
    "a seated guest's name stays theirs",
  );
  await chats.patchMetadata(fresh.id, {
    gameNpcs: [{ name: "Briar" }],
    gameInventory: [{ id: "left_item", name: "Rope", quantity: 1, holder: "Former" }],
  });
  await assert.rejects(validateNewRoomHumanGameName(db, fresh.id, "Briar"), RoomPersonaConflictError);
  await assert.rejects(validateNewRoomHumanGameName(db, fresh.id, "Former"), RoomPersonaConflictError);
  await validateNewRoomHumanGameName(db, fresh.id, "New traveler");

  // Only the guest's own descriptive sheet is editable. The host can still change
  // equipment or progress while the guest is editing without losing those changes.
  {
    const { createMultiplayerRoomStore, nextRound } =
      await import("../../../packages/server/src/services/multiplayer/room-store.js");
    const { projectRoomGameSheet } = await import("../../../packages/server/src/services/multiplayer/game-sheet.js");
    const active: MultiplayerStoredRoom = {
      ...initialRoom,
      roomId: "room_fixture",
      epoch: "game_epoch",
      revision: 1,
      generation: "idle",
      receipts: [],
      characters: [],
      participants: initialRoom.participants.map((player, index) => ({
        ...player,
        isHost: index === 0,
        lastSequence: -1,
      })),
    };
    active.round = nextRound(active);
    const original = {
      shortDescription: "A traveller.",
      class: "",
      abilities: [],
      strengths: [],
      weaknesses: [],
    };
    const own = {
      ...initialCards[1],
      ...original,
      extra: { secret: "Never projected" },
      rpgStats: cards[0]!.rpgStats,
      rulesetSheet: cards[0]!.rulesetSheet,
      marinara: { level: 4, equipment: { head: "Cap" } },
      temperament: "cautious",
    };
    const other = { ...initialCards[0], shortDescription: "Private host card" };
    await chats.patchMetadata(fresh.id, {
      multiplayer: active,
      gameSessionStatus: "active",
      gameCharacterCards: [other, own, cards[1]],
    });
    const store = createMultiplayerRoomStore(db, fresh.id, active.roomId, active.epoch);
    const { metadata: meta } = await store.read();
    const projected = projectRoomGameSheet(meta, participant.id);
    assert.ok(projected);
    assert.deepEqual(projected.sheet, original);
    assert.equal(projectRoomGameSheet(meta, host.id), undefined);
    for (const invalid of [
      [{ ...own, multiplayerParticipantId: undefined }],
      [{ ...own, multiplayerParticipantId: host.id }],
      [own, { name: "Rówan" }],
      [{ ...own, name: "Host" }],
      [{ ...own, abilities: ["Ready", {}] }],
      [{ ...own, strengths: Array(17).fill("Too many") }],
      [{ ...own, shortDescription: "x".repeat(1601) }],
    ])
      assert.equal(projectRoomGameSheet({ ...meta, gameCharacterCards: invalid }, participant.id), undefined);
    const update = {
      type: "edit-sheet" as const,
      operationId: "sheet_operation",
      sequence: 0,
      roundId: active.round.id,
      version: projected.version,
      sheet: {
        shortDescription: "A sailor.",
        class: "Scout",
        abilities: ["Sailing"],
        strengths: ["Patience"],
        weaknesses: ["Cold"],
      },
    };
    const forged = { ...update, sheet: { ...update.sheet, name: "Host", marinara: { level: 99 } } };
    assert.equal(multiplayerActionSchema.safeParse(forged).success, false);
    await assert.rejects(store.action(participant.id, forged), { code: "invalid-message" });
    await assert.rejects(store.action(host.id, update), { code: "restricted-command" });
    const advanced = { ...own, marinara: { ...own.marinara, level: 5 } };
    await chats.patchMetadata(fresh.id, { gameCharacterCards: [other, advanced, cards[1]] });
    await store.action(participant.id, multiplayerActionSchema.parse(update));
    const saved = await store.read();
    assert.deepEqual(saved.metadata.gameCharacterCards, [other, { ...advanced, ...update.sheet }, cards[1]]);
    assert.deepEqual(projectRoomGameSheet(saved.metadata, participant.id)?.sheet, update.sheet);
    assert.deepEqual(saved.room.round, active.round, "editing a sheet does not spend the player's turn");
    assert.equal((await store.action(participant.id, update)).duplicate, true);
    await assert.rejects(store.action(participant.id, { ...update, operationId: "sheet_stale", sequence: 1 }), {
      code: "stale-action",
    });
    assert.equal((await store.read()).room.receipts.length, 1, "failed edits consume no receipts");

    // Main tree picks, class changes and formation share the solo checks. Only the bound card
    // can change and nothing a player sends can award XP or choose a party member.
    const { roomGameBuild } = await import("../../../packages/server/src/services/multiplayer/game-progression.js");
    const { awardMarinaraXp, marinaraRandom, createRulesetSheetEnvelope } =
      await import("../../../packages/shared/src/index.js");
    await chats.patchMetadata(fresh.id, {
      gameSetupConfig: { marinaraClasses: true },
      gameCharacterCards: [other, { ...initialCards[1], ...original }, cards[1]],
    });
    const first = await store.read();
    const starting = roomGameBuild(fresh.id, first.room, first.metadata, participant.id)?.projection;
    assert.ok(starting);
    assert.deepEqual(
      starting.fields.map((field) => field.kind),
      ["tree"],
    );
    assert.equal(roomGameBuild(fresh.id, first.room, first.metadata, host.id), undefined);
    assert.equal(
      roomGameBuild(
        fresh.id,
        first.room,
        { ...first.metadata, gameCharacterCards: [...initialCards, { name: "Rówan" }] },
        participant.id,
      ),
      undefined,
    );
    const tree = {
      type: "game-build",
      operationId: "tree_pick",
      sequence: 1,
      version: starting.version,
      field: 0,
      value: 0,
      roundId: active.round.id,
    } as const;
    assert.equal(multiplayerActionSchema.safeParse({ ...tree, owner: host.id }).success, false);
    await assert.rejects(store.action(participant.id, { ...tree, value: 99 }), { code: "invalid-message" });
    await store.action(participant.id, tree);
    const grown = await store.read();
    const result = grown.metadata.gameCharacterCards as typeof initialCards;
    assert.deepEqual(result[0], other);
    assert.equal(result[1].marinara.primary, "blade");
    assert.equal(result[1].marinara.level, 1);
    assert.deepEqual(grown.room.round, active.round);
    const low = roomGameBuild(fresh.id, grown.room, grown.metadata, participant.id)!.projection;
    for (const missing of ["classLevels", "carried"]) {
      const legacy = { ...result[1], marinara: { ...result[1].marinara, [missing]: undefined } };
      const legacyMetadata = { ...grown.metadata, gameCharacterCards: [other, legacy] };
      assert.equal(
        roomGameBuild(fresh.id, grown.room, legacyMetadata, participant.id),
        undefined,
        "an incomplete Legacy progression leaves the player connected with a readable sheet",
      );
      assert.ok(projectRoomGameSheet(legacyMetadata, participant.id));
    }
    const { changeMarinaraProgression } =
      await import("../../../packages/server/src/services/game/marinara-progression.service.js");
    const { MARINARA_ACCESSORIES, marinaraGameItemPlace, marinaraItemName } =
      await import("../../../packages/shared/src/index.js");
    const charm = MARINARA_ACCESSORIES[0]!.id;
    const charmName = marinaraItemName(charm, marinaraGameItemPlace(grown.metadata));
    const wearer = { ...result[1], marinara: { ...result[1].marinara, equipment: { accessories: [charm] } } };
    const guestCharm = { id: "guest_charm", name: charmName, quantity: 1, holder: "Rówan" };
    const gearMeta = {
      ...grown.metadata,
      gameCharacterCards: [other, wearer],
      gameInventory: [guestCharm, { id: "host_charm", name: charmName, quantity: 1 }],
    };
    const pair = { chatId: fresh.id, name: "Rowan", equipment: { accessories: [charm, charm] } };
    assert.equal(changeMarinaraProgression(gearMeta, pair, new Map()).refusal, null, "solo shares the party's gear");
    assert.ok(
      changeMarinaraProgression(gearMeta, pair, new Map(), wearer).refusal,
      "a guest cannot wear another player's matching accessory",
    );
    const slots = () =>
      roomGameBuild(fresh.id, grown.room, gearMeta, participant.id)!.projection.fields.filter(
        (field) => field.kind === "accessory",
      );
    assert.equal(slots().length, 1, "the second copy belongs to the host");
    guestCharm.quantity = 2;
    assert.equal(slots().length, 2);
    assert.equal(changeMarinaraProgression(gearMeta, pair, new Map(), wearer).refusal, null);

    const advancedClass = awardMarinaraXp(result[1].marinara, 900, marinaraRandom("guest-tree")).progression;
    await chats.patchMetadata(fresh.id, {
      gameCharacterCards: [other, { ...result[1], marinara: { ...result[1].marinara, ...advancedClass } }, cards[1]],
    });
    await assert.rejects(
      store.action(participant.id, {
        ...tree,
        sequence: 2,
        operationId: "changed_tree",
        version: low.version,
        value: 1,
      }),
      { code: "stale-action" },
    );
    const earned = await store.read();
    const high = roomGameBuild(fresh.id, earned.room, earned.metadata, participant.id)!.projection;
    assert.equal(high.level, 10);
    assert.equal(
      high.fields.some((field) => field.kind === "tree"),
      false,
    );
    const classes = high.fields.find((field) => field.kind === "class")!.choices!;
    const early = low.fields.find((field) => field.kind === "class")!.choices!;
    const unlocked = classes.findIndex((label) => !early.includes(label));
    assert.ok(unlocked >= 0, "training unlocks the same promotions as in solo");
    const promote = {
      ...tree,
      sequence: 2,
      operationId: "advance_guest",
      version: high.version,
      field: high.fields.findIndex((field) => field.kind === "class"),
      value: unlocked,
    };
    await store.action(participant.id, promote);
    const promoted = await store.read();
    const current = roomGameBuild(fresh.id, promoted.room, promoted.metadata, participant.id)!.projection;
    const now = current.fields.find((field) => field.kind === "class")!;
    assert.equal(now.choices![Number(now.value)], classes[unlocked]);

    // A worn accessory lives on the MRPG card, not the stack. A spare can still be given.
    const { roomItemControl } = await import("../../../packages/server/src/services/multiplayer/game-items.js");
    await chats.patchMetadata(fresh.id, { gameInventory: [guestCharm], gameCharacterCards: [other, wearer] });
    const give = {
      type: "game-item",
      roundId: active.round.id,
      operationId: "give_spare",
      sequence: 3,
      command: { op: "give", recipientId: host.id, count: 1 },
      version: roomItemControl(guestCharm).version,
    } as const;
    await store.action(participant.id, give);
    const last = {
      ...give,
      operationId: "give_last",
      sequence: 4,
      version: roomItemControl({ ...guestCharm, quantity: 1 }).version,
    };
    await assert.rejects(store.action(participant.id, last), { code: "invalid-message" });
    const held = await store.read();
    const wearing = roomGameBuild(fresh.id, held.room, held.metadata, participant.id)!.projection;
    await store.action(participant.id, {
      ...tree,
      operationId: "remove_charm",
      sequence: 4,
      version: wearing.version,
      field: wearing.fields.findIndex((field) => field.kind === "accessory"),
      value: 0,
    });
    await store.action(participant.id, { ...last, sequence: 5 });
    const handed = (await store.read()).metadata.gameInventory as (typeof guestCharm)[];
    assert.equal(handed.length, 1);
    assert.equal(handed[0]!.holder, undefined);
    assert.equal(handed[0]!.quantity, 2);

    // A ruleset may replace the progression UI. Its own bounds, defaults and layers still apply.
    const backstory = { id: "history", label: "Backstory", type: "longtext" as const, maxLength: 80 };
    const definition = {
      ...ruleset.definition,
      sheet: { ...ruleset.definition.sheet, fields: [...ruleset.definition.sheet.fields, backstory] },
    };
    const envelope = createRulesetSheetEnvelope(definition);
    const rules = {
      resolved: {
        status: "ok" as const,
        definition,
        baseDefinition: definition,
        layers: [],
        packageId: null,
        ref: { id: definition.id, version: definition.version },
      },
      catalogs: {},
      envelope,
    };
    const hero = { ...initialCards[1], rulesetSheet: envelope };
    const pinned = { gameRuleset: rules.resolved.ref, gameCharacterCards: [other, hero] };
    const build = roomGameBuild(fresh.id, promoted.room, pinned, participant.id, rules);
    assert.ok(build);
    const history = build.projection.fields.findIndex((field) => field.label === backstory.label);
    assert.equal(build.projection.fields[history]?.multiline, true);
    assert.equal(build.projection.fields[history]?.max, 80);
    const written = build.apply(history, "One\nTwo").gameCharacterCards as typeof initialCards;
    assert.equal(written[1].rulesetSheet.build.fields.history, "One\nTwo");
    assert.throws(() => build.apply(history, "x".repeat(81)), { code: "invalid-message" });
    const level = build.projection.fields.findIndex((field) => field.label === "Level");
    assert.ok(level >= 0);
    assert.equal(build.projection.fields[level]?.integer, true);
    assert.equal(build.projection.fields.find((field) => field.label === "Strength")?.integer, true);
    for (const forged of [21, -1, "9", 1.3])
      assert.throws(() => build.apply(level, forged), { code: "invalid-message" });
    const leveled = build.apply(level, 2).gameCharacterCards as typeof initialCards;
    assert.deepEqual(leveled[0], other);
    assert.equal(leveled[1].rulesetSheet.build.fields.level, 2);
    assert.deepEqual(leveled[1].rulesetSheet.build.abilities, envelope.build.abilities);
    assert.equal(JSON.stringify(build.projection).includes("Private host card"), false);
    const book = {
      itemOf: (id: string) => ({
        entry: {
          item: {
            use: {},
            moreUses: [
              {
                label: id === "gear/torch" ? "Signal" : "Disguised",
                uses: { max: 1 },
                use: { makesItems: { lasts: [{ label: "Brief" }, { label: "Long" }] } },
              },
              { label: "Flash", usesOf: "Signal", use: {} },
            ],
          },
        },
      }),
    };
    const torch = roomItemControl(
      { id: "s", name: "Torch", quantity: 1, item: "gear/torch", truly: "gear/fake" },
      book as unknown as Parameters<typeof roomItemControl>[1],
      true,
      true,
    );
    assert.equal(torch.inspect, true);
    assert.deepEqual(JSON.parse(JSON.stringify(torch.useOptions)), [
      { label: "" },
      { label: "Signal · Brief", more: 1, lasts: 1 },
      { label: "Signal · Long", more: 1, lasts: 2 },
      { label: "Flash", more: 2 },
    ]);
    const spent = roomItemControl(
      { id: "s", name: "Torch", quantity: 1, item: "gear/torch", usesLeft: { 1: 0 } },
      book as unknown as Parameters<typeof roomItemControl>[1],
      true,
    );
    assert.deepEqual(spent.actions, ["use"], "the primary use still works");
    assert.equal(spent.useOptions, undefined, "both further uses share the exhausted counter");
  }

  // Invisible characters cannot make a second player's name pass for the host's or an AI's.
  const { assertRoomPersonaName } = await import("../../../packages/server/src/services/multiplayer/room-store.js");
  const named = {
    participants: [
      { id: "host_fixture", persona: { name: "Mari", description: "" }, isHost: true },
      { id: "guest_fixture", persona: { name: "Rowan", description: "" }, isHost: false },
    ],
    characters: [{ id: "guide_fixture", name: "Guide", role: "character" }],
  } as unknown as MultiplayerStoredRoom;
  for (const lookalike of ["Ma\u200Bri", "Ma\u2060ri", "Ma\u00ADri", "Ma\uFEFFri", "Gu\u200Bide"])
    assert.throws(
      () => assertRoomPersonaName(named, lookalike, "guest_fixture"),
      (error: { code?: string }) => error.code === "identity-conflict",
      `${JSON.stringify(lookalike)} cannot copy an existing name`,
    );
  assertRoomPersonaName(named, "\u0645\u06CC\u200C\u0634\u0648\u062F", "guest_fixture");
  assertRoomPersonaName(named, "Rowan", "guest_fixture");

  // An Approve refused for a name in use ends the request with that reason, and the host is told,
  // instead of a silent 400 with the guest waiting forever. A rejoined guest's hero, matched by name
  // to the host's entry, gets its own fight id, so the fight still opens.
  const source = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");
  const service = source("packages/server/src/services/multiplayer/service.ts");
  assert.match(
    service,
    /session\.status = "declined";\s+session\.declinedFor = "identity-conflict";\s+this\.wake\(host\);/u,
  );
  assert.match(service, /error: session\.declinedFor \?\? "declined"/u);
  assert.match(
    source("packages/client/src/features/multiplayer/MultiplayerHostControls.tsx"),
    /t\("multiplayer\.host\.approveConflict", \{ name: request\.persona\.name \}\)/u,
  );
  const gameSurface = source("packages/client/src/components/game/GameSurface.tsx");
  assert.match(
    gameSurface,
    /if \(takenIds\.has\(combatant\.id\)\) \{\s+(?:\/\/[^\n]*\s+)?combatant\.id = `generated-party-\$\{index\}-\$\{slugifyCombatantId\(member\.name\)\}`;\s+combatant\.sprite = undefined;/u,
  );
  // Members named exactly as a unit claim it before name-variant matches, in either party order,
  // and a later member only sees units nobody holds yet.
  assert.match(gameSurface, /\.sort\(\(a, b\) => Number\(!isExact\(a\.member\)\) - Number\(!isExact\(b\.member\)\)\)/u);
  assert.match(gameSurface, /combatAvatarCandidates\.filter\(\(candidate\) => !takenIds\.has\(candidate\.id\)\)/u);
  assert.match(gameSurface, /partyCombatants\[index\] = combatant;/u);
  const { findNamedEntry, hasExactNamedEntry } =
    await import("../../../packages/client/src/lib/game-character-name-match.js");
  const units = [{ id: "persona:active", name: "Lyra Dawnblade" }];
  const byName = (unit: { name: string }) => unit.name;
  assert.equal(hasExactNamedEntry(units, "Lyra Dawnblade", byName), true);
  assert.equal(hasExactNamedEntry(units, "lyra  dawnblade", byName), true, "case and spacing still match exactly");
  assert.equal(hasExactNamedEntry(units, "Lyra", byName), false, "a variant is not an exact match");
  assert.equal(findNamedEntry(units, "Lyra", byName)?.id, "persona:active", "while a variant still finds the unit");
  assert.equal(hasExactNamedEntry(units, "", byName), false);
} finally {
  await closeDB();
  rmSync(dir, { recursive: true, force: true });
}
process.stdout.write("Multiplayer Game persona boundary regression passed.\n");
