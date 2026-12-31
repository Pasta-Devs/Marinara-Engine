// Foes of a Choose Your Action fight decide by what happened and by their temperament, not by lot.
import assert from "node:assert/strict";
import {
  cyaDid,
  cyaLikely,
  cyaMoveHinders,
  fighterData,
  type CyaMoveFacts,
  type CyaUnit,
} from "../../../packages/shared/src/index.js";
import { runNamedCases } from "../fixtures/named-cases.js";

const unit = (id: string, side: "party" | "foe") =>
  ({ id, name: id, side, run: "auto", meters: [], marks: [], data: {} }) as unknown as CyaUnit;
const [ada, bo, foe] = [unit("ada", "party"), unit("bo", "party"), unit("foe", "foe")];
const units = { ada, bo, foe } as Record<string, CyaUnit>;
const left: Record<string, number> = { ada: 1, bo: 0.2, foe: 1 };
const setMind = (mind: string, temper?: string) =>
  (foe.data = { foe: { mind, moves: [], numbers: {} }, ...(temper ? { temper } : {}) });
const move = (id: string, harm: number, effects: Parameters<typeof cyaMoveHinders>[0] = []): CyaMoveFacts => ({
  action: { id, label: id, group: "attack", uses: "main", targets: { ids: ["ada", "bo"], min: 1, max: 1 } },
  weight: 3,
  harm,
  ...cyaMoveHinders(effects),
});
const seize = move("seize", 0, [{ to: "target", loses: "turn" }]);
const claw = move("claw", 1);
const decide = (moves = [claw, seize]) => cyaLikely({ unit: (id) => units[id] }, foe, moves, (one) => left[one.id]!);
const chance = (action: string, target?: string) => {
  const all = decide();
  const sum = all.reduce((total, one) => total + one.score, 0);
  return (
    all
      .filter((one) => one.action.id === action && (!target || one.target?.id === target))
      .reduce((total, one) => total + one.score, 0) / sum
  );
};

await runNamedCases([
  {
    name: "temperament picks whom to go for",
    run: () => {
      setMind("person", "cruel");
      assert.equal(decide()[0]!.target?.id, "bo", "a cruel one goes for the wounded");
      setMind("person", "honourable");
      assert.equal(decide()[0]!.target?.id, "ada", "an honourable one leaves them be");
    },
  },
  {
    name: "the same thing over and over is less likely",
    run: () => {
      // Not the same thing over and over.
      setMind("person");
      const fresh = chance("claw");
      cyaDid(foe, "claw");
      cyaDid(foe, "claw");
      assert.equal(fighterData(foe).last?.times, 2);
      assert.ok(chance("claw") < fresh * 0.75, "what it just did twice is less likely");
      setMind("mindless");
      const dull = chance("claw");
      cyaDid(foe, "claw");
      assert.ok(chance("claw") > dull * 0.85, "a mindless thing hardly minds");
    },
  },
  {
    name: "somebody already held is struck, not held again",
    run: () => {
      // Whoever is already held is struck, not held again.
      setMind("leader");
      const holds = chance("seize", "ada");
      fighterData(ada).lost = 1;
      assert.ok(chance("seize", "ada") < holds / 3);
      assert.equal(decide().find((one) => one.target?.id === "ada" && one.action.id === "claw")!.why, "opening");
      delete fighterData(ada).lost;
    },
  },
  {
    name: "whoever does the most harm, or struck last, is dealt with",
    run: () => {
      // Whoever does it the most harm is dealt with; the proud pay back the last blow.
      left.bo = 1;
      setMind("person", "protective");
      Object.assign(foe.data!, { struck: { ada: 4, bo: 1 } });
      assert.equal(decide()[0]!.target?.id, "ada");
      setMind("person", "arrogant");
      Object.assign(foe.data!, { by: "bo" });
      assert.equal(decide()[0]!.target?.id, "bo");
      assert.equal(decide()[0]!.why, "revenge");
      assert.deepEqual(decide([]), []);
    },
  },
]);
