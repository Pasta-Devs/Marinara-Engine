// Undo of a wand in the card editors: `takeBackCardWrite` in lib/card-write-undo.ts.
import assert from "node:assert/strict";
import type { CharacterData } from "@marinara-engine/shared";
import { takeBackCardWrite } from "../../../packages/client/src/lib/card-write-undo.js";

const card = (data: Record<string, unknown>) => ({ name: "Ava", description: "", ...data }) as unknown as CharacterData;

// ── Undo of a wand: its text goes back, every other edit stays, and a text changed since is never overwritten ──
{
  const before = card({
    personality: "Calm.",
    first_mes: "Hello.",
    alternate_greetings: ["Morning.", "", "Night."],
    extensions: {
      wardrobe: {
        items: [
          { id: "coat", name: "Coat", mode: "outfit", prose: "A coat." },
          { id: "wolf", name: "Wolf", mode: "transformation", prose: "Grey fur." },
        ],
      },
      cardFieldAlternatives: [
        { id: "one", field: "personality", value: "Older.", chatIds: ["a"] },
        { id: "two", field: "personality", value: "", chatIds: [] },
      ],
    },
  });
  const change = (data: CharacterData, update: (next: any) => void) => {
    const next = structuredClone(data);
    update(next);
    return next;
  };
  const undo = (write: (next: any) => void, later: (next: any) => void = () => {}) => {
    const after = change(before, write);
    return takeBackCardWrite(change(after, later), before, after);
  };

  // Each kind of text a wand writes, an emptied field and an extension the card did not have included.
  const writes: Array<(next: any) => void> = [
    (next) => (next.personality = "Calm, but quick."),
    (next) => (next.first_mes = "Hello there."),
    (next) => (next.alternate_greetings[1] = "Noon."),
    (next) => (next.extensions.appearance = "Tall."),
    (next) => Object.assign(next.extensions, { imageAppearance: "1girl, tall", imageAppearanceEnabled: true }),
    (next) => Object.assign(next.extensions.wardrobe.items[0], { name: "Rain coat", prose: "A yellow coat." }),
    (next) => (next.extensions.cardFieldAlternatives[1].value = "Younger."),
    (next) => (next.extensions.convoBehavior = { instruction: "Be brief.", insertionStrategy: "constant_after" }),
  ];
  for (const write of writes) {
    assert.deepEqual(undo(write), before);
    // An edit of another field since stays.
    assert.deepEqual(
      undo(write, (next) => (next.scenario = "A harbour.")),
      change(before, (next) => (next.scenario = "A harbour.")),
    );
  }
  // The written text was edited: nothing goes back, the item's other texts included.
  assert.equal(
    undo(writes[0]!, (next) => (next.personality += " Mine.")),
    null,
  );
  assert.equal(
    undo(writes[2]!, (next) => (next.alternate_greetings[1] += " Mine.")),
    null,
  );
  assert.equal(
    undo(writes[5]!, (next) => (next.extensions.wardrobe.items[0].prose += " Mine.")),
    null,
  );
  // Greetings and items that moved or got neighbours since are still found; a removed one is not brought back.
  assert.deepEqual(undo(writes[2]!, (next) => next.alternate_greetings.reverse())?.alternate_greetings, [
    "Night.",
    "",
    "Morning.",
  ]);
  assert.equal(
    undo(writes[2]!, (next) => next.alternate_greetings.splice(1, 1)),
    null,
  );
  // The wand wrote the same text as another greeting: only the one it wrote goes back, and once either was edited,
  // which one that was is unclear, so nothing does.
  const twin = (next: any) => (next.alternate_greetings[2] = "Morning.");
  assert.deepEqual(undo(twin)?.alternate_greetings, ["Morning.", "", "Night."]);
  assert.equal(
    undo(twin, (next) => (next.alternate_greetings[2] = "My newer words.")),
    null,
  );
  const moved = undo(writes[5]!, (next) => {
    next.extensions.wardrobe.items.reverse();
    next.extensions.wardrobe.items[0].prose = "Black fur.";
  });
  assert.deepEqual((moved?.extensions as any)?.wardrobe, {
    items: [
      { id: "wolf", name: "Wolf", mode: "transformation", prose: "Black fur." },
      { id: "coat", name: "Coat", mode: "outfit", prose: "A coat." },
    ],
  });
  assert.equal(
    undo(writes[5]!, (next) => next.extensions.wardrobe.items.shift()),
    null,
  );
  // The tick the image tags turned on is a switch, not a text: the author's later choice stays.
  const unticked = undo(writes[4]!, (next) => (next.extensions.imageAppearanceEnabled = false));
  assert.equal((unticked?.extensions as any)?.imageAppearance, undefined);
  assert.equal((unticked?.extensions as any)?.imageAppearanceEnabled, false);
}

// ── The persona editor keeps its draft as one flat form ──
{
  const before = { name: "Ava", personality: "Calm.", imageAppearance: "", imageAppearanceEnabled: false };
  const after = { ...before, personality: "Calm, but quick." };
  assert.deepEqual(takeBackCardWrite({ ...after, name: "Avery" }, before, after), { ...before, name: "Avery" });
  assert.equal(takeBackCardWrite({ ...after, personality: "Mine." }, before, after), null);
}

console.log("card-write-undo: ok");
