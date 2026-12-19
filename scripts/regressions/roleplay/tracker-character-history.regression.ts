// #11188: the Character Tracker's history of who left the scene listed a person once per NPC id they ever had, and
// every duplicate caused the next one: an id from the history was never recognised, and a name only when one id had it.
// These cases merge the history the way both routes do and run the tracker steps in the order the effect runs them.
import assert from "node:assert/strict";
import { characterTrackerLockKey, type TrackerFieldLocks } from "../../../packages/shared/src/index.js";
import {
  applyTrackerCharacterCardIdentity,
  assignTrackerCharacterIds,
  buildTrackerCastCharacterId,
  collectLatestTrackerCharacterHistory,
  handOverTrackerNpcsToCards,
  preserveTrackerCharacterUiFields,
  type TrackerCharacterCardIdentity,
} from "../../../packages/server/src/routes/generate/generate-route-utils.js";
import { compactCharacterTrackerHistoryForContext } from "../../../packages/server/src/services/agents/agent-tracker-context.js";
import { runNamedCases } from "../fixtures/named-cases.js";

type Row = Record<string, unknown>;

const mara: TrackerCharacterCardIdentity = {
  id: "card-mara",
  name: "Mara Vex",
  nameAliases: ["Sparrow"],
  avatarPath: "/api/avatars/mara.png",
};

let minted = 0;
const isMinted = (id: unknown) => typeof id === "string" && id.startsWith("npc-test");

/** Snapshots newest first, as the storage returns them. */
const historyOf = (turns: Row[][], cards: TrackerCharacterCardIdentity[] = []) =>
  collectLatestTrackerCharacterHistory(
    turns.map((rows) => ({ presentCharacters: JSON.stringify(rows) })),
    cards,
  );

/** One tracker result applied onto `stored` like the Character Tracker effect applies it. */
function applyTurn(
  reported: Row[],
  stored: Row[],
  history: Row[],
  options: { cards?: TrackerCharacterCardIdentity[]; locks?: TrackerFieldLocks; hidden?: TrackerFieldLocks } = {},
) {
  const cards = options.cards ?? [];
  const handover = handOverTrackerNpcsToCards({
    previousCharacters: stored,
    history,
    fieldLocks: options.locks,
    hiddenFields: options.hidden,
    cards,
  });
  const characters = structuredClone(reported);
  applyTrackerCharacterCardIdentity(characters, cards, {
    previousCharacters: [...handover.previousCharacters, ...handover.history],
  });
  assignTrackerCharacterIds(characters, {
    previousCharacters: handover.previousCharacters,
    history: handover.history,
    cardIds: cards.map((card) => card.id),
    mintId: () => `npc-test${++minted}`,
  });
  preserveTrackerCharacterUiFields(characters, handover.previousCharacters);
  preserveTrackerCharacterUiFields(characters, handover.history);
  return { characters, handover };
}

const idsOf = (rows: Row[]) => rows.map((row) => row.characterId);
const npc = (id: string, name: string, extra: Row = {}): Row => ({ characterId: `npc-${id}`, name, ...extra });

