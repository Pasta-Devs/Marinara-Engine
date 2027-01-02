/**
 * Charges found at a rolled count (Capability API 1.573): a Rod of Absorption's 1d10.
 *
 *   - `charges.rolled`: each stack starts with that many, rolled once and the same at every reading
 *     after, never past `max`; a count the stack keeps wins over it.
 *   - Refusals and the install gate.
 */
import assert from "node:assert/strict";
import {
  defaultRulesetSheetBuild,
  parseRulesetDefinition,
  useRulesetItemOutsideFight,
  rulesetChargesStart,
  rulesetItemBook,
  rulesetSheetItems,
  type GameInventoryStack,
} from "../../../packages/shared/src/index.js";
import { fiveEText, getCapabilityPackageInstallIssue, manifest, parsed } from "../fixtures/ruleset-harness.js";

const document = (charges: Record<string, unknown> = { max: 10, rolled: "1d10" }) => {
  const doc = JSON.parse(fiveEText) as Record<string, any>;
  doc.items = { categories: [{ id: "gear", label: "Gear" }] };
  doc.catalogs.push({
    id: "gear",
    label: "Gear",
    holds: "items",
    entries: [
      {
        id: "rod",
        label: "Rod",
        item: {
          category: "gear",
          stack: 1,
          use: { label: "Zap", kind: "heal", budget: "action", amount: { dice: "1d4" }, charges: 1 },
          charges,
        },
      },
    ],
  });
  return doc;
};
const definition = parsed(document());
const book = rulesetItemBook(definition, { gear: definition.catalogs!.find((one) => one.id === "gear")!.entries! });

// ── Rolled once for each stack, within the dice, and the same again ──
const counts = Array.from({ length: 40 }, (_, at) => rulesetChargesStart({ rolled: "1d10" }, 10, `st-${at}`));
assert.ok(
  counts.every((one) => one >= 1 && one <= 10),
  JSON.stringify(counts),
);
assert.ok(new Set(counts).size > 3, "different stacks come up differently");
assert.equal(rulesetChargesStart({ rolled: "1d10" }, 10, "st-7"), counts[7]);
assert.equal(rulesetChargesStart({}, 10, "st-1"), 10, "nothing rolled, full");
assert.ok(
  Array.from({ length: 30 }, (_, at) => rulesetChargesStart({ rolled: "1d6-1" }, 5, `s${at}`)).some((n) => n === 0),
  "a 1d6 - 1 can come up empty",
);

// ── What a sheet reads: the stack's rolled count, or what it keeps ──
const stacks: GameInventoryStack[] = [
  { id: "st-7", name: "Rod", item: "gear/rod", quantity: 1 },
  { id: "st-8", name: "Rod", item: "gear/rod", quantity: 1, charges: 9 },
];
const held = rulesetSheetItems(book, stacks, undefined);
assert.equal(held[0]!.charges, counts[7], "found holding its roll");
assert.equal(held[1]!.charges, 9, "a kept count wins");

// An out-of-fight use spends one of the rolled charges, never one of a fresh full set.
const partial = counts.findIndex((count) => count < 10);
const rod = { ...stacks[0]!, id: `st-${partial}` };
const used = useRulesetItemOutsideFight({
  definition,
  itemOf: book.itemOf,
  stacks: [rod],
  stackId: rod.id,
  user: { name: "Juno", build: defaultRulesetSheetBuild(definition), live: {} },
  roll: () => 1,
});
assert.ok(used.ok);
assert.equal(used.stacks[0]!.charges, counts[partial]! - 1);
assert.deepEqual(used.said.left, { charges: counts[partial]! - 1, max: 10 });

// ── Refusals ──
const refused = parseRulesetDefinition(document({ max: 10, rolled: "2d10" }));
assert.equal(refused.ok, false);
if (!refused.ok) assert.match(refused.issues.join("; "), /A rolled count can't go past its max, so the/);

// ── The install gate ──
{
  const gate =
    "A ruleset with an item found holding a rolled count of charges (charges.rolled) requires schemaVersion 2 and capabilityApi 1.573 or newer";
  assert.equal(getCapabilityPackageInstallIssue(manifest(572) as never, document()), gate);
  assert.notEqual(getCapabilityPackageInstallIssue(manifest(573) as never, document()), gate);
  assert.notEqual(getCapabilityPackageInstallIssue(manifest(572) as never, document({ max: 10 })), gate);
}

console.log(
  "Rolled charges: each stack is found holding its own roll, never past max, a kept count wins; gated at 1.573.",
);
