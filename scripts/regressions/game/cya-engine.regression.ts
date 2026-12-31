// Choose Your Action: the loop alone, on a tiny provider with rules of its own (a duel on d6, with a dodge and a lamp).
import assert from "node:assert/strict";
import {
  commandCya,
  createCyaState,
  cyaExtraTurn,
  cyaFoesOf,
  cyaIn,
  cyaMenu,
  cyaRecapLines,
  cyaTakeOut,
  cyaUseOpening,
  cyaView,
  startCya,
  type CyaContext,
  type CyaProvider,
  type CyaState,
  type CyaUnit,
} from "../../../packages/shared/src/index.js";
import { runNamedCases } from "../fixtures/named-cases.js";

const hp = (unit: CyaUnit) => unit.meters[0]!;
const hurt = (ctx: CyaContext, unit: CyaUnit, by: number) => {
  hp(unit).value = Math.max(0, hp(unit).value - by);
  if (hp(unit).value === 0) cyaTakeOut(ctx, unit, "down");
};
const duel: CyaProvider = {
  id: "duel",
  order: ({ state }) => state.units.map((unit) => unit.id),
  begin: (_, unit) => (unit.name === "Slow" ? null : { main: 1, bonus: unit.name === "Ada" ? 1 : 0 }),
  actions: ({ state }, unit) => {
    const foes = cyaFoesOf(state, unit).map((foe) => foe.id);
    return [
      {
        id: "hit",
        label: "Hit",
        group: "attack",
        uses: "main",
        targets: { ids: foes, min: 1, max: 1 },
        extras: [{ id: "hard", label: "Hard" }],
      },
      {
        id: "sweep",
        label: "Sweep",
        group: "attack",
        uses: "main",
        targets: { ids: foes, min: foes.length, max: foes.length },
      },
      { id: "again", label: "Again", group: "act", uses: "bonus" },
      { id: "name", label: "Name it", group: "act", uses: "main", words: "required" },
      ...state.openings
        .filter((opening) => !opening.hidden)
        .map((opening) => ({
          id: `use:${opening.id}`,
          label: opening.label,
          group: "opening" as const,
          uses: "main" as const,
          targets: { ids: foes, min: 1, max: 1 },
        })),
      { id: "locked", label: "Locked", group: "act", uses: "main", off: "Not today" },
    ];
  },
  choose: (_, __, actions) => {
    const hit = actions.find((action) => action.id === "hit");
    return hit ? { action: "hit", targets: [hit.targets!.ids[0]!] } : null;
  },
  act: (ctx, unit, action, pick) => {
    if (action.id === "again") return cyaExtraTurn(ctx.state, unit.id);
    if (action.id === "name") return ctx.log({ actor: unit.id, text: pick.words! });
    if (action.id.startsWith("use:")) {
      cyaUseOpening(ctx.state, action.id.slice(4), unit.side);
      return hurt(ctx, ctx.unit(pick.targets![0]!)!, 5);
    }
    if (action.id === "sweep") return pick.targets!.forEach((id) => hurt(ctx, ctx.unit(id)!, 1));
    ctx.ask({
      unit: pick.targets![0]!,
      kind: "answer",
      options: [
        { id: "dodge", label: "Dodge" },
        { id: "take", label: "Take it" },
      ],
      memo: { by: unit.id, hard: pick.extras!.includes("hard") },
    });
  },
  answer: (ctx, asking, option) => {
    const target = ctx.unit(asking.unit)!;
    const face = ctx.roll(6);
    if (option.id === "take" || face > 3) hurt(ctx, target, asking.memo!.hard ? 4 : 2);
  },
  decide: () => "take",
};
const unit = (id: string, name: string, side: CyaUnit["side"], health: number): CyaUnit => ({
  id,
  name,
  side,
  run: side === "party" ? "player" : "auto",
  meters: [{ id: "hp", label: "HP", value: health, max: health, shape: "bar", tone: "good" }],
  marks: [],
  data: { secret: true },
});
const fresh = (seed = 7) =>
  createCyaState({
    id: "f",
    provider: "duel",
    seed,
    units: [
      unit("a", "Ada", "party", 10),
      unit("s", "Slow", "party", 6),
      unit("x", "Rat", "foe", 6),
      unit("y", "Cat", "foe", 6),
    ],
    openings: [
      { id: "lamp", kind: "drop", label: "Lamp", uses: 1 },
      { id: "secret", kind: "weak", label: "Weak knee", on: "x", hidden: true },
    ],
  });
