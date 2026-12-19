// #11188: the Character Tracker's history of who left the scene listed a person once per NPC id they ever had, and
// every duplicate caused the next one: an id from the history was never recognised, and a name only when one id had it.
// These cases merge the history the way both routes do and run the tracker steps in the order the effect runs them.
import assert from "node:assert/strict";
import {
  characterTrackerLockKey,
  resolveTrackerRowsUpdate,
  type TrackerFieldLocks,
} from "../../../packages/shared/src/index.js";
import {
  applyTrackerCharacterCardIdentity,
  assignTrackerCharacterIds,
  buildTrackerCastCharacterId,
  collectLatestTrackerCharacterHistory,
  collectLatestTrackerCharacters,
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
/** The ids a merged row lists, in the saved form and in full. */
const formerly = (...ids: string[]) => ({ idAliases: ids, formerIds: ids });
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
          formerIds: ["npc-b", "npc-a"],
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
          { characterId: "card-mara", name: "Mara Vex", mood: "new", ...formerly("npc-a", "npc-b") },
        ]);
        const npcNewest = historyOf(
          [
            [npc("a", "Sparrow", { mood: "new", avatarPath: "/api/avatars/npc/sparrow.png", portraitZoom: 2 })],
            [{ characterId: "card-mara", name: "Mara Vex", mood: "old" }],
          ],
          [card],
        );
        // The NPC's values and Other name, without the NPC picture the card replaces.
        assert.deepEqual(npcNewest, [{ characterId: "card-mara", name: "Sparrow", mood: "new", ...formerly("npc-a") }]);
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
      assert.deepEqual(history, [{ characterId: "card-mara", name: "Mara Vex", mood: "card", ...formerly("npc-a") }]);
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
        { ...rows[3], ...formerly("npc-b") },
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
      assert.deepEqual(history, [{ characterId: "card-mara", name: "Boss", ...formerly("npc-a") }]);
    },
  },
  {
    name: "each person comes with the snapshot of their newest row",
    run: () => {
      const harbour = { location: "Harbour", presentCharacters: [npc("w", "Wren")] };
      const inn = { location: "Inn", presentCharacters: [npc("b", "Garrick Thum")] };
      const forge = { location: "Forge", presentCharacters: [npc("a", "Garrick Thum"), npc("w", "Wren")] };
      const seen = collectLatestTrackerCharacters([harbour, inn, forge]);
      assert.deepEqual(
        seen.map(({ row, snapshot }) => [row.name, snapshot.location]),
        [
          ["Wren", "Harbour"],
          ["Garrick Thum", "Inn"],
        ],
      );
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
    name: "an exact id goes before an older or made-up one, whatever the order",
    run: () => {
      const history = historyOf([[npc("new", "Garrick Thum")], [npc("old", "Garrick Thum")]]);
      for (const other of [npc("old", "Bram"), { characterId: "garrick_thum", name: "Garrick Thum" }]) {
        const { characters } = applyTurn([other, npc("new", "Garrick Thum")], [], history);
        assert.ok(isMinted(characters[0]!.characterId));
        assert.equal(characters[1]!.characterId, "npc-new");
      }
    },
  },
  {
    name: "an id the model made up long ago doesn't turn a newcomer into that person or card",
    run: () => {
      const named = { idAliases: ["guard"], avatarPath: "/api/avatars/npc/chat/garrick.png" };
      const newcomer = { characterId: "guard", name: "Guard" };
      for (const [history, cards] of [
        [historyOf([[npc("g", "Garrick Thum", named)]]), []],
        [historyOf([[npc("g", "Sparrow", named)]], [mara]), [mara]],
        [
          historyOf([[{ characterId: "card-mara", name: "Mara Vex" }], [{ ...newcomer, name: "Mara Vex" }]], [mara]),
          [mara],
        ],
      ] as Array<[Row[], TrackerCharacterCardIdentity[]]>) {
        const [row] = applyTurn([newcomer], [], history, { cards }).characters;
        assert.ok(isMinted(row!.characterId));
        assert.equal(row!.name, "Guard");
        assert.equal(row!.avatarPath, undefined);
      }
      // Nor when the NPC they once were had it: in the turn of the handover, and with a card row that already has it.
      const stored = npc("g", "Mara Vex", { idAliases: ["guard"] });
      for (const scene of [[stored], [{ ...stored, characterId: "card-mara" }]]) {
        const { characters, handover } = applyTurn([newcomer], scene, [], { cards: [mara] });
        assert.ok(isMinted(characters[0]!.characterId));
        assert.equal(characters[0]!.name, "Guard");
        assert.equal(handover.previousCharacters[0]!.characterId, "card-mara");
      }
      const handedOver = applyTurn([], [stored], [], { cards: [mara] }).handover.previousCharacters;
      const merged = resolveTrackerRowsUpdate({ updates: [newcomer] }, handedOver, "characterId")!;
      assert.deepEqual(
        merged.map((row) => (row as Row).name),
        ["Mara Vex", "Guard"],
      );
      // Nor does it fold an old guard into the card that remembers it.
      const card = { characterId: "card-mara", name: "Mara Vex", idAliases: ["npc-a", "guard"] };
      assert.deepEqual(idsOf(historyOf([[card], [{ characterId: "Guard", name: "Guard" }]], [mara])), [
        "card-mara",
        "Guard",
      ]);
    },
  },
  {
    name: "somebody else's NPC id that a row remembers doesn't make them one person",
    run: () => {
      const key = (id: string) => characterTrackerLockKey({ characterId: id }, 0, "mood");
      // The model once wrote Garrick's old id for Bram, who remembers it since.
      const bram = npc("m", "Bram", { idAliases: ["npc-old"] });
      const history = historyOf([[bram], [npc("new", "Garrick Thum")], [npc("old", "Garrick Thum")]]);
      const locks = { [key("npc-old")]: true };
      const { characters, handover } = applyTurn([npc("old", "Garrick Thum")], [], history, { locks });
      assert.deepEqual(idsOf(characters), ["npc-new"]);
      assert.deepEqual(handover.fieldLocks, { [key("npc-new")]: true });
      // Nor does a card that took such a row over swallow the other one.
      const card = { characterId: "card-mara", name: "Mara Vex", idAliases: ["npc-m", "npc-old"] };
      const beside = historyOf([[card], [npc("m", "Sparrow")], [npc("old", "Garrick Thum")]], [mara]);
      assert.deepEqual(idsOf(beside), ["card-mara", "npc-old"]);
      assert.deepEqual(applyTurn([], [], beside, { cards: [mara], locks }).handover.fieldLocks, locks);
      // An id from before NPC ids is no proof either, whoever has it.
      const unnumbered = historyOf([[{ characterId: "guard", name: "Garrick Thum" }]]);
      assert.ok(
        isMinted(applyTurn([{ characterId: "guard", name: "Guard" }], [], unnumbered).characters[0]!.characterId),
      );
    },
  },
  {
    name: "people who were in one scene under other names stay two, and so do rows without a name",
    run: () => {
      const history = historyOf([[npc("a", "Guard")], [npc("a", "Prisoner"), npc("b", "Guard")]]);
      assert.deepEqual(idsOf(history), ["npc-a", "npc-b"]);
      assert.deepEqual(idsOf(historyOf([[npc("a", "")], [npc("b", "")]])), ["npc-a", "npc-b"]);
      // Nor does a name both once had make two people one.
      const strangers = [[npc("a", "Stranger")], [npc("b", "Stranger")]];
      assert.deepEqual(idsOf(historyOf([[npc("a", "Wren")], [npc("b", "Tom")], ...strangers])), ["npc-a", "npc-b"]);
    },
  },
  {
    name: "an incremental update brings someone back under their old id too",
    run: () => {
      const history = historyOf([[npc("new", "Garrick Thum")], [npc("old", "Garrick Thum")]]);
      const stored = [npc("w", "Wren")];
      for (const id of ["npc-new", "npc-old"]) {
        const reported = resolveTrackerRowsUpdate(
          { updates: [{ characterId: id, name: "Garrick Thum" }] },
          stored,
          "characterId",
        )!;
        assert.deepEqual(idsOf(applyTurn(reported, stored, history).characters), ["npc-w", "npc-new"]);
      }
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
      // The sixth id and older ones too, which the saved aliases have no room for.
      const many = Array.from({ length: 8 }, (_, i) => [npc(`m${i}`, "Mara Vex")]);
      const oldest = applyTurn([npc("m7", "The hooded one")], [], historyOf(many, [mara]), {
        cards: [mara],
      }).characters;
      assert.equal(oldest[0]!.characterId, "card-mara");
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
      // However many ids there were, and however alike two of them are written.
      const many = Array.from({ length: 8 }, (_, i) => [npc(`i${i}`, "Garrick Thum")]);
      const spelled = [{ characterId: "Garrick Thum", name: "Garrick Thum" }];
      const lastLocks = { [key("npc-i7", "mood")]: true, [key("Garrick Thum", "thoughts")]: true };
      assert.deepEqual(
        applyTurn([], [], historyOf([[{ characterId: "garrick_thum", name: "Garrick Thum" }], ...many, spelled]), {
          locks: lastLocks,
        }).handover.fieldLocks,
        { [key("garrick_thum", "mood")]: true, [key("garrick_thum", "thoughts")]: true },
      );
      const cased = ["garrick_thum", "Garrick_Thum"].map((id) => [{ characterId: id, name: "Garrick Thum" }]);
      assert.deepEqual(
        applyTurn([], [], historyOf(cased), { locks: { [key("Garrick_Thum", "mood")]: true } }).handover.fieldLocks,
        { [key("garrick_thum", "mood")]: true },
      );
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
        [{ name: 'Captain "Mara Vex"', ...secret }, [mara]],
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
