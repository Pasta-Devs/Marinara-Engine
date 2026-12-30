/**
 * A shared room's fight played by every player (no board opened for the
 * host or a guest, and a guest showed as offline until their tab opened the room).
 *
 * What is pinned here:
 *   - A guest is shown the fight as a projection copied field by field from the host's view of it for
 *     them: their own party members marked, who plays the others, their own menu only while one of
 *     theirs is asked, and what each choice needs (nothing, targets, or a square). An option this
 *     view cannot carry stays on the host's screen. The projection fits the snapshot's bounds.
 *   - The snapshot and the guest's fight command are strict: nothing past the listed fields, and a
 *     command only for a ruleset choice, a placement or the guest's own controller switch.
 *   - The fight's end is the host's turn: the round closes on it, everybody yet to act passing, and a
 *     room with no round collecting refuses it. A guest's fight command keeps its receipt in the room,
 *     so their next action's sequence follows on, and writes nothing to the story.
 *   - The host's Game screen is what a room fight is played on, and its result goes to the room.
 *   - A joined Engine polls on its own, so the host sees the guest as here from the moment they join.
 */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  multiplayerActionSchema,
  multiplayerFightSchema,
  multiplayerSnapshotSchema,
  type DirectedCombatView,
  type MultiplayerAction,
  type MultiplayerStoredRoom,
} from "../../../packages/shared/src/index.js";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-room-fight-"));
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "storage");
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createMultiplayerRoomStore, createRoomParticipant, nextRound } =
  await import("../../../packages/server/src/services/multiplayer/room-store.js");
const { projectMultiplayerFight, resolveRoomDispel, MULTIPLAYER_FIGHT_BYTES } =
  await import("../../../packages/server/src/services/multiplayer/fight-projection.js");
const { projectRoomSnapshot, roomUserText } =
  await import("../../../packages/server/src/services/multiplayer/room-projection.js");
const { newId } = await import("../../../packages/server/src/utils/id-generator.js");

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");
const action = (sequence: number, input: Record<string, unknown>) =>
  ({ operationId: newId(), sequence, ...input }) as MultiplayerAction;
const expectCode = (code: string) => (error: unknown) =>
  !!error && typeof error === "object" && "code" in error && error.code === code;