const go = (state: CyaState, command: Parameters<typeof commandCya>[2]) => {
  const done = commandCya(duel, state, command);
  assert.ok(done.ok, JSON.stringify(done));
  return done.state;
};
const refuse = (state: CyaState, command: Parameters<typeof commandCya>[2], reason: string) =>
  assert.deepEqual(commandCya(duel, state, command), { ok: false, reason });

const first = startCya(duel, fresh());
await runNamedCases([
  {
    name: "it stops at the player's first turn and hides what is hidden",
    run: () => {
      // It stops at the player's first turn, and the screen sees neither the provider's notes nor what is hidden.
      assert.equal(first.turn?.unit, "a");
      const seen = cyaView(duel, first);
      assert.doesNotMatch(JSON.stringify(seen), /secret|Weak knee/u);
      assert.deepEqual(seen.coming, ["s", "x", "y"]);
      assert.deepEqual(first.drawn, 0, "looking at a menu throws nothing");
    },
  },
  {
    name: "what cannot be played is refused and changes nothing",
    run: () => {
      // What cannot be played is refused and changes nothing.
      const before = JSON.stringify(first);
      refuse(first, { type: "act", unit: "x", action: "hit" }, "not-their-turn");
      refuse(first, { type: "act", unit: "a", action: "hit" }, "wrong-target");
      refuse(first, { type: "act", unit: "a", action: "hit", targets: ["s"] }, "wrong-target");
      refuse(first, { type: "act", unit: "a", action: "hit", targets: ["x"], extras: ["soft"] }, "wrong-extra");
      refuse(first, { type: "act", unit: "a", action: "name", words: " " }, "no-words");
      refuse(first, { type: "act", unit: "a", action: "locked" }, "off");
      refuse(first, { type: "act", unit: "a", action: "fly" }, "not-offered");
      refuse(first, { type: "answer", asking: 1, option: "dodge" }, "not-asked");
      assert.equal(JSON.stringify(first), before);
    },
  },
  {
    name: "a hit, its answer, an extra turn and the same seed twice",
    run: () => {
      // A hit: the foe answers by itself, the bonus action is still open, then the slow one is passed over, and the foes'
      // blows wait for the player's answer.
      const hit = go(first, { type: "act", unit: "a", action: "hit", targets: ["x"], extras: ["hard"] });
      assert.equal(hp(hit.units[2]!).value, 2);
      assert.deepEqual([hit.turn?.unit, hit.turn?.main, hit.turn?.bonus], ["a", 0, 1]);
      assert.deepEqual(
        cyaMenu(duel, hit).map((action) => action.id),
        ["again"],
        "only what the turn still pays for",
      );
      const again = go(hit, { type: "act", unit: "a", action: "again" });
      assert.deepEqual([again.turn?.unit, again.turn?.main], ["a", 1], "and a turn out of order comes at once");
      const passed = go(again, { type: "pass", unit: "a" });
      assert.deepEqual([passed.asking?.unit, passed.asking?.kind, passed.turn?.unit], ["a", "answer", "x"]);
      assert.equal(cyaView(duel, passed).asking && "memo" in cyaView(duel, passed).asking!, false);
      refuse(passed, { type: "pass", unit: "a" }, "waiting");
      const dodged = go(passed, { type: "answer", asking: passed.asking!.id, option: "dodge" });
      assert.equal(dodged.asking?.unit, "a", "the cat is next");
      assert.notEqual(dodged.asking!.id, passed.asking!.id);

      // The same seed falls the same way.
      assert.deepEqual(go(passed, { type: "answer", asking: passed.asking!.id, option: "dodge" }), dodged);
    },
  },
  {
    name: "an opening is gone once it is used or its fighter is out",
    run: () => {
      // An opening is gone once it is used, and one on a fighter leaves with them.
      const lamp = go(first, { type: "act", unit: "a", action: "use:lamp", targets: ["x"] });
      assert.deepEqual(
        lamp.openings.map((opening) => opening.id),
        ["secret"],
      );
      const swept = go(go(lamp, { type: "act", unit: "a", action: "again" }), {
        type: "act",
        unit: "a",
        action: "sweep",
      });
      assert.equal(swept.units[2]!.out, "down");
      assert.deepEqual(swept.openings, []);
      assert.equal(hp(swept.units[3]!).value, 5, "a sweep needs nobody named: it is everybody");
    },
  },
  {
    name: "everybody left to themselves plays it to its end",
    run: () => {
      // Everybody left to themselves plays it to its end.
      let auto = startCya(duel, fresh(3));
      auto = go(auto, { type: "run", unit: "s", run: "auto" });
      auto = go(auto, { type: "run", unit: "a", run: "auto" });
      assert.ok(auto.outcome, "over");
      assert.equal(auto.outcome!.kind === "won", cyaIn(auto, "foe").length === 0);
      refuse(auto, { type: "pass", unit: "a" }, "over");
      assert.deepEqual(JSON.parse(JSON.stringify(auto)), auto, "and it is all JSON");
    },
  },
  {
    name: "the player decides for a companion once their own is out",
    run: () => {
      // Whoever the player played is out of it, and a companion is not: the player decides for them from there on, and what the
      // Game Master is told says who did what, and since when somebody took no part.
      const left = fresh(3);
      left.units[1]!.name = "Bo";
      left.units[1]!.run = "auto";
      left.units[2]!.meters[0]!.value = left.units[2]!.meters[0]!.max = 30;
      const leaving: CyaProvider = {
        ...duel,
        actions: (ctx, one) => [
          ...duel.actions(ctx, one),
          { id: "leave", label: "Leave", group: "leave", uses: "main" },
        ],
        act: (ctx, one, action, pick) =>
          action.id === "leave" ? cyaTakeOut(ctx, one, "fled") : duel.act(ctx, one, action, pick),
      };
      const step = (state: CyaState, command: Parameters<typeof commandCya>[2]) => {
        const done = commandCya(leaving, state, command);
        assert.ok(done.ok, JSON.stringify(done));
        return done.state;
      };
      let state = startCya(leaving, left);
      state = step(state, { type: "act", unit: "a", action: "leave" });
      assert.equal(state.turn?.unit, "s", "the companion waits for the player");
      assert.equal(state.units[1]!.run, "player");
      assert.equal(state.log.filter((entry) => entry.code === "hand_over").length, 1);
      while (state.round < 3 && !state.outcome)
        state = step(
          state,
          state.asking
            ? { type: "answer", asking: state.asking.id, option: "dodge" }
            : { type: "act", unit: "s", action: "hit", targets: ["x"] },
        );
      const told = cyaRecapLines(state).join("\n");
      assert.match(told, /Ada: got away in round 1 of 3, and did nothing in it after that/u);
    },
  },
  {
    name: "a deed is told by its last throw",
    run: () => {
      // ── A deed is told by its last throw: a point spent on it, or against it, turns the first one round ──
      const roll = (who: string, good: boolean, result: string) => ({
        who,
        good,
        result,
        label: "Fight",
        dice: "4dF",
        faces: [0],
        total: 1,
      });
      const unit = (id: string, side: "party" | "foe", name: string) =>
        ({ id, side, name, meters: [], marks: [], run: "auto" }) as unknown as CyaUnit;
      const log = [
        { actor: "a", target: "x", code: "does", values: { action: "Strike" }, rolls: [] },
        { actor: "a", code: "invokes", rolls: [roll("a", false, "Failure")] },
        { actor: "a", code: "spends", rolls: [roll("a", true, "Success with Style")] },
        { actor: "x", target: "a", code: "does", values: { action: "Stab" }, rolls: [] },
        { actor: "x", code: "foes_spend", rolls: [roll("x", true, "Success")] },
        { actor: "a", code: "spends", rolls: [roll("a", true, "Success")] },
        // A tie is neither good nor bad, and a point spent on the answer still turns it.
        { actor: "x", target: "a", code: "does", values: { action: "Pin" }, rolls: [] },
        { actor: "x", code: "rolls", rolls: [{ ...roll("x", true, "Tie"), good: undefined }] },
        { actor: "a", code: "spends", rolls: [roll("a", true, "Success")] },
        // The player's own words come with how the deed went, never as something that simply happened.
        { actor: "a", code: "does_so", values: { action: "Create", words: "Snared by a scarf" }, rolls: [] },
        { actor: "a", code: "rolls", rolls: [roll("a", false, "Failure")] },
        ...Array.from({ length: 20 }, () => ({ actor: "x", code: "does", values: { action: "Move" }, rolls: [] })),
      ].map((entry, at) => ({ ...entry, id: at + 1, round: 1 }));
      const told = cyaRecapLines({
        round: 1,
        units: [unit("a", "party", "Ada"), unit("x", "foe", "Thug")],
        log,
      } as unknown as CyaState).join("\n");
      assert.match(told, /Ada to Thug: Strike \(Success with Style\)/u);
      assert.match(told, /Thug to Ada: Stab \(turned aside after all\)/u);
      assert.match(told, /Thug to Ada: Pin \(turned aside after all\)/u);
      assert.match(told, /Ada: Create, in their words "Snared by a scarf" \(Failure\)/u);
      assert.doesNotMatch(told, /Said and done/u);
    },
  },
]);
