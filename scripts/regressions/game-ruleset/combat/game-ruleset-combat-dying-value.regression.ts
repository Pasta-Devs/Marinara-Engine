/**
 * A dying rule kept as a value (Capability API 1.875): `combat.dying.kind: "value"` names a track that counts how
 * close a downed character is to death, instead of two tracks of rolls.
 *
 *   - What parses: a fixed or derived `diesAt`, with or without the optional keys.
 *   - What the schema refuses, naming the key.
 *   - The install gate.
 */
import assert from "node:assert/strict";
import {
  fiveEText,
  getCapabilityPackageInstallIssue,
  manifest,
  parsed,
  refused,
} from "../../fixtures/ruleset-harness.js";

const valueDying = (edit: (dying: Record<string, any>) => void = () => {}) => {
  const dying: Record<string, any> = {
    kind: "value",
    track: "dying",
    wounded: "wounded",
    doomed: "doomed",
    diesAt: 4,
    down: { normal: 1, critical: 2 },
    recovery: { dice: { count: 1, sides: 20 }, dc: 10 },
    damageWhileDown: { normal: 1, critical: 2 },
    condition: "unconscious",
    movesInitiative: true,
  };
  edit(dying);
  return dying;
};

/** The 5e text with its dying rule swapped for a value one, and the three tracks and a derived limit it reads. */
const valueRules = (edit: (dying: Record<string, any>, doc: Record<string, any>) => void = () => {}) => {
  const doc = JSON.parse(fiveEText);
  doc.sheet.live.tracks.push(
    { id: "dying", label: "Dying", min: 0, max: 5 },
    { id: "wounded", label: "Wounded", min: 0, max: 3 },
    { id: "doomed", label: "Doomed", min: 0, max: 3 },
  );
  doc.sheet.derived.push({ id: "dies_at", label: "Dies at", op: "sum", of: [{ const: 4 }], section: "combat" });
  const dying = valueDying();
  doc.combat.dying = dying;
  edit(dying, doc);
  return doc;
};

// ── What parses ──
{
  assert.equal(parsed(valueRules()).combat?.dying?.kind, "value");
  parsed(valueRules((dying) => (dying.diesAt = { derived: "dies_at" })));
  parsed(
    valueRules((dying) => {
      delete dying.wounded;
      delete dying.doomed;
      delete dying.condition;
      delete dying.movesInitiative;
    }),
  );
  parsed(valueRules((dying) => (dying.diesAt = 5)));
  // A 5e rule is untouched.
  assert.equal(parsed(JSON.parse(fiveEText)).combat?.dying?.kind, "saves");
}

// ── What the schema refuses ──
{
  for (const key of ["track", "wounded", "doomed"]) {
    refused(
      valueRules((dying) => (dying[key] = "nowhere")),
      new RegExp(`combat\\.dying\\.${key}: Unknown track`),
    );
  }
  const withWound = (id: string) => (_dying: Record<string, any>, doc: Record<string, any>) => {
    doc.sheet.live.tracks.push({
      id: "harm",
      label: "Harm",
      min: 0,
      max: 1,
      levels: [{ label: "Hurt", penalty: 0 }],
      kinds: [{ id: "cut", label: "C", severity: 0 }],
    });
    _dying[id] = "harm";
  };
  for (const key of ["track", "wounded", "doomed"]) {
    refused(
      valueRules((dying, doc) => withWound(key)(dying, doc)),
      new RegExp(`combat\\.dying\\.${key}: .*wound track`),
    );
    refused(
      valueRules((dying, doc) => {
        dying[key] = "hidden";
        doc.sheet.live.tracks.push({
          id: "hidden",
          label: "Hidden",
          min: 0,
          max: 5,
          hideWhen: { field: "level", equals: 1 },
        });
      }),
      new RegExp(`combat\\.dying\\.${key}: .*hidden`),
    );
  }
  refused(
    valueRules((dying) => (dying.wounded = "dying")),
    /combat\.dying\.wounded: .*different tracks/,
  );
  refused(
    valueRules((dying) => (dying.doomed = "wounded")),
    /combat\.dying\.doomed: .*different tracks/,
  );
  refused(
    valueRules((dying) => (dying.diesAt = 6)),
    /combat\.dying\.diesAt: .*5/,
  );
  refused(
    valueRules((dying) => (dying.recovery.dice.count = 2)),
    /combat\.dying\.recovery\.dice\.count/,
  );
  refused(
    valueRules((dying) => (dying.condition = "nope")),
    /combat\.dying\.condition: Unknown condition "nope"/,
  );
  refused(
    valueRules((dying) => (dying.diesAt = { derived: "nope" })),
    /combat\.dying\.diesAt/,
  );
  refused(
    valueRules((dying) => (dying.down.normal = 0)),
    /combat\.dying\.down\.normal/,
  );
  refused(
    valueRules((dying) => (dying.successes = "dying")),
    /combat\.dying/,
  );
}

// ── The install gate ──
{
  const gate =
    'A ruleset whose dying is a value (combat.dying.kind "value") requires schemaVersion 2 and capabilityApi 1.875 or newer';
  const issue = (minor: number, doc: unknown) => getCapabilityPackageInstallIssue(manifest(minor) as never, doc);
  const doc = valueRules();
  parsed(doc);
  assert.equal(issue(874, doc), gate);
  assert.notEqual(issue(875, doc), gate);
  const fiveE = JSON.parse(fiveEText);
  assert.notEqual(issue(874, fiveE), gate, "a 5e dying rule is untouched");
}

console.log(
  "Ruleset dying as a value: a fixed or derived limit parses, unknown, wound, hidden and repeated tracks, an overlong limit, several dice and an unknown condition are refused; gated at 1.875.",
);
