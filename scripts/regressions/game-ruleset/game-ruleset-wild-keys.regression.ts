/**
 * Bestiary creatures for the world map's wild encounters (Capability API 1.863, #10929): a creature's
 * `habitats` and `wild: false`, and the threat scale's `wildLevels`.
 *
 *   - They parse; an unknown habitat, a habitat named twice, `wild: true` and a `wildLevels` whose lowest is
 *     above its highest are refused.
 *   - A package that ships any of them declares 1.863, inline or in a catalog file; a `$comment` holding them
 *     is not a use.
 *   - A ruleset without them parses and installs as before.
 */
import assert from "node:assert/strict";

import { runNamedCases } from "../fixtures/named-cases.js";
import { fiveEText, getCapabilityPackageInstallIssue, manifest, parsed, refused } from "../fixtures/ruleset-harness.js";

const doc = (edit?: (doc: Record<string, any>) => void) => {
  const document = JSON.parse(fiveEText) as Record<string, any>;
  edit?.(document);
  return document;
};
const creatures = (d: Record<string, any>) => d.catalogs.find((one: { holds?: string }) => one.holds === "creatures");
const creature = (d: Record<string, any>) => creatures(d).entries[0].creature;
const gate = (minor: number, document: unknown, files?: Map<string, unknown>) =>
  getCapabilityPackageInstallIssue(manifest(minor) as any, document, files);
const carriers: [string, (d: Record<string, any>) => void][] = [
  ["a creature's habitats", (d) => void (creature(d).habitats = ["forest"])],
  ["a creature kept out of the wild", (d) => void (creature(d).wild = false)],
  ["the threat scale's wildLevels", (d) => void (d.combat.threat.wildLevels = [1, 20])],
];

await runNamedCases([
  {
    name: "the keys parse",
    run: () => {
      parsed(doc());
      parsed(
        doc((d) => {
          creature(d).habitats = ["forest", "swamp"];
          creature(d).wild = false;
          d.combat.threat.wildLevels = [1, 20];
        }),
      );
    },
  },
  {
    name: "bad values are refused",
    run: () => {
      refused(
        doc((d) => void (creature(d).habitats = ["moon"])),
        /habitats/u,
      );
      refused(
        doc((d) => void (creature(d).habitats = ["forest", "forest"])),
        /Name each one only once/u,
      );
      refused(
        doc((d) => void (creature(d).habitats = [])),
        /habitats/u,
      );
      refused(
        doc((d) => void (creature(d).wild = true)),
        /wild/u,
      );
      refused(
        doc((d) => void (d.combat.threat.wildLevels = [9, 2])),
        /lowest value is higher than the highest/u,
      );
    },
  },
  ...carriers.map(([what, edit]) => ({
    name: `${what} needs 1.863`,
    run: () => {
      const document = doc(edit);
      assert.match(gate(862, document) ?? "", /capabilityApi 1\.863/u);
      assert.equal(gate(863, document), null);
    },
  })),
  {
    name: "a catalog file's habitats need 1.863",
    run: () => {
      const ruleset = doc();
      const catalog = creatures(ruleset);
      const file = { ...catalog, entries: structuredClone(catalog.entries) };
      file.entries[0].creature.habitats = ["mountain"];
      const files = new Map<string, unknown>([["creatures.json", file]]);
      assert.match(gate(862, ruleset, files) ?? "", /capabilityApi 1\.863/u);
      assert.equal(gate(863, ruleset, files), null);
    },
  },
  {
    name: "a $comment holding the keys is not a use",
    run: () => {
      const document = doc((d) => void (creatures(d).entries[0].$comment = { creature: { wild: false } }));
      assert.equal(gate(862, document), null);
    },
  },
  {
    name: "without the keys, as before",
    run: () => assert.equal(gate(862, doc()), null),
  },
]);