const option = (input: Record<string, unknown>) => ({
  kind: "attack",
  label: "Longsword",
  targets: { side: "enemy", count: 1 },
  targetIds: [],
  ...input,
});
const combatant = (id: string, name: string, side: "party" | "enemy", extra: Record<string, unknown> = {}) => ({
  id,
  name,
  side,
  initiative: 10,
  health: { value: 20, max: 30, temp: 0 },
  defense: 14,
  conditions: [],
  budgets: {},
  down: false,
  dying: false,
  stable: false,
  defeated: false,
  ...extra,
});
const view = (ruleset: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
  ({
    id: "fight_1",
    instanceId: "row_1",
    revision: 7,
    style: "ruleset",
    round: 2,
    stage: "action",
    party: [
      { id: "corwin", name: "Corwin", controller: "manual" },
      { id: "brenna", name: "Brenna", controller: "manual" },
    ],
    enemies: [],
    inventory: [],
    budgets: {},
    log: [],
    ruleset: {
      ruleset: { id: "local/5e", version: 1 },
      round: 2,
      order: ["corwin", "brenna", "hound"],
      controller: "manual",
      actorId: "corwin",
      players: {
        corwin: { participantId: "guest_participant", name: "Gil" },
        brenna: { participantId: "host_participant", name: "Hana", host: true },
      },
      yours: ["corwin"],
      grid: {
        width: 4,
        height: 3,
        tiles: [
          ["plains", "plains", "forest", "wall"],
          ["plains", "water", "plains", "plains"],
          ["ruin", "plains", "plains", "mountain"],
        ],
        distance: { label: "ft", perCell: 5 },
      },
      combatants: [
        combatant("corwin", "Corwin", "party", { x: 0, y: 0, conditions: [{ id: "blessed", label: "Blessed" }] }),
        combatant("brenna", "Brenna", "party", { x: 1, y: 0 }),
        combatant("hound", "Cinder Hound", "enemy", { x: 2, y: 1, creature: { catalogId: "x", entryId: "y" } }),
        combatant("lurker", "Lurker", "enemy", { x: 3, y: 2, hidden: true }),
      ],
      options: [
        option({ id: "sword", targetIds: ["lurker", "hound"] }),
        option({ id: "volley", label: "Volley", targets: { side: "enemy", count: 3 }, targetIds: ["hound"] }),
        option({ id: "far", label: "Spear", targetIds: [] }),
        option({
          id: "walk",
          kind: "move",
          label: "Move",
          targets: { side: "self", count: 0 },
          cells: [{ x: 1, y: 1, cost: 1, path: [], provokes: [] }],
        }),
        option({
          id: "burst",
          kind: "ability",
          label: "Burning Hands",
          area: { shape: "cone", size: 3, range: 0 },
          aim: [{ x: 2, y: 1, targetIds: ["hound"] }],
        }),
        option({ id: "dodge", kind: "standard", label: "Dodge", targets: { side: "self", count: 1 } }),
        option({ id: "dash", kind: "standard", label: "dash", targets: { side: "self", count: 0 } }),
        option({
          id: "ready:sword@acts",
          kind: "standard",
          label: "ready",
          targets: { side: "self", count: 0 },
          ready: { optionId: "sword", label: "Longsword", on: "acts" },
        }),
        option({
          id: "ready:move:walk@comes",
          kind: "standard",
          label: "ready",
          targets: { side: "self", count: 0 },
          ready: { optionId: "move:walk", label: "walk", on: "comes" },
        }),
        option({
          id: "wall-fire",
          kind: "ability",
          label: "Wall of Fire",
          area: { shape: "wall", size: 5, range: 6, sided: true, ring: 2 },
          aim: [{ x: 1, y: 2, targetIds: ["hound"] }],
          payWith: ["slot4"],
          payLabels: { slot4: "Fourth level" },
          designates: { count: 1, ids: ["brenna", "lurker", "hound"] },
        }),
        option({ id: "misty", kind: "ability", label: "Misty Step", teleport: { cells: [{ x: 3, y: 0 }] } }),
        option({ id: "end", kind: "end-turn", label: "End turn", targets: { side: "self", count: 0 } }),
      ],
      events: [
        { seq: 1, event: { type: "round", round: 2 } },
        { seq: 2, event: { type: "turn", actorId: "corwin", round: 2 } },
        {
          seq: 3,
          event: {
            type: "attack",
            actorId: "hound",
            targetId: "corwin",
            optionId: "bite",
            label: "Bite",
            mode: "normal",
            rolls: [12],
            kept: 12,
            modifier: 4,
            total: 16,
            defense: 14,
            outcome: "hit",
          },
        },
        {
          seq: 5,
          event: {
            type: "contest",
            actorId: "corwin",
            targetId: "hound",
            optionId: "contest:trip",
            label: "Trip",
            attacker: { check: "might", rolls: [14], modifier: 7, total: 21 },
            defender: { check: "", rolls: [], modifier: 15, total: 15 },
            difficulty: 15,
            against: { kind: "save", id: "dex_save" },
            band: "success",
            winner: "actor",
          },
        },
        {
          seq: 6,
          event: {
            type: "contest",
            actorId: "corwin",
            targetId: "hound",
            optionId: "contest:grab",
            label: "Grab",
            attacker: { check: "might", rolls: [14], modifier: 7, total: 21 },
            defender: { check: "might", rolls: [3], modifier: 2, total: 5 },
            winner: "actor",
          },
        },
        {
          seq: 7,
          event: {
            type: "contest",
            actorId: "corwin",
            targetId: "hound",
            optionId: "contest:heave",
            label: "Heave",
            attacker: { check: "might", rolls: [18], modifier: 7, total: 25 },
            defender: { check: "", rolls: [], modifier: 15, total: 15 },
            difficulty: 15,
            band: "critical_success",
            winner: "actor",
          },
        },
        {
          seq: 8,
          event: {
            type: "contest",
            actorId: "corwin",
            targetId: "hound",
            optionId: "contest:brace",
            label: "Brace",
            attacker: { check: "might", rolls: [18], modifier: 7, total: 25 },
            defender: { check: "", rolls: [], modifier: 30, total: 30 },
            difficulty: 30,
            winner: "target",
          },
        },
        { seq: 4, event: { type: "reasoning", actorId: "hound", reasons: [] } },
      ],
      adjustments: [],
      ...ruleset,
    },
    ...extra,
  }) as unknown as DirectedCombatView;

const db = await getDB();
try {
  // ── The guest's own view of the fight ──
  {
    const fight = projectMultiplayerFight("anchor_1", view({}))!;
    assert.ok(fight, "a ruleset fight is shared");
    assert.ok(multiplayerFightSchema.safeParse(fight).success);
    assert.deepEqual(
      [fight.anchor, fight.id, fight.instanceId, fight.revision, fight.round],
      ["anchor_1", "fight_1", "row_1", 7, 2],
    );
    assert.deepEqual(
      fight.combatants.map((one) => one.id),
      ["corwin", "brenna", "hound"],
      "an opponent hidden from the party is left out",
    );
    const corwin = fight.combatants.find((one) => one.id === "corwin")!;
    assert.equal(corwin.mine, true);
    assert.equal(corwin.player, "Gil");
    assert.equal(corwin.controller, "manual");
    assert.deepEqual(corwin.conditions, ["Blessed"]);
    assert.deepEqual([corwin.x, corwin.y], [0, 0]);
    const brenna = fight.combatants.find((one) => one.id === "brenna")!;
    assert.equal(brenna.mine, false);
    assert.equal(brenna.player, "Hana", "who plays the others is named");
    assert.equal(fight.combatants.find((one) => one.id === "hound")!.controller, null);
    assert.ok(!JSON.stringify(fight).includes("catalogId"), "nothing but the listed fields crosses");
    assert.equal(fight.grid?.width, 4);
    assert.equal(fight.grid?.tiles[0]?.[3], "wall");
    const byId = new Map(fight.options.map((one) => [one.id, one]));
    assert.deepEqual(
      [...byId.keys()],
      [
        "sword",
        "volley",
        "walk",
        "burst",
        "dodge",
        "dash",
        "ready:sword@acts",
        "ready:move:walk@comes",
        "wall-fire",
        "misty",
        "end",
      ],
      "a teleport offers a landing even without a target",
    );
    assert.deepEqual(byId.get("wall-fire")?.wall, { ring: true, ringOnly: false, sided: true });
    assert.deepEqual(byId.get("wall-fire")?.cells, [{ x: 1, y: 2 }]);
    assert.deepEqual(byId.get("wall-fire")?.payWith, [{ id: "slot4", label: "Fourth level" }]);
    assert.deepEqual(byId.get("wall-fire")?.designates, { count: 1, ids: ["brenna", "hound"] });
    assert.doesNotMatch(JSON.stringify(fight), /lurker/i);
    assert.equal(projectMultiplayerFight("anchor_1", view({ actorId: "lurker", options: [] }))?.actorId, null);
    assert.equal(byId.get("sword")!.pick, "targets");
    assert.equal(byId.get("sword")!.count, 1);
    assert.deepEqual(byId.get("sword")!.targetIds, ["hound"]);
    assert.equal(byId.get("volley")!.count, 3);
    assert.equal(byId.get("walk")!.pick, "cell");
    assert.equal(byId.get("walk")!.moves, true);
    assert.deepEqual(byId.get("walk")!.cells, [{ x: 1, y: 1 }]);
    assert.equal(byId.get("burst")!.pick, "cell");
    assert.equal(byId.get("burst")!.moves, false, "a shape is aimed at its square");
    assert.deepEqual(byId.get("burst")!.cells, [{ x: 2, y: 1 }]);
    assert.equal(byId.get("dodge")!.pick, "none", "one aimed at the actor themselves needs no pick");
    assert.equal(byId.get("end")!.pick, "none");
    assert.deepEqual(
      ["dodge", "dash", "ready:sword@acts", "ready:move:walk@comes"].map((id) => byId.get(id)!.label),
      ["Dodge", "Dash", "Ready Longsword: when an enemy acts", "Ready Move: when an enemy comes in reach"],
      'each Ready names what it readies and for when, never ten bare "ready" buttons',
    );
    assert.equal(fight.waitingOn, null);
    assert.deepEqual(fight.log, [
      "Round 2",
      "Corwin's turn",
      "Cinder Hound uses Bite on Corwin: 16 against 14, hit",
      "Corwin tries Trip on Cinder Hound: 21 against dex_save DC 15, success",
      "Corwin tries Heave on Cinder Hound: 25 against DC 15, critical_success",
    ]);

    // A condition that holds a number is named with it, and one held as high already has not ended.
    const scared = (reason: string, points: number, under?: number) => ({
      seq: 5,
      event: { type: "condition", targetId: "corwin", condition: "frightened", active: true, reason, points, under },
    });
    const numbered = projectMultiplayerFight(
      "anchor_1",
      view({
        combatants: [
          combatant("corwin", "Corwin", "party", {
            conditions: [{ id: "frightened", label: "Frightened", points: 2 }],
          }),
        ],
        events: [scared("applied", 2), scared("already", 2), scared("applied", 1, 2)],
      }),
    )!;
    assert.deepEqual(numbered.combatants[0]!.conditions, ["Frightened 2"]);
    assert.deepEqual(numbered.log, Array(3).fill("Corwin is now frightened 2"));
    // A name as long as a name may be is cut to leave room for its number, and one with none as before.
    const long = "L".repeat(80);
    const named = projectMultiplayerFight(
      "anchor_1",
      view({
        combatants: [
          combatant("corwin", "Corwin", "party", {
            conditions: [
              { id: "frightened", label: long, points: 12 },
              { id: "blessed", label: long },
            ],
          }),
        ],
      }),
    )!;
    assert.deepEqual(named.combatants[0]!.conditions, [`${"L".repeat(77)} 12`, long]);
    // Nor is a character of two units cut in half.
    const spiral = projectMultiplayerFight(
      "anchor_1",
      view({
        combatants: [
          combatant("corwin", "Corwin", "party", {
            conditions: [{ id: "frightened", label: `${"a".repeat(76)}\u{1F300}`, points: 12 }],
          }),
        ],
      }),
    )!;
    assert.deepEqual(spiral.combatants[0]!.conditions, [`${"a".repeat(76)} 12`]);

    // Someone else's turn: no menu, and the room says whom it waits on.
    const theirs = projectMultiplayerFight(
      "anchor_1",
      view({ actorId: "brenna", options: undefined, yours: ["corwin"] }),
    )!;
    assert.deepEqual(theirs.options, []);
    assert.equal(theirs.waitingOn, "Hana");
    assert.equal(theirs.actorId, "brenna");
    // A moment that asks the guest's own: its words come with the menu.
    const asked = projectMultiplayerFight(
      "anchor_1",
      view({
        actorId: "hound",
        window: { id: "w", kind: "reaction", actorId: "corwin", waiting: 0, controller: "manual", label: "Shield?" },
        options: [option({ id: "shield", kind: "block", label: "Shield", targets: { side: "self", count: 0 } })],
      }),
    )!;
    assert.equal(asked.prompt, "Shield?");
    assert.deepEqual(
      asked.options.map((one) => one.id),
      ["shield"],
    );
    // Over: nothing more to do.
    const over = projectMultiplayerFight("anchor_1", view({}, { outcome: "victory" }))!;
    assert.equal(over.over, true);
    assert.deepEqual(over.options, []);
    assert.equal(over.actorId, null);
    // A nonruleset fight never shares a solo session without an explicit room roster.
    assert.equal(projectMultiplayerFight("anchor_1", { ...view({}), style: "tactical" }), null);
    const classic = projectMultiplayerFight(
      "anchor_1",
      view(
        {},
        {
          style: "classic",
          party: [],
          roomControls: { yours: [], players: {}, options: [] },
          log: [
            { kind: "action", text: "A hit." },
            { kind: "reasoning", text: "Private." },
            { kind: "marinara:heal", text: "Juno recovers." },
            { kind: "marinara:reasoning", text: "Private." },
            { kind: "marinara:channel", text: "A new element." },
          ],
        },
      ),
    );
    assert.deepEqual(classic?.log, ["A hit.", "Juno recovers.", "A new element."]);
    // The engine has already checked that these zones are seen and in range. The caster
    // can remain hidden or have left the fight without taking its zone out of the menu.
    const zones = [
      { casterId: "gone", actionId: "gone-glyph", label: "Glyph" },
      { casterId: "lurker", actionId: "lurker-wall", label: "Wall" },
    ];
    const lingering = view({
      combatants: [...view({}).ruleset!.combatants, combatant("gone", "Absent mage", "enemy", { away: true })],
      options: [option({ id: "dispel", dispels: zones })],
    });
    const menu = projectMultiplayerFight("anchor_1", lingering)!;
    assert.doesNotMatch(JSON.stringify(menu), /gone|absent mage|lurker/i);
    const picks = menu.options[0]?.dispels;
    assert.deepEqual(
      picks?.map((pick) => pick.label),
      ["Glyph", "Wall"],
    );
    const offered = lingering.ruleset!.options![0]!;
    for (const [index, pick] of picks!.entries()) {
      const { casterId, actionId } = zones[index]!;
      assert.deepEqual(resolveRoomDispel(offered, pick), { casterId, actionId });
    }
    assert.equal(resolveRoomDispel(offered, zones[0]!), undefined, "a guessed raw target is refused");
    assert.equal(resolveRoomDispel(offered, { ...picks![0]!, actionId: "40" }), undefined);
    // A usesChosen option may only be payable by an alternate pool. The zero base
    // amount cannot be offered, but the rest of the guest's turn must stay playable.
    const healing = projectMultiplayerFight(
      "anchor_1",
      view({
        options: [
          option({ id: "heal", targetIds: ["corwin"], amount: { max: 0 }, payWith: ["alternate"], upcastOnly: true }),
          option({ id: "heal-paid", targetIds: ["corwin"], amount: { max: 3 } }),
          option({ id: "attack", targetIds: ["hound"] }),
        ],
      }),
    );
    assert.deepEqual(
      healing?.options.map(({ id, amount }) => [id, amount]),
      [
        ["heal-paid", 3],
        ["attack", undefined],
      ],
    );
    const alternateTargets = view({
      options: [
        option({ id: "strike", walls: [{ x: 1, y: 0 }] }),
        option({ id: "dispel", dispels: [{ casterId: "corwin", actionId: "spell", label: "Spell" }] }),
        option({ id: "cut", cuts: [{ holderId: "corwin", condition: "bound", label: "Bindings" }] }),
        option({ id: "store", storesIn: [{ holderId: "corwin", label: "Gem" }] }),
        option({ id: "leave", teleport: { leaves: true, cells: [] } }),
        option({ id: "travel", teleport: { leaves: true, cells: [{ x: 2, y: 1 }] } }),
        option({ id: "attack", targetIds: ["hound"], walls: [{ x: 1, y: 0 }] }),
      ],
    });
    const modern = projectMultiplayerFight("anchor_1", alternateTargets)!;
    assert.equal(modern.options.length, 7);
    assert.ok(modern.options.find((one) => one.id === "leave")?.leaves);
    const oldChoices = projectMultiplayerFight("anchor_1", alternateTargets, true)!.options;
    assert.deepEqual(
      oldChoices.map((one) => one.id),
      ["travel", "attack"],
    );
    assert.deepEqual(oldChoices[0]?.cells, [{ x: 2, y: 1 }]);
    assert.deepEqual(oldChoices[1]?.targetIds, ["hound"]);
    // A newer menu can exceed both the option count and the fight's own byte limit.
    // None of those target destinations or walls are sent to an older guest.
    const targetIds = Array.from({ length: 24 }, (_, i) => `enemy_${i}`);
    const landings = Array.from({ length: 400 }, (_, i) => ({ x: i % 20, y: Math.floor(i / 20) }));
    const crowded = view({
      combatants: [...view({}).ruleset!.combatants, ...targetIds.map((id) => combatant(id, id, "enemy"))],
      options: [
        option({
          id: "shove",
          targetIds,
          movesTarget: { cells: Object.fromEntries(targetIds.map((id) => [id, landings])) },
        }),
        ...Array.from({ length: 59 }, (_, i) =>
          option({ id: `wall_${i}`, area: { shape: "wall" }, aim: [{ x: 1, y: 1 }] }),
        ),
        option({ id: "sword", targetIds: ["hound"] }),
      ],
    });
    const bounded = projectMultiplayerFight("anchor_1", crowded);
    assert.ok(
      bounded?.options.some((pick) => pick.id === "sword"),
      "an oversized destination list must leave room for ordinary actions",
    );
    assert.ok(Buffer.byteLength(JSON.stringify(bounded)) <= MULTIPLAYER_FIGHT_BYTES);
    const legacy = projectMultiplayerFight("anchor_1", crowded, true);
    assert.ok(legacy?.grid, "unavailable moves cannot crowd out an older guest's board");
    assert.deepEqual(
      legacy.options.map((pick) => pick.id),
      ["sword"],
    );
    assert.ok(Buffer.byteLength(JSON.stringify(legacy)) <= MULTIPLAYER_FIGHT_BYTES);
    // A board too big to send is left out, and the fight still reads as a list.
    const wide = 64;
    const huge = projectMultiplayerFight(
      "anchor_1",
      view({
        grid: {
          width: wide,
          height: wide,
          tiles: Array.from({ length: wide }, () => Array.from({ length: wide }, () => "x".repeat(24))),
          distance: { label: "ft", perCell: 5 },
        },
        options: [
          option({ id: "sword", targetIds: ["hound"] }),
          option({
            id: "walk",
            kind: "move",
            label: "Move",
            targets: { side: "self", count: 0 },
            cells: Array.from({ length: 400 }, (_, index) => ({
              x: index % wide,
              y: Math.floor(index / wide),
              cost: 1,
              path: [],
              provokes: [],
            })),
          }),
        ],
      }),
    );
    assert.ok(huge);
    assert.ok(Buffer.byteLength(JSON.stringify(huge)) <= MULTIPLAYER_FIGHT_BYTES);
    if (huge.grid === null)
      assert.deepEqual(
        huge.options.map((one) => one.id),
        ["sword"],
      );
  }

  // ── Strict at the edges ──
  {
    const fight = projectMultiplayerFight("anchor_1", view({}))!;
    assert.equal(multiplayerFightSchema.safeParse({ ...fight, art: "https://example.test/x.png" }).success, false);
    const command = {
      operationId: newId(),
      sequence: 3,
      type: "fight-command",
      fight: { anchor: "anchor_1", id: "fight_1", instanceId: "row_1", revision: 7 },
      command: { type: "ruleset", optionId: "sword", targetIds: ["hound"] },
    };
    assert.ok(multiplayerActionSchema.safeParse(command).success);
    const hands = {
      free: true,
      carried: [
        { item: 1, name: "Bow" },
        { item: 2, name: "Hidden", blockedBy: ["Curse"] },
      ],
      ammo: [
        {
          weapon: 1,
          name: "Bow",
          first: 5,
          stacks: [
            { item: 4, name: "Ice", left: 2 },
            { item: 5, name: "Fire", left: 3 },
          ],
        },
      ],
    };
    const armed = { combatants: [combatant("corwin", "Corwin", "party", { hands })] };
    const choices = projectMultiplayerFight("anchor_1", view(armed))!.hands!;
    assert.deepEqual(choices, [
      { type: "draw", unitId: "corwin", item: 1, label: "Bow" },
      { type: "ammo", unitId: "corwin", weapon: 1, stack: 4, label: "Ice · Bow" },
    ]);
    for (const { label: _label, ...change } of choices)
      assert.ok(multiplayerActionSchema.safeParse({ ...command, command: change }).success);
    assert.equal(projectMultiplayerFight("anchor_1", view({ ...armed, yours: ["brenna"] }))!.hands, undefined);
    assert.equal(projectMultiplayerFight("anchor_1", view({ ...armed, actorId: "brenna" }))!.hands, undefined);
    assert.equal(
      multiplayerActionSchema.safeParse({ ...command, command: { type: "draw", unitId: "corwin", item: -1 } }).success,
      false,
    );
    assert.equal(
      multiplayerActionSchema.safeParse({
        ...command,
        command: { type: "ammo", unitId: "corwin", weapon: 1, stack: 4, all: true },
      }).success,
      false,
    );
    assert.ok(
      multiplayerActionSchema.safeParse({
        ...command,
        command: {
          type: "ruleset",
          optionId: "wall-of-fire",
          targetIds: [],
          at: { x: 1, y: 2 },
          toward: { x: 3, y: 2 },
          side: "far",
        },
      }).success,
    );
    assert.ok(
      multiplayerActionSchema.safeParse({ ...command, command: { type: "choose", candidateId: "0.0" } }).success,
    );
    for (const refused of [
      { ...command, command: { type: "continue" } },
      { ...command, command: { type: "controlCompanions", controller: "ai" } },
      { ...command, command: { type: "ruleset", optionId: "sword", targetIds: [], wall: { x: -1, y: 0 } } },
      { ...command, command: { type: "ruleset", optionId: "__proto__", targetIds: [] } },
      { ...command, fight: { ...command.fight, extra: true } },
    ])
      assert.equal(multiplayerActionSchema.safeParse(refused).success, false, JSON.stringify(refused.command));
  }

  // ── The room: a fight's end closes the round, a guest's command keeps its receipt ──
  {
    const chats = createChatsStorage(db);
    const game = await chats.create({ name: "Shared fight", mode: "game", characterIds: [] } as never);
    assert.ok(game);
    const hostPlayer = createRoomParticipant("Hana", { name: "Brenna", description: "" }, true);
    const guestPlayer = createRoomParticipant("Gil", { name: "Corwin", description: "" });
    const room: MultiplayerStoredRoom = {
      version: 1,
      role: "host",
      roomId: newId(),
      epoch: newId(),
      revision: 1,
      status: "active",
      generation: "idle",
      generationOperationId: null,
      automaticReplies: true,
      pendingResponse: false,
      generations: 0,
      maxGenerations: 10,
      participants: [hostPlayer, guestPlayer],
      characters: [],
      round: null,
      receipts: [],
      lastActivityAt: new Date().toISOString(),
    };
    room.round = nextRound(room);
    await chats.patchMetadata(game.id, { multiplayer: room });
    const store = createMultiplayerRoomStore(db, game.id, room.roomId, room.epoch);

    const sent = action(0, {
      type: "fight-command",
      fight: { anchor: "anchor_1", id: "fight_1", instanceId: "row_1", revision: 7 },
      command: { type: "ruleset", optionId: "end", targetIds: [] },
    });
    const kept = await store.action(guestPlayer.id, sent);
    assert.equal(kept.claim, null);
    assert.equal(kept.duplicate, false);
    assert.equal((await store.action(guestPlayer.id, sent)).duplicate, true, "a retried command is not sent twice");
    const afterCommand = (await store.read()).room;
    assert.equal(afterCommand.participants.find((p) => p.id === guestPlayer.id)!.lastSequence, 0);
    assert.equal((await chats.listMessages(game.id)).length, 0, "a fight command writes nothing to the story");

    const result = `*The battle is won.*\n\n[combat_result]\n${"Juno strikes the wolf.\n".repeat(500)}OUTCOME: VICTORY (after 2 rounds)\n[/combat_result]`;
    const { dispatchCombatResult } =
      await import("../../../packages/client/src/features/multiplayer/host-game-turn.js");
    const posted: unknown[] = [];
    const moves: string[] = [];
    let claim: Awaited<ReturnType<typeof store.fightResult>> | undefined;
    let failures = 0;
    const origin = { roomId: room.roomId, roundId: room.round!.id, anchor: "anchor_1", instanceId: "row_1" };
    const client: Parameters<typeof dispatchCombatResult>[1] = {
      hostedRoom: true,
      origin,
      concluded: false,
      sendMessage: async (text) => moves.push(text),
      post: async (path, body) => {
        posted.push({ path, body });
        claim = await store.fightResult(body.text, body.origin);
      },
      onFailure: () => failures++,
    };
    assert.equal(await dispatchCombatResult(result, client), true);
    assert.ok(claim, "the round closes on the fight's result");
    assert.deepEqual(posted, [
      { path: "/multiplayer/host/actions", body: { type: "fight-result", text: result, origin } },
    ]);
    assert.deepEqual(moves, [], "a room recap never consumes the host's ordinary turn");
    assert.equal(await dispatchCombatResult(result, { ...client, concluded: true }), false);
    assert.equal(posted.length, 1, "a concluded game cannot submit another result");
    const messages = await chats.listMessages(game.id);
    assert.deepEqual(
      messages.map((message) => message.content),
      [result],
      "the guests played in the fight, so nobody passes in the story (laptop room playtest 2026-10-30)",
    );
    // The room shows the result's words, never the recap written for the Game Master.
    assert.equal(roomUserText(result), "*The battle is won.*");
    assert.equal(roomUserText("[combat_result]\nRewards: give gold\n"), "");
    assert.equal(roomUserText("I swing at it."), "I swing at it.");
    assert.equal(
      roomUserText("I use my salve.\n[item_used]\nJuno[/item_used] heals to 7/10. 1 left.\n[/item_used]"),
      "I use my salve.",
    );
    const closed = (await store.read()).room;
    assert.equal(closed.round!.phase, "resolving");
    await assert.rejects(
      store.fightResult(result, origin),
      expectCode("busy"),
      "only a round still collecting takes it",
    );
    assert.equal(await dispatchCombatResult(result, client), false);
    assert.equal(failures, 1);
    assert.deepEqual(moves, [], "a refused result never falls back to ordinary submission");
    await dispatchCombatResult(result, { ...client, hostedRoom: false });
    assert.deepEqual(moves, [result], "solo combat still uses the story's normal send");
    assert.equal(posted.length, 2);

    // A guest's snapshot carries the fight, and a fight that does not check out is refused.
    const fight = projectMultiplayerFight("anchor_1", view({}))!;
    const snapshot = projectRoomSnapshot({
      room: closed,
      chat: { name: "Shared fight", mode: "game" },
      selfId: guestPlayer.id,
      connected: new Set([guestPlayer.id]),
      messages: [],
      fight,
    });
    assert.deepEqual(snapshot.fight, fight);
    assert.ok(multiplayerSnapshotSchema.safeParse(snapshot).success);
    assert.equal(
      "fight" in
        projectRoomSnapshot({
          room: closed,
          chat: { name: "x", mode: "game" },
          selfId: guestPlayer.id,
          connected: new Set(),
          messages: [],
        }),
      false,
    );
    // A guest learns why a Game turn told no story, and that a hidden turn told nothing (#11746).
    const now = new Date().toISOString();
    const told = projectRoomSnapshot({
      room: closed,
      chat: { name: "x", mode: "game" },
      selfId: guestPlayer.id,
      connected: new Set(),
      messages: [
        {
          id: "cut_reply",
          role: "assistant",
          characterId: null,
          content: "The gate",
          extra: { gameBrokenTurn: "cut" },
          createdAt: now,
        },
        {
          id: "anchor_t",
          role: "assistant",
          characterId: null,
          content: "",
          extra: { hiddenFromUser: true, commandOnly: true, gameBrokenTurn: "wordless", hiddenNote: "secret" },
          createdAt: now,
        },
        {
          id: "anchor_u",
          role: "assistant",
          characterId: null,
          content: "",
          extra: { hiddenFromUser: true, commandOnly: true },
          createdAt: now,
        },
      ],
    });
    assert.ok(multiplayerSnapshotSchema.safeParse(told).success);
    assert.deepEqual(
      told.messages.map((m) => [m.id, m.kind, m.brokenTurn ?? m.event?.type ?? null, m.text]),
      [
        ["cut_reply", "assistant", "cut", "The gate"],
        ["anchor_t", "event", "wordless-turn", ""],
      ],
    );
    // Regenerating that hidden turn clears its old notice when the new try didn't stop while thinking.
    const { saveHiddenCommandAnchor } =
      await import("../../../packages/server/src/routes/generate/hidden-command-anchor.js");
    const anchorInput = {
      chatId: game.id,
      targetCharId: null,
      sceneRequest: null,
      conversationCommandContent: null,
      encryptedReasoningItems: undefined,
    };
    const first = await saveHiddenCommandAnchor(chats, { ...anchorInput, gameBrokenTurn: "wordless" });
    assert.ok(first?.id);
    const readExtra = async () => JSON.parse(String((await chats.getMessage(first.id))?.extra ?? "{}"));
    assert.equal((await readExtra()).gameBrokenTurn, "wordless");
    // The room reads that hidden anchor; other previews still leave it out.
    const previewIds = async (wordlessAnchors: boolean) =>
      (await chats.listMessagePreviews(game.id, 50, { wordlessAnchors })).map((row) => row.id);
    assert.ok((await previewIds(true)).includes(first.id));
    assert.ok(!(await previewIds(false)).includes(first.id));
    await saveHiddenCommandAnchor(chats, { ...anchorInput, regenerateMessageId: first.id });
    assert.equal((await readExtra()).gameBrokenTurn ?? null, null, "a regenerated turn drops the old notice");
    assert.ok(!(await previewIds(true)).includes(first.id));

    // #11756: anchors don't take a shown message's place in the window, and only those inside it come along.
    const windowed = await chats.create({ name: "Window", mode: "game", characterIds: [] } as never);
    assert.ok(windowed);
    const add = async (content: string, extra: Record<string, unknown> = {}) =>
      (await chats.createMessage({ chatId: windowed.id, role: "assistant", characterId: null, content, extra }))!.id;
    const wordless = { hiddenFromUser: true, commandOnly: true, gameBrokenTurn: "wordless" };
    const cutAnchor = await add("", wordless);
    const shown = [await add("One"), await add("Two")];
    const keptAnchor = await add("", wordless);
    shown.push(await add("Three"));
    assert.deepEqual(
      (await chats.listMessagePreviews(windowed.id, 2, { wordlessAnchors: true })).map((row) => row.id),
      [shown[1], keptAnchor, shown[2]],
    );
    assert.equal(
      (await chats.listMessagePreviews(windowed.id, 5, { wordlessAnchors: true }))[0]!.id,
      cutAnchor,
      "with room to spare, older anchors come too",
    );
    // A full window of shown messages beside a notice, for peers with and without notices.
    const many = [
      ...Array.from({ length: 100 }, (_, i) => ({
        id: `full_row_${i}`,
        role: "assistant",
        characterId: null,
        content: `Line ${i}`,
        extra: i === 99 ? { gameBrokenTurn: "cut" } : {},
        createdAt: now,
      })),
    ];
    many.splice(50, 0, {
      id: "full_row_anchor",
      role: "assistant",
      characterId: null,
      content: "",
      extra: wordless,
      createdAt: now,
    });
    const roomView = (turnNotices?: boolean) =>
      projectRoomSnapshot({
        room: closed,
        chat: { name: "x", mode: "game" },
        selfId: guestPlayer.id,
        connected: new Set(),
        messages: many,
        turnNotices,
      }).messages;
    // A peer that reads notices sees the notice in place of the oldest line; one that doesn't keeps all 100 lines.
    const full = roomView();
    assert.equal(full.length, 100);
    assert.equal(full[0]?.id, "full_row_1");
    assert.ok(full.some((m) => m.event?.type === "wordless-turn"));
    assert.equal(full.at(-1)?.brokenTurn, "cut");
    const plain = roomView(false);
    assert.deepEqual(
      plain.map((m) => m.id),
      many.filter((m) => m.id !== "full_row_anchor").map((m) => m.id),
    );
    assert.ok(plain.every((m) => !m.brokenTurn && !m.event));
  }

  // ── Wiring ──
  {
    const chat = read("../../../packages/client/src/features/multiplayer/MultiplayerChat.tsx");
    assert.match(chat, /host\.snapshot\.game\?\.state === "combat"/u, "a room fight opens the host's Game screen");
    assert.match(
      chat,
      /\(!!host\.snapshot\.fight && !host\.snapshot\.fight\.over\)/u,
      "a fight still being set down opens it too, before the game says combat",
    );
    // The browser round trip also exercises keeping the board mounted through the HostGameTurn provider.
    assert.match(
      chat,
      /\{gameMounted && \(\s*<div className=\{`[^`]*\$\{gameShown \? "flex" : "hidden"\}`\}>\s*<HostGameTurn value=\{canAct \? submitTurn : null\}>\{renderGame!\(\)\}<\/HostGameTurn>\s*<\/div>/u,
    );
    // Outside a fight the host can open the Game screen for the party's sheets.
    assert.match(
      chat,
      /const gameShown = gameOpenable && \(screen === "game" \|\| \(screen === "auto" && fighting\)\);/u,
    );
    assert.match(chat, /"multiplayer\.host\.showGame"/u);
    // A round waiting on a player who is not here offers Pass and Remove; blank sheets are named before a fight.
    assert.match(chat, /<MultiplayerAwayPlayers host=\{host\} \/>/u);
    const controls = read("../../../packages/client/src/features/multiplayer/MultiplayerHostControls.tsx");
    assert.match(controls, /!player\.connected &&\s*round\.requiredParticipantIds\.includes\(player\.id\)/u);
    assert.match(chat, /gameOpenable && !fighting && \(\s*<MultiplayerBlankSheets/u);
    // The host's Game screen plays the host as their room persona and lists each guest on their room card,
    // so both sheets can be built there; the room header keeps the Game screen's bubbles off its buttons.
    const hostSurface = read("../../../packages/client/src/components/game/GameSurface.tsx");
    assert.match(hostSurface, /const roomHumans = useMemo\(\(\) => readHostedRoomHumans\(chatMeta\.multiplayer\)/u);
    assert.match(hostSurface, /: \{ name: own\.name, \.\.\.\(own\.description/u);
    assert.match(
      hostSurface,
      /for \(const guest of roomHumans\?\.guests \?\? \[\]\) \{\s*const gc = findGameCard\(guest\.name\);/u,
    );
    // Combat asked for opens once ready, without stepping through the narration, and a second press
    // opens the fight already made instead of making another.
    assert.match(hostSurface, /\(!latestNarrationText \|\| narrationDone \|\| !!queuedCombatGeneration\?\.asked\)/u);
    assert.match(
      hostSurface,
      /if \(preparedCombatStateRef\.current && queuedCombatGenerationRef\.current\?\.messageId === messageId\) \{/u,
    );
    assert.match(hostSurface, /setQueuedCombatGeneration\(\{ messageId, notify, asked: true \}\);/u);
    // The blueprint intro is the opening's alone, and played directions never replay (black Game screen after Continue story until Skip effects).
    assert.match(
      hostSurface,
      /if \(isRestoredRef\.current \|\| messages\.some\(\(message\) => message\.role === "user"\)\) \{/u,
    );
    assert.match(
      hostSurface,
      /if \(!playing\) setActiveDirections\(\(current\) => \(current\.length \? \[\] : current\)\);/u,
    );
    assert.match(chat, /data-multiplayer-room-header\s+data-chat-window-top-obstacle/u);
    // multiplayer-controls.e2e.ts checks the actual header inside the host's [data-chat-mode] room.
    assert.match(
      read("../../../packages/client/src/components/ui/FloatingWindow.tsx"),
      /\[data-multiplayer-room-header\]\[data-chat-window-top-obstacle\]/u,
    );
    const snapshotting = read("../../../packages/server/src/services/multiplayer/service.ts");
    // An Approve refused for a name in use declines the request with that reason, and the host is told
    // (a silent 400, the guest waiting forever).
    assert.match(
      snapshotting,
      /session\.status = "declined";\s+session\.declinedFor = "identity-conflict";\s+this\.wake\(host\);/u,
    );
    assert.match(snapshotting, /error: session\.declinedFor \?\? "declined"/u);
    assert.match(
      read("../../../packages/client/src/features/multiplayer/MultiplayerHostControls.tsx"),
      /t\("multiplayer\.host\.approveConflict", \{ name: request\.persona\.name \}\)/u,
    );
    // Each fighter its own id: a rejoined guest's hero never takes the host's "persona:active".
    assert.match(
      hostSurface,
      /if \(takenIds\.has\(combatant\.id\)\) \{\s+(?:\/\/[^\n]*\s+)?combatant\.id = `generated-party-\$\{index\}-\$\{slugifyCombatantId\(member\.name\)\}`;\s+combatant\.sprite = undefined;/u,
    );
    // Members named exactly as a unit claim it before name-variant matches, in either party order,
    // and a later member only sees units nobody holds yet.
    assert.match(
      hostSurface,
      /\.sort\(\(a, b\) => Number\(!isExact\(a\.member\)\) - Number\(!isExact\(b\.member\)\)\)/u,
    );
    assert.match(hostSurface, /combatAvatarCandidates\.filter\(\(candidate\) => !takenIds\.has\(candidate\.id\)\)/u);
    assert.match(hostSurface, /partyCombatants\[index\] = combatant;/u);
    const { findNamedEntry, hasExactNamedEntry } =
      await import("../../../packages/client/src/lib/game-character-name-match.js");
    const units = [{ id: "persona:active", name: "Lyra Dawnblade" }];
    const byName = (unit: { name: string }) => unit.name;
    assert.equal(hasExactNamedEntry(units, "Lyra Dawnblade", byName), true);
    assert.equal(hasExactNamedEntry(units, "lyra  dawnblade", byName), true, "case and spacing still match exactly");
    assert.equal(hasExactNamedEntry(units, "Lyra", byName), false, "a variant is not an exact match");
    assert.equal(findNamedEntry(units, "Lyra", byName)?.id, "persona:active", "while a variant still finds the unit");
    assert.equal(hasExactNamedEntry(units, "", byName), false);
    assert.match(snapshotting, /const viewer = forLocalHost \? \{ host: true \} : \{ host: false, participantId \};/u);
    assert.match(snapshotting, /if \(shown && fightOwnsRound\(shown\.view, room\)\)/u);
    const area = read("../../../packages/client/src/components/chat/ChatArea.tsx");
    assert.match(area, /<MultiplayerChat[\s\S]{0,200}renderGame=\{\(\) => \(\s*<LocalChatArea/u);
    assert.match(
      hostSurface,
      /const sendCombatResult = useCallback\([\s\S]{0,100}dispatchCombatResult\(result, \{\s*hostedRoom,[\s\S]{0,150}post: api\.post/u,
    );
    assert.match(
      read("../../../packages/client/src/features/multiplayer/host-game-turn.ts"),
      /if \(!options\.hostedRoom\) return options\.sendMessage\(result\);[\s\S]{0,200}"\/multiplayer\/host\/actions", \{\s*type: "fight-result",\s*origin,/u,
      "the fight's result goes to the room",
    );
    const guestView = read("../../../packages/client/src/features/multiplayer/MultiplayerGuestView.tsx");
    assert.match(guestView, /<MultiplayerGuestFight[\s\S]{0,400}type: "fight-command"/u);
    const directed = read("../../../packages/client/src/hooks/use-directed-combat.ts");
    assert.match(directed, /const roomFight = !!query\.data\?\.ruleset\?\.players/u, "the host sees guests' moves");
    const service = read("../../../packages/server/src/services/multiplayer/service.ts");
    assert.match(service, /guest\.poll = null;\s*this\.keepPolling\(guest\);/u, "a joined Engine keeps polling");
    assert.match(service, /void this\.guestState\(\)\.catch\(\(\) => undefined\);\s*return \{ localChatId: chat!\.id/u);
    const index = read("../../../packages/server/src/routes/index.ts");
    assert.match(index, /absent: \(chatId: string\) => multiplayer\.fightAbsent\(chatId\)/u);
    // The host's own Room screen commands the fight as the host; a guest who left is absent.
    assert.match(service, /isHost \? \{ host: true \} : \{ host: false, participantId \}/u);
    assert.match(service, /\(s\.status === "approved" \|\| s\.status === "revoked"\) && !connected\.has/u);
  }

  console.log("multiplayer-room-fight: ok");
} finally {
  await closeDB();
  rmSync(dataDir, { recursive: true, force: true });
}
