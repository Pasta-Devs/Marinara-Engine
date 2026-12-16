/**
 * Bestiary creatures for the world map's wild encounters (Capability API 1.863, #10929): a creature's
 * `habitats` and `wild: false`, and the threat scale's `wildLevels`.
 *
 *   - They parse; an unknown habitat, a habitat named twice, `wild: true` and a `wildLevels` whose lowest is
 *     above its highest are refused.
 *   - A package that ships any of them declares 1.863, inline or in a catalog file.
 *   - A ruleset without them parses and installs as before.
 */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { parseRulesetDefinition } from "../../../packages/shared/src/index.js";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-ruleset-wild-keys-"));
const previousDataDir = process.env.DATA_DIR;
process.env.DATA_DIR = dataDir;

try {
  const { getCapabilityPackageInstallIssue } =
    await import("../../../packages/server/src/services/capability-packages/package-manager.service.js");
  const baseText = readFileSync(
    fileURLToPath(new URL("../../../docs/development/ruleset-5e-2014.example.json", import.meta.url)),
    "utf8",
  );
  const doc = (edit?: (doc: Record<string, any>) => void) => {
    const document = JSON.parse(baseText) as Record<string, any>;
    edit?.(document);
    return document;
  };
  const creature = (d: Record<string, any>) =>
    d.catalogs.find((one: { holds?: string }) => one.holds === "creatures").entries[0].creature;
  const parses = (document: unknown) => {
    const result = parseRulesetDefinition(document);
    assert.ok(result.ok, result.ok ? "" : result.issues.join("; "));
  };
  const refused = (document: unknown, what: string) =>
    assert.equal(parseRulesetDefinition(document).ok, false, `${what} is refused`);

  // ── Parse ──
  parses(doc());
  parses(
    doc((d) => {
      creature(d).habitats = ["forest", "swamp"];
      creature(d).wild = false;
      d.combat.threat.wildLevels = [1, 20];
    }),
  );
  refused(
    doc((d) => void (creature(d).habitats = ["moon"])),
    "an unknown habitat",
  );
  refused(
    doc((d) => void (creature(d).habitats = ["forest", "forest"])),
    "a habitat named twice",
  );
  refused(
    doc((d) => void (creature(d).habitats = [])),
    "no habitats",
  );
  refused(
    doc((d) => void (creature(d).wild = true)),
    "wild: true",
  );
  refused(
    doc((d) => void (d.combat.threat.wildLevels = [9, 2])),
    "wildLevels with its lowest above its highest",
  );

  // ── The package gate ──
  const manifest = (minor: number) => ({
    schemaVersion: 2,
    capabilityApi: { major: 1, minor },
    builtAgainst: { engineVersion: "2.4.6", engineCommit: "0".repeat(40) },
    id: "ruleset-wild-keys",
    name: "Ruleset wild keys",
    version: "0.1.0",
    description: "A packaged ruleset whose bestiary lives in the wild.",
    engine: { min: "2.4.6", maxExclusive: "4.0.0" },
    kind: ["ruleset"],
    entrypoints: {},
    contributions: { assets: { paths: ["ruleset.json"] } },
    files: [{ path: "ruleset.json", sha256: "0".repeat(64), bytes: 10 }],
    permissions: [],
    restartRequired: false,
  });
  const gate = (minor: number, document: unknown, files?: Map<string, unknown>) =>
    getCapabilityPackageInstallIssue(manifest(minor) as any, document, files);
  const carriers: [string, (d: Record<string, any>) => void][] = [
    ["a creature's habitats", (d) => void (creature(d).habitats = ["forest"])],
    ["a creature kept out of the wild", (d) => void (creature(d).wild = false)],
    ["the threat scale's wildLevels", (d) => void (d.combat.threat.wildLevels = [1, 20])],
  ];
  for (const [what, edit] of carriers) {
    const document = doc(edit);
    assert.match(gate(862, document) ?? "", /capabilityApi 1\.863/, `${what} is gated`);
    assert.doesNotMatch(gate(863, document) ?? "", /1\.863/, `${what} installs at 1.863`);
  }
  // In a catalog file as well as inline.
  {
    const ruleset = doc();
    const catalog = ruleset.catalogs.find((one: { holds?: string }) => one.holds === "creatures");
    const file = { ...catalog, entries: structuredClone(catalog.entries) };
    file.entries[0].creature.habitats = ["mountain"];
    const files = new Map<string, unknown>([["creatures.json", file]]);
    assert.match(gate(862, ruleset, files) ?? "", /capabilityApi 1\.863/, "a catalog file's habitats are gated");
  }
  // Without them, as before.
  assert.doesNotMatch(gate(862, doc()) ?? "", /1\.863/, "a ruleset without the keys installs below 1.863");

  console.log("Ruleset wild keys: parse and package gate passed.");
} finally {
  if (previousDataDir === undefined) delete process.env.DATA_DIR;
  else process.env.DATA_DIR = previousDataDir;
  rmSync(dataDir, { recursive: true, force: true });
}