await runNamedCases([
  {
    name: "an NPC with several ids is one person: the newest row, remembering the older ids",
    run: () => {
      const history = historyOf([
        [npc("c", "Garrick Thum", { mood: "grim", idAliases: ["garrick_t"] })],
        [npc("b", "garrick thum", { mood: "calm", outfit: "apron" })],
        [npc("a", "Garrick Thum", { mood: "tired" }), npc("w", "Wren")],
      ]);
      assert.deepEqual(history, [
        {
          characterId: "npc-c",
          name: "Garrick Thum",
          mood: "grim",
          idAliases: ["npc-b", "npc-a", "garrick_t"],
        },
        { characterId: "npc-w", name: "Wren" },
      ]);
    },
  },
  {
    name: "a card's id wins over an older or newer NPC id, by name and by Other name, active or not",
    run: () => {
      for (const card of [mara, { ...mara, inactive: true }]) {
        const cardNewest = historyOf(
          [
            [{ characterId: "card-mara", name: "Mara Vex", mood: "new" }],
            [npc("a", "Sparrow", { mood: "old" })],
            [npc("b", "Mara Vex", { mood: "older" })],
          ],
          [card],
        );
        assert.deepEqual(cardNewest, [
          { characterId: "card-mara", name: "Mara Vex", mood: "new", idAliases: ["npc-a", "npc-b"] },
        ]);
        const npcNewest = historyOf(
          [
            [npc("a", "Sparrow", { mood: "new", avatarPath: "/api/avatars/npc/sparrow.png", portraitZoom: 2 })],
            [{ characterId: "card-mara", name: "Mara Vex", mood: "old" }],
          ],
          [card],
        );
        // The NPC's values and Other name, without the NPC picture the card replaces.
        assert.deepEqual(npcNewest, [{ characterId: "card-mara", name: "Sparrow", mood: "new", idAliases: ["npc-a"] }]);
      }
    },
  },
  {
    name: "a name belongs to the active card when an inactive card has it too (#11164)",
    run: () => {
      const other = { id: "card-other", name: "Sparrow", inactive: true };
      const history = historyOf(
        [[npc("a", "Sparrow")], [{ characterId: "card-other", name: "Sparrow" }]],
        [mara, other],
      );
      assert.deepEqual(idsOf(history), ["card-mara", "card-other"]);
      // Two active cards by one name: the NPC row is neither of them.
      const twins = [
        { id: "card-1", name: "Ash" },
        { id: "card-2", name: "Ash" },
      ];
      assert.deepEqual(
        idsOf(historyOf([[npc("a", "Ash")], [{ characterId: "card-1", name: "Ash" }], [npc("b", "Ash")]], twins)),
        ["npc-a", "card-1"],
      );
    },
  },
  {
    name: "a card and its NPC leftover in the same snapshot are one person, with the card row's values",
    run: () => {
      const history = historyOf(
        [[npc("a", "Mara Vex", { mood: "npc" }), { characterId: "card-mara", name: "Mara Vex", mood: "card" }]],
        [mara],
      );
      assert.deepEqual(history, [{ characterId: "card-mara", name: "Mara Vex", mood: "card", idAliases: ["npc-a"] }]);
    },
  },
  {
    name: "two NPC rows for one card in the same snapshot stay out of it, but an earlier single one still merges",
    run: () => {
      const history = historyOf(
        [
          [{ characterId: "card-mara", name: "Mara Vex" }, npc("a", "Mara Vex"), npc("b", "Mara Vex")],
          [npc("c", "Mara Vex")],
        ],
        [mara],
      );
      assert.deepEqual(idsOf(history), ["card-mara", "npc-a", "npc-b"]);
      assert.deepEqual(history[0]!.idAliases, ["npc-c"]);
    },
  },
  {
    name: "two guards who were ever in one scene stay two people, whoever was seen last",
    run: () => {
      const both = [npc("left", "Guard"), npc("right", "Guard")];
      const turns = [[npc("left", "Guard")], [npc("right", "Guard")], both, [npc("third", "Guard")]];
      const history = historyOf(turns);
      assert.deepEqual(idsOf(history), ["npc-left", "npc-right", "npc-third"]);
      // So a guard who comes back without an id is nobody in particular, and one with an id is that guard.
      assert.ok(isMinted(applyTurn([{ name: "Guard" }], [], history).characters[0]!.characterId));
      assert.deepEqual(idsOf(applyTurn([npc("right", "Guard"), npc("left", "Guard")], [], history).characters), [
        "npc-right",
        "npc-left",
      ]);
      // Guards from before NPC ids exist as two rows as well, not as one per snapshot.
      const unnumbered = [
        { name: "Guard", mood: "bored" },
        { name: "Guard", mood: "alert" },
      ];
      assert.deepEqual(historyOf([unnumbered, unnumbered]), unnumbered);
    },
  },
  {
    name: "rows with an id of their own only match by id: cast members, hand-added rows, Game party rows",
    run: () => {
      const rows = [
        { characterId: buildTrackerCastCharacterId("card-mara", "Wren"), name: "Wren" },
        { characterId: "manual-7", name: "Wren" },
        { characterId: "party-npc:Wren", name: "Wren" },
        npc("a", "Wren"),
      ];
      assert.deepEqual(historyOf([rows, [npc("b", "Wren")]], [mara]), [
        ...rows.slice(0, 3),
        { ...rows[3], idAliases: ["npc-b"] },
      ]);
    },
  },
  {
    name: "an id a card row took over is that card, whatever the NPC was called",
    run: () => {
      const history = historyOf(
        [
          [{ characterId: "card-mara", name: "Boss", idAliases: ["npc-a"] }],
          [npc("a", "Boss")],
          [npc("a", "Stranger")],
        ],
        [mara],
      );
      assert.deepEqual(history, [{ characterId: "card-mara", name: "Boss", idAliases: ["npc-a"] }]);
    },
  },
  {
    name: "the 50 places go to people, not to their old ids",
    run: () => {
      const garrick = Array.from({ length: 60 }, (_, i) => [npc(`g${i}`, "Garrick Thum")]);
      const others = Array.from({ length: 60 }, (_, i) => [npc(`o${i}`, `Villager ${i}`)]);
      const history = historyOf([...garrick, ...others]);
      assert.equal(history.length, 50);
      assert.deepEqual(idsOf(history).slice(0, 2), ["npc-g0", "npc-o0"]);
      // A damaged snapshot is skipped.
      assert.deepEqual(
        collectLatestTrackerCharacterHistory([{ presentCharacters: "{}" }, { presentCharacters: "nope" }, {}]),
        [],
      );
    },
  },
  {
    name: "someone who returns keeps one id, named without an id, by an id from the history or by an older one",
    run: () => {
      const history = historyOf([[npc("new", "Garrick Thum")], [npc("old", "Garrick Thum")]]);
      for (const reported of [
        { name: "Garrick Thum" },
        { characterId: "npc-new", name: "Garrick Thum" },
        { characterId: "npc-old", name: "Garrick Thum" },
        { characterId: "garrick_thum", name: "Garrick Thum" },
      ]) {
        const [row] = applyTurn([reported], [npc("w", "Wren")], history).characters;
        assert.equal(row!.characterId, "npc-new", JSON.stringify(reported));
        assert.ok((row!.idAliases as string[]).includes("npc-old"), JSON.stringify(reported));
      }
      // Already in the scene: an older id still means the stored row, and never a second one.
      const present = applyTurn([npc("old", "Garrick Thum")], [npc("new", "Garrick Thum")], history).characters;
      assert.deepEqual(idsOf(present), ["npc-new"]);
      const twice = applyTurn([npc("new", "Garrick Thum"), npc("old", "Garrick Thum")], [], history).characters;
      assert.equal(twice[0]!.characterId, "npc-new");
      assert.ok(isMinted(twice[1]!.characterId));
    },
  },
  {
    name: "a made-up id next to a stored namesake is still somebody new",
    run: () => {
      const history = historyOf([[npc("a", "Guard")], [npc("z", "Guard"), npc("a", "Guard")]]);
      const { characters } = applyTurn(
        [npc("a", "Guard"), { characterId: "Guard", name: "Guard" }],
        [npc("a", "Guard")],
        history,
      );
      assert.equal(characters[0]!.characterId, "npc-a");
      assert.ok(isMinted(characters[1]!.characterId));
    },
  },
  {
    name: "an old NPC id the tracker still writes finds the card, unless a stored row has that id",
    run: () => {
      const history = historyOf([[{ characterId: "card-mara", name: "Mara Vex" }], [npc("a", "Mara Vex")]], [mara]);
      const returning = applyTurn([npc("a", "The hooded one")], [], history, { cards: [mara] }).characters;
      assert.equal(returning[0]!.characterId, "card-mara");
      const renamed = npc("a", "Stranger");
      assert.deepEqual(idsOf(applyTurn([renamed], [renamed], history, { cards: [mara] }).characters), ["npc-a"]);
    },
  },
  {
    name: "locks and hidden fields under a merged-away id move to the id the person comes back with",
    run: () => {
      const key = (id: string, field: "mood" | "thoughts") => characterTrackerLockKey({ characterId: id }, 0, field);
      const turns = [[npc("new", "Garrick Thum")], [npc("old", "Garrick Thum")]];
      const locks = { [key("npc-old", "mood")]: true, [key("npc-w", "mood")]: true };
      const hidden = { [key("npc-old", "thoughts")]: true };
      const { handover } = applyTurn([{ name: "Garrick Thum" }], [], historyOf(turns), { locks, hidden });
      assert.deepEqual(handover.fieldLocks, { [key("npc-new", "mood")]: true, [key("npc-w", "mood")]: true });
      assert.deepEqual(handover.hiddenFields, { [key("npc-new", "thoughts")]: true });
      assert.deepEqual(handover.renamedLockPrefixes, [{ from: "characters.id:npc-old", to: "characters.id:npc-new" }]);
      // To the card as well; but nothing moves onto somebody who is in the scene already.
      const toCard = historyOf([[npc("old", "Mara Vex")]], [mara]);
      assert.deepEqual(applyTurn([], [], toCard, { cards: [mara], locks }).handover.fieldLocks, {
        [key("card-mara", "mood")]: true,
        [key("npc-w", "mood")]: true,
      });
      const present = applyTurn([], [npc("new", "Garrick Thum")], historyOf(turns), { locks });
      assert.deepEqual(present.handover.fieldLocks, locks);
    },
  },
  {
    name: "a field hidden under any id of the person stays out of the history block",
    run: () => {
      const hide = (row: Row) => ({
        hiddenTrackerFields: { [characterTrackerLockKey(row as never, 0, "thoughts")]: true },
      });
      const secret = { mood: "calm", thoughts: "secret" };
      for (const [row, cards] of [
        [npc("a", "Mara Vex", secret), [mara]],
        [npc("a", "Garrick Thum", secret), []],
        [{ name: "Garrick Thum", ...secret }, []],
      ] as Array<[Row, TrackerCharacterCardIdentity[]]>) {
        const history = historyOf([[row], [npc("b", String(row.name))]], cards);
        assert.equal(history.length, 1);
        const id = history[0]!.characterId;
        assert.deepEqual(compactCharacterTrackerHistoryForContext(history, hide(row)), [
          { characterId: id, name: row.name, mood: "calm" },
        ]);
      }
    },
  },
  {
    name: "a returning NPC keeps the portrait and framing of their newest row",
    run: () => {
      const portrait = { avatarPath: "/api/avatars/npc/chat/garrick.png", portraitFocusX: 40, portraitZoom: 1.5 };
      const history = historyOf([[npc("new", "Garrick Thum", portrait)], [npc("old", "Garrick Thum")]]);
      const [row] = applyTurn([npc("old", "Garrick Thum")], [], history).characters;
      assert.equal(row!.avatarPath, portrait.avatarPath);
      assert.equal(row!.portraitZoom, 1.5);
    },
  },
]);
