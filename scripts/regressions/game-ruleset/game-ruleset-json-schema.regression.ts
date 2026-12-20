/**
 * The published JSON Schema for ruleset authors (`docs/extending/ruleset.schema.json`) is generated
 * from the shared zod schema. This pins that the committed file is current, so an editor never
 * flags a key the Engine accepts or misses one it refuses. Needs the shared package built, which
 * `pnpm regression:node` does first.
 *
 * It also pins that every shipped example is a file the schema describes: each one imports cleanly,
 * and the published schema carries a member for each resolution kind they are written in. A schema
 * that is current but has quietly lost a kind would put a red squiggle under a correct file, which
 * is exactly the help an author would learn to ignore.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  RULESET_CREATURE_PLAIN_NEEDS,
  RULESET_CREATURE_SHEET_REPLACES,
  RULESET_RESOLUTION_KINDS,
  parseRulesetDefinition,
} from "../../../packages/shared/src/index.js";
import { readPublishedRulesetSchema, readPublishedRulesetSchemaText } from "../fixtures/ruleset-schema.js";

const script = fileURLToPath(new URL("../../generate-ruleset-schema.mjs", import.meta.url));
const result = spawnSync(process.execPath, [script, "--check"], { encoding: "utf8" });
assert.equal(
  result.status,
  0,
  `${result.error ?? ""}${result.stdout ?? ""}${result.stderr ?? ""}\nRun: pnpm ruleset:schema`,
);

// ── Every shipped example is a file this schema describes ──
{
  const read = (path: string) => JSON.parse(readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8"));

  for (const path of [
    "../../../docs/development/ruleset-5e-2014.example.json",
    "../../../docs/examples/rulesets/ember-roads.json",
    "../../../docs/examples/rulesets/gravewatch.json",
  ]) {
    const parsed = parseRulesetDefinition(read(path));
    assert.ok(parsed.ok, `${path} must import cleanly: ${parsed.ok ? "" : parsed.issues.join("; ")}`);
  }

  // One example per resolution kind, so neither is left without a file an author can copy.
  const kinds = [
    "../../../docs/examples/rulesets/ember-roads.json",
    "../../../docs/examples/rulesets/gravewatch.json",
  ].map((path) => read(path).resolution.kind);
  assert.deepEqual(kinds, ["dice-sum", "dice-pool"]);

  // And the published schema offers a member for every kind the Engine knows, so an editor can
  // read a pool ruleset as well as it reads a summed one.
  const schema = readPublishedRulesetSchema();
  const members = (schema.properties?.resolution?.oneOf ?? []) as Array<{ properties?: { kind?: { const?: string } } }>;
  assert.deepEqual(
    members.map((member) => member.properties?.kind?.const),
    [...RULESET_RESOLUTION_KINDS],
  );

  // A refinement the generator cannot see has to be told to the editor by hand. A creature action's
  // damage is one: the Engine refuses an empty one, so the published schema must as well.
  type Constrained = { allOf?: Array<{ anyOf?: unknown }> };
  const damageNodes: Constrained[] = [];
  // And a charm's `check`, which is the same rule one step along: an effect that throws no dice
  // again, adds no dice, adds no successes, moves no target and moves no face rule spends a resource
  // for nothing.
  const checkNodes: Constrained[] = [];
  const checkKeys = ["reroll", "dice", "successes", "threshold"];
  const checkEffects = [...checkKeys, "explode", "double"];
  // And a pool's `explode` or `double`, which names its face, how low a check may move it, or both.
  const faceNodes: Constrained[] = [];
  // And a resource spent on a check, which buys successes, dice, a throw again, or several.
  const spendNodes: Constrained[] = [];
  // And a sheet item's hideWhen, which compares its field exactly one way, and a value reference,
  // whose `read` goes only beside `liveTrack`.
  const hideWhenNodes: Array<{ oneOf?: unknown }> = [];
  const liveTrackNodes: Array<{ dependencies?: Record<string, string[]> }> = [];
  // And a wound track: an indexed one refuses a mark when full, so the editor asks for that too.
  const woundTrackNodes: Array<{ allOf?: Array<Record<string, any>> }> = [];
  // And an enum table, keyed on exactly one thing with one to forty rows, and a rest step, whose
  // `to` is a word only on a state.
  const enumTableNodes: Array<{ properties: Record<string, any> }> = [];
  const restStepNodes: Array<{ allOf?: Array<Record<string, any>> }> = [];
  const wordsTableNodes: Array<{ properties: Record<string, any> }> = [];
  const setColumnNodes: Array<{ properties: Record<string, any> }> = [];
  const namedMaps: Array<Record<string, any>> = [];
  // And what a contest's result does: at least one thing, of every kind the Engine accepts alone.
  const contestResultNodes: Array<Record<string, any>> = [];
  let abilityLimits: Record<string, any> | undefined;
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== "object") return;
    const object = node as { properties?: Record<string, unknown> } & Constrained;
    const map = node as Record<string, any>;
    if (map.type === "object" && map.propertyNames && Object.hasOwn(map.properties ?? {}, "$comment")) {
      namedMaps.push(map);
    }
    if (map.properties?.abilityAtMost?.propertyNames) abilityLimits = map.properties.abilityAtMost;
    const keys = Object.keys(object.properties ?? {}).filter((key) => key !== "$comment");
    // A blow and every clause beside it: the three an amount always carries, plus the two a blow or
    // a clause may carry and nothing else.
    const damageShaped =
      ["dice", "flat", "type"].every((key) => keys.includes(key)) &&
      keys.every((key) => ["dice", "flat", "type", "plus", "save", "targetIs", "when"].includes(key));
    if (damageShaped) damageNodes.push(object);
    if (checkKeys.every((key) => keys.includes(key))) checkNodes.push(object);
    if (keys.length === 2 && keys.includes("from") && keys.includes("min")) faceNodes.push(object);
    if (keys.includes("pool") && keys.includes("perCheck")) spendNodes.push(object);
    if (["field", "equals", "notEquals", "in"].every((key) => keys.includes(key))) hideWhenNodes.push(object);
    if (keys.includes("liveTrack")) liveTrackNodes.push(object);
    if (["applies", "ends", "push", "pushRead", "both"].every((key) => keys.includes(key)))
      contestResultNodes.push(map);
    if (["levels", "boxes", "kinds", "fill", "onFull"].every((key) => keys.includes(key))) woundTrackNodes.push(object);
    if ((object.properties?.op as { const?: string } | undefined)?.const === "enumTable") {
      enumTableNodes.push(object as { properties: Record<string, any> });
    }
    if (["track", "state", "to", "by"].every((key) => keys.includes(key))) restStepNodes.push(object);
    if ((object.properties?.op as { const?: string } | undefined)?.const === "wordsTable") {
      wordsTableNodes.push(object as { properties: Record<string, any> });
    }
    if (["list", "where", "column", "to"].every((key) => keys.includes(key))) {
      setColumnNodes.push(object as { properties: Record<string, any> });
    }
    Object.values(node).forEach(walk);
  };
  // The same for what a combat block measures in cells: the Engine refuses any of it in a block
  // that does not say what a cell is worth, so the published schema asks for `distance` beside it.
  const combatNode = schema.properties?.combat as {
    dependencies?: Record<string, string[]>;
    allOf?: Array<{ then?: { required?: string[] } }>;
  };
  for (const key of ["ranged", "cover", "opportunity"]) {
    assert.deepEqual(combatNode.dependencies?.[key], ["distance"], `"${key}" asks the editor for a cell size`);
  }
  assert.ok(
    combatNode.allOf?.some((rule) => rule.then?.required?.includes("distance")),
    "and so does a weapon list that gives its rows a reach or a range",
  );

  walk(schema);
  // Use the Engine's already installed validator, rather than reimplementing JSON Schema rules.
  const serverRequire = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
  const fastifyRequire = createRequire(serverRequire.resolve("fastify/package.json"));
  const compilerRequire = createRequire(fastifyRequire.resolve("@fastify/ajv-compiler/package.json"));
  const Ajv = compilerRequire("ajv");
  const ajv = new Ajv({ strict: false });
  assert.ok(namedMaps.length > 0, "the editor constrains map property names");
  for (const map of namedMaps) {
    const validNames = ajv.compile({ type: "object", propertyNames: map.propertyNames });
    assert.ok(
      validNames({ $comment: { note: "The Engine drops annotations of any value." } }),
      JSON.stringify(validNames.errors),
    );
  }
  assert.ok(contestResultNodes.length >= 2, "the schema describes winning a contest and a critical success");
  for (const node of contestResultNodes) {
    const validResult = ajv.compile(node);
    for (const alone of [
      { pushRead: { const: 5 } },
      { both: { applies: ["prone"], whileTargetHolds: "grappled" } },
      { damage: { flat: 2 } },
    ])
      assert.ok(validResult(alone), `${JSON.stringify(alone)}: ${JSON.stringify(validResult.errors)}`);
    assert.equal(validResult({ follows: true }), false, "a result that only follows does nothing");
  }
  assert.ok(abilityLimits, "the editor describes ability-limit maps");
  const validLimits = ajv.compile(abilityLimits);
  assert.equal(validLimits({ strength: 3, $comment: { note: "Annotated limit" } }), true);
  assert.equal(validLimits({ "bad key!": 3 }), false, "other invalid identifier names stay rejected");
  assert.equal(validLimits({ strength: 1001 }), false, "map values keep their original bounds");
  // Each of these is carried in `allOf` rather than merged into a node's own `anyOf`: a node that
  // already had one would be WIDENED by the extra branches instead of narrowed, and the editor
  // would call an empty object valid.
  assert.ok(damageNodes.length > 0, "the schema describes a creature action's damage");
  for (const node of damageNodes) {
    assert.ok(
      node.allOf?.some(
        (rule) => JSON.stringify(rule.anyOf) === JSON.stringify([{ required: ["dice"] }, { required: ["flat"] }]),
      ),
      "and asks for dice or a flat amount",
    );
  }
  assert.ok(checkNodes.length > 0, "the schema describes what an entry does to a check");
  for (const node of checkNodes) {
    assert.ok(
      node.allOf?.some(
        (rule) => JSON.stringify(rule.anyOf) === JSON.stringify(checkEffects.map((key) => ({ required: [key] }))),
      ),
      "and asks that it do one of the six things it can do",
    );
  }
  assert.equal(faceNodes.length, 2, "the schema describes a pool's explode and double rules");
  for (const node of faceNodes) {
    assert.ok(
      node.allOf?.some(
        (rule) => JSON.stringify(rule.anyOf) === JSON.stringify([{ required: ["from"] }, { required: ["min"] }]),
      ),
      "and asks for a face, a min, or both",
    );
  }
  assert.ok(spendNodes.length > 0, "the schema describes what a spend buys");
  for (const node of spendNodes) {
    assert.ok(
      node.allOf?.some(
        (rule) =>
          JSON.stringify(rule.anyOf) ===
          JSON.stringify([{ required: ["successes"] }, { required: ["dice"] }, { required: ["reroll"] }]),
      ),
      "and asks that it buy successes, dice or a throw again",
    );
  }
  assert.ok(hideWhenNodes.length > 0, "the schema describes hideWhen");
  for (const node of hideWhenNodes) {
    assert.deepEqual(
      node.oneOf,
      [{ required: ["equals"] }, { required: ["notEquals"] }, { required: ["in"] }],
      "and asks for exactly one comparison",
    );
  }
  assert.equal(enumTableNodes.length, 1, "the schema describes an enum table");
  assert.deepEqual(enumTableNodes[0]!.properties.from.oneOf, [{ required: ["field"] }, { required: ["liveState"] }]);
  assert.deepEqual(
    [enumTableNodes[0]!.properties.table.minProperties, enumTableNodes[0]!.properties.table.maxProperties],
    [1, 40],
  );
  // A words table's words and a setColumn's match columns are bounded as the Engine bounds them.
  assert.equal(wordsTableNodes.length, 1, "the schema describes a words table");
  const words = wordsTableNodes[0]!.properties.table.propertyNames.anyOf[0];
  assert.deepEqual([words.minLength, words.maxLength, words.pattern], [1, 40, "\\S"]);
  assert.equal(setColumnNodes.length, 1, "the schema describes a setColumn step");
  const where = setColumnNodes[0]!.properties.where;
  assert.deepEqual([where.minProperties, where.maxProperties], [1, 8]);
  assert.equal(restStepNodes.length, 1, "the schema describes a rest step");
  assert.ok(
    restStepNodes[0]!.allOf?.some(
      (rule) =>
        JSON.stringify(rule.if) === JSON.stringify({ required: ["state"] }) &&
        rule.then?.properties?.to?.type === "string" &&
        JSON.stringify(rule.else?.properties?.to?.anyOf) ===
          JSON.stringify([{ enum: ["max", "min"] }, { type: "integer" }]),
    ),
    "and allows a word in `to` only on a state",
  );
  assert.ok(woundTrackNodes.length > 0, "the schema describes a wound track");
  for (const node of woundTrackNodes) {
    assert.ok(
      node.allOf?.some(
        (rule) => rule.if?.properties?.fill?.const === "indexed" && rule.then?.properties?.onFull?.const === "refuse",
      ),
      "and says an indexed one refuses when full",
    );
  }
  assert.ok(liveTrackNodes.length > 0, "the schema describes a value that reads a live track");
  for (const node of liveTrackNodes) {
    assert.deepEqual(node.dependencies?.read, ["liveTrack"], "and keeps read beside it");
  }
}

console.info("game ruleset JSON Schema regression passed.");

// ── The rule that only a moment about to happen may be called off, in the published schema too ──
{
  // A refinement the generator cannot see, patched in by hand, which means a test rather than
  // trust: an editor that accepted `cancels` on a moment that has already happened would send an
  // author to the Engine to find out, which is exactly what the published file exists to prevent.
  const schema = readPublishedRulesetSchema() as Record<string, never>;
  const path = ["catalogs", "items", "properties", "entries", "items", "properties", "mechanics"];
  let node: Record<string, never> = (schema.properties as Record<string, never>).catalogs;
  for (const step of path.slice(1)) node = node[step];
  const reaction = (node.properties as Record<string, never>).reaction;
  const named = (reaction.anyOf as Array<Record<string, never>>).find((member) => !!member.properties?.cancels);
  assert.ok(named, "the published schema has lost the moment a reaction names");
  assert.deepEqual(named.if, { required: ["cancels"] });
  assert.deepEqual(named.then, { properties: { on: { enum: ["aimed", "used"] } }, required: ["on"] });
}

// ── One source for each of a creature's numbers, in the published schema too ──
{
  // A creature with a sheet takes its health, defense and the rest from it; one without a sheet has
  // to give them. The editor has to say both halves, or an author finds out from the Engine.
  const schema = readPublishedRulesetSchema() as Record<string, never>;
  const path = ["catalogs", "items", "properties", "entries", "items", "properties", "creature"];
  let node: Record<string, never> = (schema.properties as Record<string, never>).catalogs;
  for (const step of path.slice(1)) node = node[step];
  assert.ok((node.properties as Record<string, unknown>).sheet, "the published schema has lost a creature's sheet");
  const rule = (node.allOf as Array<Record<string, never>> | undefined)?.find(
    (member) => JSON.stringify(member.if) === JSON.stringify({ required: ["sheet"] }),
  );
  assert.ok(rule, "the published schema no longer says where a creature's numbers come from");
  // Read off the shared lists the Engine's own refinement uses, so the three never drift apart.
  assert.deepEqual(rule.then, {
    not: { anyOf: RULESET_CREATURE_SHEET_REPLACES.map((key) => ({ required: [key] })) },
  });
  assert.deepEqual(rule.else, {
    required: [...RULESET_CREATURE_PLAIN_NEEDS],
    anyOf: [{ required: ["actions"], properties: { actions: { minItems: 1 } } }, { required: ["spellcasting"] }],
  });
  // And the three numbers are not required outright, or a creature with a sheet could never be valid.
  assert.deepEqual(node.required, ["tier"]);
}

// What a check outside a fight reads (#6832): a modifier may be a mode alone, and its mode, skills and
// saves suit only some numbers; an item's worn or carried effect does something and changes only
// checks and saves; and `skills` narrows something. Carried in `allOf`, for the reason above.
{
  const schema = readPublishedRulesetSchema() as Record<string, unknown>;
  const modifierNodes: Array<Record<string, any>> = [];
  const narrowingNodes: Array<Record<string, any>> = [];
  const itemEffectNodes: Array<Record<string, any>> = [];
  const find = (node: unknown): void => {
    if (Array.isArray(node)) return node.forEach(find);
    if (!node || typeof node !== "object") return;
    const object = node as Record<string, any>;
    const keys = Object.keys(object.properties ?? {});
    if (["to", "flat", "dice", "times", "mode"].every((key) => keys.includes(key))) modifierNodes.push(object);
    if (["effects", "modifiers", "failsSaves", "saves", "skills"].every((key) => keys.includes(key))) {
      narrowingNodes.push(object);
      if (!keys.includes("condition") && !keys.includes("track")) itemEffectNodes.push(object);
    }
    Object.values(object).forEach(find);
  };
  find(schema);
  assert.ok(modifierNodes.length >= 4, "the schema describes the modifiers of conditions, levels and items");
  for (const node of modifierNodes) {
    assert.ok(
      node.allOf?.some(
        (rule: Record<string, any>) =>
          JSON.stringify(rule.anyOf) ===
          JSON.stringify(["flat", "dice", "times", "diceTimes", "mode"].map((key) => ({ required: [key] }))),
      ),
      "a mode alone is a change",
    );
    for (const [key, to] of [
      ["mode", { enum: ["checks", "saves"] }],
      ["skills", { const: "checks" }],
      ["saves", { const: "saves" }],
    ] as const) {
      assert.ok(
        node.allOf?.some(
          (rule: Record<string, any>) =>
            rule.if?.required?.[0] === key && JSON.stringify(rule.then?.properties?.to) === JSON.stringify(to),
        ),
        `"${key}" suits only some numbers`,
      );
    }
  }
  assert.ok(narrowingNodes.length >= 4, "conditions, levels, and an item worn and carried");
  for (const node of narrowingNodes) {
    assert.ok(
      node.allOf?.some((rule: Record<string, any>) => rule.if?.required?.[0] === "skills"),
      "skills narrow something",
    );
  }
  assert.equal(itemEffectNodes.length, 3, "an item's worn and carried effects, and what an unmet requirement applies");
  for (const node of itemEffectNodes) {
    assert.ok(
      node.allOf?.some(
        (rule: Record<string, any>) =>
          JSON.stringify(rule.anyOf) ===
          JSON.stringify([
            { required: ["effects"] },
            { required: ["modifiers"] },
            { required: ["failsSaves"] },
            { required: ["abilities"] },
            { required: ["resist"] },
            { required: ["vulnerable"] },
            { required: ["immune"] },
            { required: ["conditionImmunities"] },
          ]),
      ),
      "an item's effect does something",
    );
    // Since 1.56 an item's modifiers change anything a condition's may, and its effects are every
    // effect but the four a level cannot have.
    assert.ok(
      !node.properties.modifiers.items.allOf.some(
        (rule: unknown) => JSON.stringify(rule) === '{"properties":{"to":{"enum":["checks","saves"]}}}',
      ),
    );
    assert.ok(node.properties.effects.items.enum.includes("attacks-against-disadvantage"));
    assert.ok(!node.properties.effects.items.enum.includes("ends-on-damage"));
  }

  // And 1.54's: what an unmet requirement applies changes no ability, an item's effect may be abilities
  // alone, and a level reads a track or a derived value, one of them.
  const requirements: Array<Record<string, any>> = [];
  const levels: Array<Record<string, any>> = [];
  const findMore = (node: unknown): void => {
    if (Array.isArray(node)) return node.forEach(findMore);
    if (!node || typeof node !== "object") return;
    const object = node as Record<string, any>;
    const keys = Object.keys(object.properties ?? {});
    if (["value", "atLeast", "otherwise"].every((key) => keys.includes(key))) requirements.push(object);
    if (["track", "derived", "at"].every((key) => keys.includes(key))) levels.push(object);
    Object.values(object).forEach(findMore);
  };
  findMore(schema);
  assert.equal(requirements.length, 1, "the schema describes an item's requirement");
  assert.deepEqual(requirements[0]!.properties.otherwise.not, { required: ["abilities"] });
  for (const node of itemEffectNodes) {
    assert.ok(
      node.allOf?.some((rule: Record<string, any>) =>
        (rule.anyOf as Array<{ required?: string[] }> | undefined)?.some(
          (member) => member.required?.[0] === "abilities",
        ),
      ),
      "an item's effect may change abilities alone",
    );
  }
  assert.equal(levels.length, 1, "the schema describes a level");
  assert.ok(
    levels[0]!.allOf?.some(
      (rule: Record<string, any>) =>
        JSON.stringify(rule.oneOf) === JSON.stringify([{ required: ["track"] }, { required: ["derived"] }]),
    ),
    "a level reads a track or a derived value",
  );
}

// ── Each repeated subschema is published once, and reads as if every copy were still in place ──
{
  // Zod writes a subschema out wherever it is used, which made this file 3 MB. The generator writes
  // each one that repeats once under `definitions` and points at it with `$ref`. An editor reads a
  // `$ref` as the subschema it names, so the file has to accept and refuse exactly what the tree with
  // every copy written back in does.
  const text = readPublishedRulesetSchemaText();
  assert.ok(text.length < 1_000_000, `the published schema is ${text.length} bytes`);
  const uses = new Map<string, number>();
  const published = JSON.parse(text, (key, value) => {
    if (key === "$ref") uses.set(value, (uses.get(value) ?? 0) + 1);
    // Draft-7 ignores whatever sits beside a `$ref`, so nothing may.
    if (value?.$ref !== undefined) assert.deepEqual(Object.keys(value), ["$ref"]);
    return value;
  });
  const names = Object.keys(published.definitions ?? {});
  assert.ok(names.length > 0, "repeated subschemas are shared");
  for (const name of names) {
    assert.ok(uses.get(`#/definitions/${name}`)! > 1, `${name} is used more than once`);
    // A validator that fills defaults in reads them off the property's own subschema, not through a `$ref`.
    assert.equal(published.definitions[name].default, undefined, `${name} keeps no default`);
  }

  // Ajv cannot validate against the whole tree written out (the function it builds overflows Node's
  // default stack), so the comparison runs on three parts: the sheet, combat and an entry's mechanics.
  const serverRequire = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
  const Ajv = serverRequire("ajv");
  const inline = readPublishedRulesetSchema();
  const part = (root: Record<string, any>, path: string) =>
    path.split("/").reduce((node, key) => {
      const ref: string | undefined = node[key].$ref;
      return ref ? root.definitions[ref.slice("#/definitions/".length)] : node[key];
    }, root.properties);
  const errors = (validate: { errors?: Array<Record<string, unknown>> | null }) =>
    (validate.errors ?? []).map((error) => `${error.instancePath} ${error.keyword} ${JSON.stringify(error.params)}`);
  const read = (path: string) => JSON.parse(readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8"));
  const examples = [
    read("../../../docs/development/ruleset-5e-2014.example.json"),
    read("../../../docs/examples/rulesets/ember-roads.json"),
    read("../../../docs/examples/rulesets/gravewatch.json"),
  ];
  const entries = examples.flatMap((example) => (example.catalogs ?? []).flatMap((catalog: any) => catalog.entries));
  const results = { accepted: 0, refused: 0 };
  for (const [path, values] of [
    ["sheet", examples.map((example) => example.sheet)],
    ["combat", examples.map((example) => example.combat)],
    ["catalogs/items/properties/entries/items/properties/mechanics", entries.map((entry: any) => entry.mechanics)],
  ] as const) {
    const options = { strict: false, allErrors: true, useDefaults: true };
    const fromShared = new Ajv(options).compile({ ...part(published, path), definitions: published.definitions });
    const fromInline = new Ajv(options).compile(part(inline, path));
    for (const value of values.filter(Boolean)) {
      // And broken on purpose: a key it does not know, and each of its keys left out, of the wrong type
      // or emptied.
      const variants = [value, { ...value, notAKey: true }];
      for (const [key, entry] of Object.entries(value)) {
        const without = { ...value };
        delete without[key];
        variants.push(without, { ...value, [key]: 42 });
        if (entry && typeof entry === "object") variants.push({ ...value, [key]: Array.isArray(entry) ? [] : {} });
      }
      for (const variant of variants) {
        const [forShared, forInline] = [structuredClone(variant), structuredClone(variant)];
        const valid = fromShared(forShared);
        assert.equal(valid, fromInline(forInline), `${path}: ${JSON.stringify(variant).slice(0, 200)}`);
        assert.deepEqual(errors(fromShared), errors(fromInline));
        // And the same defaults filled in.
        assert.deepEqual(forShared, forInline);
        results[valid ? "accepted" : "refused"]++;
      }
    }
  }
  assert.ok(results.accepted > 0 && results.refused > 0, JSON.stringify(results));

  // And every entry the Engine imports is one the published schema accepts as written: a rider or
  // a plain attack is not a contest's result, which alone must do something.
  const mechanicsOf = new Ajv({ strict: false, allErrors: true }).compile({
    ...part(published, "catalogs/items/properties/entries/items/properties/mechanics"),
    definitions: published.definitions,
  });
  // A contest is rolled against one thing of four, as the guide's first aid is against the dying's own number.
  const guide = readFileSync(
    fileURLToPath(new URL("../../../docs/extending/ruleset-combat.md", import.meta.url)),
    "utf8",
  );
  const firstAid = [...guide.matchAll(/```json\r?\n([\s\S]*?)```/g)]
    .map((block) => block[1]!)
    .filter((block) => block.includes('"recoveryDc"') && block.includes('"first_aid"'))
    .map((block) => JSON.parse(block));
  assert.equal(firstAid.length, 1, "the guide writes first aid once");
  const contestOf = new Ajv({ strict: false, allErrors: true }).compile({
    ...part(published, "combat/properties/contests/items"),
    definitions: published.definitions,
  });
  const { recoveryDc, ...against } = firstAid[0];
  assert.ok(contestOf(structuredClone(firstAid[0])), errors(contestOf).join("; "));
  for (const alone of [{ difficulty: 15 }, { defenderDc: { save: "will" } }, { defender: { checks: ["might"] } }]) {
    assert.ok(contestOf({ ...against, ...alone }), errors(contestOf).join("; "));
    assert.equal(contestOf({ ...against, recoveryDc, ...alone }), false, "one of them");
  }
  assert.equal(contestOf({ ...against }), false, "nothing to roll against");
  // And a critical failure does something.
  assert.equal(contestOf({ ...firstAid[0], onCriticalLoss: {} }), false, "a critical failure that does nothing");
  assert.ok(contestOf({ ...firstAid[0], onCriticalLoss: { appliesToActor: [{ condition: "prone" }] } }));

  const written = entries.filter((entry: any) => entry.mechanics);
  assert.ok(
    written.some((entry: any) => entry.mechanics.kind === "rider"),
    "an example writes a rider",
  );
  for (const entry of written) {
    assert.ok(mechanicsOf(structuredClone(entry.mechanics)), `${entry.id}: ${errors(mechanicsOf).join("; ")}`);
  }
}
