/**
 * Using ruleset items outside a fight, and restoring a pool (#6881, Capability API 1.60).
 *
 *   - A use's `restore` gives back some of a pool: checked at import, gated at 1.60, written to each
 *     target with a sheet in a fight, and left alone by the Engine's picker when the pool is full.
 *   - Outside a fight, what a use does to its user lands on their sheet with the Engine's dice (a heal,
 *     temporary points, a restore, conditions), while a use aimed at somebody else applies nothing and
 *     says what it does. It is spent as a fight spends it, and refused when it cannot be used.
 *   - The Use button's route writes the bag and the sheet together; the Game Master's
 *     `[inventory: action="use"]` answers with what happened and rolls the same twice from one seed.
 *   - The `[item_used]` block is the Engine's, stripped from narration, and the prompt offers the tag.
 */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  applyGameInventoryOps,
  applyGameInventoryTags,
  applyRulesetCombatChoice,
  createRulesetEncounter,
  defaultRulesetSheetBuild,
  parseRulesetDefinition,
  readResolvedInventoryTags,
  readRulesetLive,
  RESERVED_GM_TAG_NAMES,
  rulesetCombatant,
  rulesetCombatOptions,
  rulesetItemBook,
  rulesetItemFacts,
  rulesetItemPromptFacts,
  rulesetItemUseLine,
  stripEngineResultBlocks,
  stripGmTags,
  useRulesetItemOutsideFight,
  type GameInventoryStack,
  type MultiplayerStoredRoom,
  type RulesetCatalogEntry,
  type RulesetCombatEvent,
  type RulesetDefinition,
  type RulesetSheetItem,
} from "../../../packages/shared/src/index.js";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-ruleset-item-use-outside-"));
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "storage");

const { default: Fastify } = await import("../../../packages/server/node_modules/fastify/fastify.js");
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createGameStateStorage } = await import("../../../packages/server/src/services/storage/game-state.storage.js");
const { createGameRulesetsStorage } =
  await import("../../../packages/server/src/services/storage/game-rulesets.storage.js");
const { gameInventoryRoutes } = await import("../../../packages/server/src/routes/game-inventory.routes.js");
const { gameInventoryItemUser } = await import("../../../packages/server/src/services/game/game-item-use.service.js");
const { getCapabilityPackageInstallIssue } =
  await import("../../../packages/server/src/services/capability-packages/package-manager.service.js");
const { buildGmFormatReminder } = await import("../../../packages/server/src/services/game/gm-prompts.js");
const { rulesetCombatEventLine, rulesetCombatNames } =
  await import("../../../packages/client/src/lib/ruleset-combat-log.js");
const { createCombatDirector } = await import("../../../packages/server/src/services/game/combat-director.service.js");
const { commandRulesetCombatDirector, createRulesetFight, rulesetDirectorStage, syncRulesetCombatants } =
  await import("../../../packages/server/src/services/game/ruleset-combat-director.service.js");

const db = await getDB();
const app = Fastify();
app.decorate("db", db);
await app.register(gameInventoryRoutes, { prefix: "/game/inventory" });

try {
  const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");
  const emberText = read("../../../docs/examples/rulesets/ember-roads.json");
  const gravewatchText = read("../../../docs/examples/rulesets/gravewatch.json");
  const variant = (text: string, edit: (doc: Record<string, any>) => void = () => {}): Record<string, any> => {
    const doc = JSON.parse(text) as Record<string, any>;
    edit(doc);
    return doc;
  };
  const parsedOrThrow = (document: unknown, what: string): RulesetDefinition => {
    const parsed = parseRulesetDefinition(document);
    assert.ok(parsed.ok, `${what} must import cleanly: ${parsed.ok ? "" : parsed.issues.join("; ")}`);
    return parsed.definition;
  };
  const refused = (text: string, edit: (doc: Record<string, any>) => void, pattern: RegExp, what: string) => {
    const parsed = parseRulesetDefinition(variant(text, edit));
    assert.equal(parsed.ok, false, `${what}: the file should be refused`);
    if (parsed.ok) return;
    assert.ok(
      parsed.issues.some((issue) => pattern.test(issue)),
      `${what}: expected ${pattern}, got ${parsed.issues.join("; ")}`,
    );
  };
  const itemCatalogOf = (doc: Record<string, any>) =>
    doc.catalogs.find((catalog: { holds?: string }) => catalog.holds === "items");
  const itemEntry = (doc: Record<string, any>, id: string) =>
    itemCatalogOf(doc).entries.find((entry: { id: string }) => entry.id === id);
  const entriesOf = (definition: RulesetDefinition): Record<string, RulesetCatalogEntry[]> =>
    Object.fromEntries(
      (definition.catalogs ?? []).flatMap((catalog) =>
        catalog.entries && catalog.holds !== "rows" ? [[catalog.id, catalog.entries]] : [],
      ),
    );
  const ember = parsedOrThrow(JSON.parse(emberText), "Ember Roads");
  const gravewatch = parsedOrThrow(JSON.parse(gravewatchText), "Gravewatch");
  const emberBook = rulesetItemBook(ember, entriesOf(ember));
  const graveBook = rulesetItemBook(gravewatch, entriesOf(gravewatch));
  const tonic = graveBook.itemOf("kit/warming-tonic")!.entry.item!;
  const resolveOf = (definition: RulesetDefinition, live: unknown) =>
    readRulesetLive(definition, defaultRulesetSheetBuild(definition), live).pools.find(
      (pool) => pool.key === "resolve",
    )!;

  // A second non-stackable copy still has the charges of the stack its owner gave away.
  {
    const bell = { id: "gift", name: "Dawn bell", item: "kit/dawn-bell", holder: "Juno", quantity: 1, charges: 1 };
    const worn = { ...bell, id: "worn", holder: "Moss", equipped: true as const, charges: 3 };
    const moved = applyGameInventoryOps(
      [worn, bell],
      [{ op: "give", id: bell.id, to: "Moss", count: 1 }],
      undefined,
      graveBook,
    );
    assert.deepEqual(moved.stacks, [worn, { ...bell, holder: "Moss" }]);

    // A changed catalog may no longer specify the old stack limit.
    const give = [{ op: "give", id: bell.id, to: "Moss" }] as const;
    const unlimited = {
      ...graveBook,
      itemOf: (ref: string) => ({ ...graveBook.itemOf(ref)!, stack: undefined }),
    };
    assert.deepEqual(applyGameInventoryOps([worn, bell], give, undefined, unlimited).stacks, moved.stacks);
    const fresh = { ...bell, charges: undefined };
    const spent = { ...bell, id: "spent", holder: "Moss", charges: 0 };
    assert.deepEqual(
      applyGameInventoryOps([spent, fresh], give, undefined, unlimited).stacks,
      [spent, { ...fresh, holder: "Moss" }],
      "the recipient's discharged copy cannot be topped up by an incoming one",
    );
    const pistol = { id: bell.id, name: "Watch pistol", item: "kit/watch-pistol", quantity: 1, holder: "Juno" };
    const full = { ...pistol, id: "full", holder: "Moss" };
    assert.deepEqual(
      applyGameInventoryOps([{ ...pistol, loaded: 0 }, full], give, undefined, unlimited).stacks,
      [{ ...pistol, loaded: 0, holder: "Moss" }, full],
      "an empty pistol stays empty beside an unworn copy",
    );
    // An old stack can also exceed a new catalog limit. Split it on arrival with or without a matching copy.
    for (const existing of [[], [worn]]) {
      const oversized = { ...fresh, quantity: 3, inspected: ["juno"], suspect: "Juno" };
      const given = applyGameInventoryOps([...existing, oversized], give, undefined, graveBook);
      assert.equal(given.stacks.length, existing.length + 3);
      assert.ok(given.stacks.every((stack) => stack.quantity === 1 && stack.holder === "Moss"));
      assert.equal(new Set(given.stacks.map((stack) => stack.id)).size, given.stacks.length);
      for (const piece of given.stacks.slice(existing.length)) {
        assert.deepEqual(piece.inspected, oversized.inspected);
        assert.equal(piece.suspect, oversized.suspect);
      }
    }
  }

  // ── Import ──
  {
    assert.deepEqual(tonic.use?.restore, { pool: "resolve", amount: { flat: 1 } });
    const tonicUse = (edit: (use: Record<string, any>) => void) => (doc: Record<string, any>) =>
      edit(itemEntry(doc, "warming-tonic").item.use);
    refused(
      gravewatchText,
      tonicUse((use) => (use.restore.pool = "blood")),
      /use\.restore\.pool: Unknown pool "blood"/,
      "a pool",
    );
    refused(
      emberText,
      (doc) => (itemEntry(doc, "poultice").item.use.restore = { pool: "grit", amount: { flat: 1 } }),
      /use\.restore\.pool: Health comes back with a heal, not a restore/,
      "the health pool",
    );
    refused(
      gravewatchText,
      tonicUse((use) => (use.restore.amount = {})),
      /use\.restore: A restore says how much it gives back/,
      "no amount",
    );
    refused(
      gravewatchText,
      tonicUse((use) => {
        use.kind = "attack";
        use.amount = { dice: "1d10" };
      }),
      /use\.restore: A restore is on a use that helps, a heal or a buff/,
      "a restore on a blow",
    );
    refused(
      gravewatchText,
      tonicUse((use) => (use.restore.from = "bag")),
      /Unrecognized key/,
      "a key nobody reads",
    );
    // A buff that only restores is a use of its own.
    parsedOrThrow(
      variant(gravewatchText, (doc) => {
        const use = itemEntry(doc, "warming-tonic").item.use;
        use.kind = "buff";
        delete use.amount;
      }),
      "a restore alone",
    );
  }

  // ── Install gate: 1.60 ──
  {
    const manifest = (minor: number, paths = ["ruleset.json"]) => ({
      schemaVersion: 2,
      capabilityApi: { major: 1, minor },
      builtAgainst: { engineVersion: "2.4.6", engineCommit: "0".repeat(40) },
      id: "ruleset-item-restore",
      name: "Item restore",
      version: "0.1.0",
      description: "A packaged ruleset whose items restore a pool.",
      engine: { min: "2.4.6", maxExclusive: "4.0.0" },
      kind: ["ruleset"],
      entrypoints: {},
      contributions: { assets: { paths } },
      files: paths.map((path) => ({ path, sha256: "0".repeat(64), bytes: 10 })),
      permissions: [],
      restartRequired: false,
    });
    const gateIssue = /items restore a pool when used.*capabilityApi 1\.60/;
    const issue = (minor: number, doc: Record<string, any>, paths?: string[], files?: Map<string, unknown>) =>
      getCapabilityPackageInstallIssue(manifest(minor, paths) as any, doc, files);
    // Less the dawn bell's recharge and break and the litany page, whose gate is 1.62's: they have
    // lanes of their own.
    const gravewatchAt160 = JSON.stringify(
      variant(gravewatchText, (doc) => {
        itemEntry(doc, "dawn-bell").item.charges = { max: 3 };
        const catalog = itemCatalogOf(doc);
        catalog.entries = catalog.entries.filter((entry: { id: string }) => entry.id !== "litany-page");
        // And the loot, which is 1.63's.
        delete doc.items?.lootTables;
        for (const catalog of doc.catalogs) for (const entry of catalog.entries ?? []) delete entry.creature?.loot;
        for (const layer of doc.layers ?? []) delete layer.currencies;
        // And the market, which is 1.65's.
        delete doc.items?.market;
        for (const catalog of doc.catalogs ?? []) {
          for (const entry of catalog.entries ?? []) {
            delete entry.item?.sold;
            delete entry.item?.service;
          }
        }
      }),
    );
    assert.match(issue(59, variant(gravewatchAt160)) ?? "", gateIssue);
    assert.equal(issue(60, variant(gravewatchAt160)), null);
    const withoutRestore = (doc: Record<string, any>) => delete itemEntry(doc, "warming-tonic").item.use.restore;
    assert.equal(issue(59, variant(gravewatchAt160, withoutRestore)), null, "the rest of the example stays 1.59");
    assert.equal(issue(59, variant(emberText)), null, "Ember Roads restores nothing");
    const inFile = variant(gravewatchAt160, (doc) => {
      const catalog = itemCatalogOf(doc);
      delete catalog.entries;
      catalog.asset = "catalogs/kit.json";
    });
    const paths = ["ruleset.json", "catalogs/kit.json"];
    const files = new Map<string, unknown>([
      ["catalogs/kit.json", { entries: itemCatalogOf(variant(gravewatchAt160)).entries }],
    ]);
    assert.match(issue(59, inFile, paths, files) ?? "", gateIssue, "a catalog file");
    assert.equal(issue(60, inFile, paths, files), null);
  }

  // ── In a fight ──
  const firstOf = <T extends RulesetCombatEvent["type"]>(events: RulesetCombatEvent[], type: T) => {
    const found = events.find((event): event is Extract<RulesetCombatEvent, { type: T }> => event.type === type);
    assert.ok(found, `no ${type} event in ${JSON.stringify(events.map((event) => event.type))}`);
    return found;
  };
  const held = (item: RulesetSheetItem["item"], name: string, worn = false, quantity = 1): RulesetSheetItem => ({
    item,
    quantity,
    worn,
    name,
  });
  const t = ((key: string, params?: Record<string, unknown>) =>
    [key, ...Object.values(params ?? {}).map(String)].join("|")) as never;
  {
    const state = createRulesetEncounter({
      definition: gravewatch,
      seed: 5,
      roller: () => 4,
      combatants: [
        {
          id: "ada",
          name: "Ada",
          side: "party",
          build: defaultRulesetSheetBuild(gravewatch),
          items: [held(tonic, "Warming tonic")],
          live: { pools: { resolve: { value: 1 } } },
        },
        {
          id: "foe",
          name: "Foe",
          side: "enemy",
          block: { health: 30, defense: 1, initiativeModifier: -20, actions: [] },
        },
      ],
    });
    assert.equal(
      rulesetCombatOptions(gravewatch, state, "ada").find((option) => option.id === "use:0")?.restores,
      "resolve",
    );
    const step = applyRulesetCombatChoice(
      gravewatch,
      state,
      { actorId: "ada", optionId: "use:0", targetIds: ["ada"] },
      () => 4,
    );
    const restored = firstOf(step.events, "restored");
    assert.deepEqual(restored, {
      type: "restored",
      targetId: "ada",
      sourceId: "ada",
      pool: "Resolve",
      rolls: [],
      flat: 1,
      amount: 1,
      value: 2,
      max: resolveOf(gravewatch, {}).max,
    });
    assert.equal(resolveOf(gravewatch, rulesetCombatant(step.state, "ada")!.sheet!.live).value, 2);
    const names = rulesetCombatNames(gravewatch, { combatants: step.state.combatants } as never, t);
    assert.equal(
      rulesetCombatEventLine(restored, names, t),
      `game.combat.ruleset.event.restored|Ada|1|Resolve|2|${resolveOf(gravewatch, {}).max}`,
    );
  }
  {
    // A party member the Engine plays drinks smelling salts that only give back Resolve when some is
    // gone, and leaves them alone when none is.
    const salted = parsedOrThrow(
      variant(gravewatchText, (doc) => {
        const use = itemEntry(doc, "warming-tonic").item.use;
        use.kind = "buff";
        delete use.amount;
      }),
      "smelling salts",
    );
    const salts = rulesetItemBook(salted, entriesOf(salted)).itemOf("kit/warming-tonic")!.entry.item!;
    const saltsUsed = (resolve: number) => {
      const bestiary = Object.fromEntries(
        (salted.catalogs ?? []).flatMap((catalog) =>
          catalog.holds === "creatures" && catalog.entries ? [[catalog.id, catalog.entries]] : [],
        ),
      );
      const built = createRulesetFight({
        definition: salted,
        seed: 3,
        party: [{ id: "ada", name: "Ada" }],
        enemies: [{ id: "rats", name: "Grave-rat swarm", creature: "night/grave-rats" }],
        cards: [{ name: "Ada", rulesetSheet: { v: 1, build: defaultRulesetSheetBuild(salted) } }],
        playerName: null,
        live: { ada: { pools: { resolve: { value: resolve } } } },
        items: () => [held(salts, "Smelling salts", false, 3)],
        partyCatalogs: {},
        bestiary,
      });
      assert.ok(built.ok, built.ok ? "" : built.error);
      const unit = (id: string, name: string, side: "player" | "enemy") => ({
        id,
        name,
        side,
        hp: 30,
        maxHp: 30,
        attack: 8,
        defense: 6,
        speed: 6,
        level: 3,
        skills: [],
      });
      const director = createCombatDirector({
        id: "fight",
        anchor: "anchor",
        style: "ruleset",
        party: [unit("ada", "Ada", "player")],
        enemies: [unit("rats", "Grave-rat swarm", "enemy")],
        gm: false,
        difficulty: "normal",
        seed: 3,
      } as never);
      director.rulesetFight = built.fight;
      syncRulesetCombatants(salted, director);
      director.stage = rulesetDirectorStage(director);
      assert.ok(
        commandRulesetCombatDirector(salted, director, { type: "control", unitId: "ada", controller: "ai" }).ok,
      );
      const said = () => director.rulesetFight!.events.map((entry) => entry.event);
      for (let guard = 0; guard < 12 && !director.outcome && !said().some((event) => event.type === "uses"); guard++) {
        assert.ok(commandRulesetCombatDirector(salted, director, { type: "continue" }).ok);
      }
      return said().some((event) => event.type === "uses" && event.actorId === "ada");
    };
    assert.equal(saltsUsed(0), true, "Resolve spent, so the salts are worth a turn");
    assert.equal(saltsUsed(resolveOf(salted, {}).max), false, "Resolve full, so they are left in the bag");
  }

  // ── Outside a fight ──
  const juno = defaultRulesetSheetBuild(ember);
  const dice = (...faces: number[]) => {
    let at = 0;
    return () => faces[at++ % faces.length]!;
  };
  const use = (
    definition: RulesetDefinition,
    book: typeof emberBook,
    stacks: GameInventoryStack[],
    stackId: string,
    live: unknown,
    roll = dice(3),
  ) =>
    useRulesetItemOutsideFight({
      definition,
      itemOf: book.itemOf,
      stacks,
      stackId,
      user: { name: "Juno", build: defaultRulesetSheetBuild(definition), live },
      roll,
    });
  {
    const stacks: GameInventoryStack[] = [
      { id: "st-poultice", name: "Poultice", item: "outfitter/poultice", quantity: 2, holder: "Juno" },
      { id: "st-arrows", name: "Arrows", item: "outfitter/arrows", quantity: 4, holder: "Juno" },
      { id: "st-rope", name: "Rope", quantity: 1, holder: "Juno" },
    ];
    const hurt = { pools: { grit: { value: 2 } } };
    const used = use(ember, emberBook, stacks, "st-poultice", hurt);
    assert.ok(used.ok, JSON.stringify(used));
    // 1d4 + 1 with a 3 on the die.
    assert.deepEqual(used.said.parts, [{ kind: "heal", amount: 4, rolls: [3], now: used.said.parts[0]!.now }]);
    assert.equal(readRulesetLive(ember, juno, used.live).pools.find((pool) => pool.key === "grit")!.value, 6);
    assert.equal(used.stacks.find((stack) => stack.id === "st-poultice")!.quantity, 1);
    assert.deepEqual(used.journal, [{ item: "Poultice", action: "used", quantity: 1 }]);
    assert.deepEqual(used.said.left, { count: 1 });
    assert.equal(rulesetItemUseLine(used.said), `Juno uses Poultice: heals 4 (${used.said.parts[0]!.now}). 1 left.`);
    assert.match(used.said.parts[0]!.now!, /^Grit 6\/\d+/);
    // The last one takes the stack with it.
    const last = use(ember, emberBook, used.stacks, "st-poultice", used.live);
    assert.ok(last.ok);
    assert.equal(
      last.stacks.some((stack) => stack.id === "st-poultice"),
      false,
    );
    assert.match(rulesetItemUseLine(last.said), /\. None left\.$/);
    // What is left counts every stack of it in the bag, as the tag's count does; another bag's is not.
    const split = use(
      ember,
      emberBook,
      [
        ...stacks,
        { id: "st-poultice-2", name: "Poultice", item: "outfitter/poultice", quantity: 3, holder: "Juno" },
        { id: "st-poultice-bram", name: "Poultice", item: "outfitter/poultice", quantity: 5, holder: "Bram" },
      ],
      "st-poultice",
      hurt,
    );
    assert.ok(split.ok);
    assert.deepEqual(split.said.left, { count: 4 });
    // What cannot be used changes nothing.
    assert.deepEqual(use(ember, emberBook, stacks, "st-missing", hurt), { ok: false, reason: "no-stack" });
    assert.deepEqual(use(ember, emberBook, stacks, "st-rope", hurt), { ok: false, reason: "not-ruleset-item" });
    assert.deepEqual(use(ember, emberBook, stacks, "st-arrows", hurt), { ok: false, reason: "no-use" });
    // Temporary points and a condition on its user.
    const bracing = parsedOrThrow(
      variant(emberText, (doc) => {
        doc.sheet.live.pools.find((pool: { id: string }) => pool.id === "grit").allowTemp = true;
        const use = itemEntry(doc, "poultice").item.use;
        use.kind = "buff";
        delete use.amount;
        use.temporary = { flat: 3 };
        use.applies = [{ condition: "wounded", duration: { rounds: 2 } }];
      }),
      "a bracing draught",
    );
    const braced = use(bracing, rulesetItemBook(bracing, entriesOf(bracing)), stacks, "st-poultice", {});
    assert.ok(braced.ok);
    assert.deepEqual(
      braced.said.parts.map((part) => [part.kind, part.amount ?? part.label]),
      [
        ["temporary", 3],
        ["condition", "Wounded"],
      ],
    );
    // Without a buffer on the pool, temporary points land nowhere and are not said.
    const unbuffered = parsedOrThrow(
      variant(emberText, (doc) => {
        const use = itemEntry(doc, "poultice").item.use;
        use.kind = "buff";
        delete use.amount;
        use.temporary = { flat: 3 };
      }),
      "a draught with nowhere to go",
    );
    const nowhere = use(unbuffered, rulesetItemBook(unbuffered, entriesOf(unbuffered)), stacks, "st-poultice", {});
    assert.ok(nowhere.ok);
    assert.deepEqual(nowhere.said.parts, []);
    assert.match(rulesetItemUseLine(nowhere.said), /: nothing changed\. 1 left\.$/);
    const live = readRulesetLive(bracing, juno, braced.live);
    assert.equal(live.pools.find((pool) => pool.key === "grit")!.temp, 3);
    assert.equal(live.conditions.find((condition) => condition.id === "wounded")?.active, true);
    // Help aimed at the other side lands on nobody here either.
    const foesOnly = parsedOrThrow(
      variant(emberText, (doc) => Object.assign(itemEntry(doc, "poultice").item.use, { targets: "enemy" })),
      "a poultice for the foe",
    );
    const offered = use(foesOnly, rulesetItemBook(foesOnly, entriesOf(foesOnly)), stacks, "st-poultice", hurt);
    assert.ok(offered.ok);
    assert.deepEqual([offered.said.parts, offered.live], [[], hurt]);
    assert.equal(offered.said.aimed, "heals 1d4 + 1, range 0 paces");
    // Aimed at the other side: nothing lands, it is still used, and the words say what it does.
    const thrown = parsedOrThrow(
      variant(emberText, (doc) =>
        Object.assign(itemEntry(doc, "poultice").item.use, {
          kind: "attack",
          targets: "enemy",
          amount: { dice: "2d6" },
          damageType: "burn",
        }),
      ),
      "a poultice thrown",
    );
    const flung = use(thrown, rulesetItemBook(thrown, entriesOf(thrown)), stacks, "st-poultice", hurt);
    assert.ok(flung.ok);
    assert.deepEqual(flung.said.parts, []);
    assert.equal(flung.said.aimed, "2d6 burn, range 0 paces");
    assert.deepEqual(flung.live, hurt, "nothing on the sheet");
    assert.equal(flung.stacks.find((stack) => stack.id === "st-poultice")!.quantity, 1);
    assert.equal(
      rulesetItemUseLine(flung.said),
      "Juno uses Poultice: aimed at somebody else, so nothing was applied: 2d6 burn, range 0 paces. 1 left.",
    );
  }
  {
    // Gravewatch: the tonic clears a box of harm and gives back Resolve; the bell rings only worn and
    // bound, spends a charge and lands on nobody here.
    const stacks: GameInventoryStack[] = [
      { id: "st-tonic", name: "Warming tonic", item: "kit/warming-tonic", quantity: 1 },
      { id: "st-bell", name: "Dawn bell", item: "kit/dawn-bell", quantity: 1, equipped: true, bound: true, charges: 1 },
    ];
    const worn = { wounds: { harm: { marks: ["knock", "knock"] } }, pools: { resolve: { value: 1 } } };
    const drunk = use(gravewatch, graveBook, stacks, "st-tonic", worn);
    assert.ok(drunk.ok);
    assert.deepEqual(
      drunk.said.parts.map((part) => [part.kind, part.amount, part.label]),
      [
        ["heal", 1, undefined],
        ["restore", 1, "Resolve"],
      ],
    );
    const after = readRulesetLive(gravewatch, defaultRulesetSheetBuild(gravewatch), drunk.live);
    assert.equal(after.tracks.find((track) => track.id === "harm")!.wound!.filled, 1, "one mark cleared");
    assert.equal(after.pools.find((pool) => pool.key === "resolve")!.value, 2);
    const rung = use(gravewatch, graveBook, stacks, "st-bell", worn);
    assert.ok(rung.ok);
    assert.deepEqual(rung.said.parts, []);
    assert.equal(rung.said.aimed, "Steel 7 save negates it, Rattled");
    assert.deepEqual(rung.said.left, { charges: 0, max: 3 });
    assert.equal(rung.stacks.find((stack) => stack.id === "st-bell")!.charges, 0);
    assert.deepEqual(rung.journal, [{ item: "Dawn bell", action: "used", quantity: 1 }]);
    assert.deepEqual(use(gravewatch, graveBook, rung.stacks, "st-bell", worn), { ok: false, reason: "none-left" });
    const unbound = stacks.map((stack) => (stack.id === "st-bell" ? { ...stack, bound: undefined } : stack));
    assert.deepEqual(use(gravewatch, graveBook, unbound, "st-bell", worn), { ok: false, reason: "not-worn" });
    const { roomItemUseOptions } = await import("../../../packages/server/src/services/multiplayer/game-items.js");
    assert.deepEqual(
      roomItemUseOptions(
        rung.stacks.find((s) => s.id === "st-bell")!,
        graveBook,
      ),
      [],
    );
    const rolling = parsedOrThrow(
      variant(gravewatchText, (doc) => {
        const bell = itemEntry(doc, "dawn-bell").item;
        bell.charges.rolled = "1d2";
        bell.moreUses = [{ label: "Peal", use: { ...bell.use, charges: 3 } }];
      }),
      "a bell found partly charged",
    );
    const options = rulesetItemBook(rolling, entriesOf(rolling));
    const apparent = { ...stacks[1]!, charges: undefined, truly: "kit/warming-tonic" };
    assert.deepEqual(
      roomItemUseOptions(apparent, options).map((option) => option.label),
      [""],
    );
    assert.deepEqual(
      roomItemUseOptions({ ...apparent, charges: 3 }, options).map((option) => option.label),
      ["", "Peal"],
    );
    assert.deepEqual(roomItemUseOptions({ ...apparent, charges: 0 }, options), []);
    // A charm that binds and takes no slot is used once bound, with nothing to put on.
    const charmed = parsedOrThrow(
      variant(gravewatchText, (doc) => delete itemEntry(doc, "dawn-bell").item.slots),
      "a bell that only binds",
    );
    const charm = rulesetItemBook(charmed, entriesOf(charmed));
    const boundOnly = [{ id: "st-charm", name: "Dawn bell", item: "kit/dawn-bell", quantity: 1, bound: true as const }];
    assert.equal(use(charmed, charm, boundOnly, "st-charm", worn).ok, true);
    assert.deepEqual(use(charmed, charm, [{ ...boundOnly[0]!, bound: undefined }], "st-charm", worn), {
      ok: false,
      reason: "not-worn",
    });
    const pocketed = stacks.map((stack) => (stack.id === "st-bell" ? { ...stack, equipped: undefined } : stack));
    assert.deepEqual(use(gravewatch, graveBook, pocketed, "st-bell", worn), { ok: false, reason: "not-worn" });
    // Facts and the Game Master's line say the restore.
    assert.deepEqual(rulesetItemFacts(gravewatch, tonic).use?.restore, { pool: "Resolve", amount: "1" });
    assert.match(
      rulesetItemPromptFacts(rulesetItemFacts(gravewatch, tonic)),
      /; use \(Quick\): heals 1, restores 1 Resolve, used up$/,
    );
  }

  // ── The Use button's route ──
  const chats = createChatsStorage(db);
  const states = createGameStateStorage(db);
  const RULESET_ID = "local/ember-use";
  const local = variant(emberText, (doc) => {
    // A one-use poultice that heals five and puts a hot arrow in its user's hand.
    const salve = structuredClone(itemEntry(doc, "poultice"));
    salve.id = "ember-salve";
    salve.label = "Ember salve";
    salve.item.use.amount = { flat: 5 };
    salve.item.use.makesItems = { item: "outfitter/arrows", count: 1 };
    itemEntry(doc, "arrows").item.touchHarms = [{ flat: 2 }];
    itemCatalogOf(doc).entries.push(salve);
  });
  parsedOrThrow(local, "a poultice that makes a hot arrow");
  await createGameRulesetsStorage(db).put({
    rulesetId: RULESET_ID,
    version: 1,
    sourceKind: "local",
    definition: JSON.stringify({ ...local, id: "ember-use" }),
  });
  const newGame = async (inventory: GameInventoryStack[], ruleset = true) => {
    const chat = await chats.create({ name: "Use", mode: "game", characterIds: [] });
    const anchor = await chats.createMessage({ chatId: chat.id, role: "assistant", content: "The road." });
    await chats.patchMetadata(chat.id, {
      ...(ruleset
        ? {
            gameRuleset: { id: RULESET_ID, version: 1, packageId: null, options: {} },
            gameCharacterCards: [{ name: "Juno", rulesetSheet: { v: 1, build: juno } }],
          }
        : {}),
      gameInventory: inventory,
    });
    await states.create({
      chatId: chat.id,
      messageId: anchor.id,
      swipeIndex: 0,
      date: "",
      time: "",
      location: "road",
      weather: "",
      temperature: "",
      worldCustomFields: [],
      presentCharacters: [],
      recentEvents: [],
      playerStats: null,
      personaStats: null,
      fieldLocks: {},
      hiddenTrackerFields: [],
      committed: true,
    });
    // Down to nothing, so whatever the die gives back leaves Juno below full.
    await states.updateLatest(chat.id, { rulesetLive: { juno: { pools: { grit: { value: 0 } } } } });
    return chat.id;
  };
  const post = (payload: unknown) => app.inject({ method: "POST", url: "/game/inventory/use", payload });
  {
    const chatId = await newGame([
      { id: "st-poultice", name: "Poultice", item: "outfitter/poultice", quantity: 2, holder: "Juno" },
      { id: "st-coat", name: "Leather coat", item: "outfitter/leather-coat", quantity: 1, holder: "Juno" },
    ]);
    const answered = await post({ chatId, stackId: "st-poultice" });
    assert.equal(answered.statusCode, 200, answered.body);
    const body = answered.json();
    assert.equal(body.inventory.find((stack: GameInventoryStack) => stack.id === "st-poultice").quantity, 1);
    assert.ok(body.rulesetLive.juno, "Juno's sheet is still below full");
    const grit = readRulesetLive(ember, juno, body.rulesetLive.juno).pools.find((pool) => pool.key === "grit")!.value;
    assert.ok(grit >= 2 && grit <= 5, `1d4 + 1 back on 0, now ${grit}`);
    assert.match(body.line, /^Juno uses Poultice: heals \d \(Grit \d+\/\d+.*\)\. 1 left\.$/);
    // Written: the bag and the journal in the chat, and the sheet on the row the player sees.
    const chat = await chats.getById(chatId);
    const metadata = typeof chat!.metadata === "string" ? JSON.parse(chat!.metadata) : chat!.metadata;
    assert.equal(metadata.gameInventory.find((stack: GameInventoryStack) => stack.id === "st-poultice").quantity, 1);
    assert.ok(JSON.stringify(metadata.gameJournal).includes("Poultice"), "the journal says it was used");
    const row = await states.getLatest(chatId);
    assert.deepEqual(JSON.parse(row!.rulesetLive as string), body.rulesetLive);
    // Refused, and nothing written.
    const missing = await post({ chatId, stackId: "st-nothing" });
    assert.equal(missing.statusCode, 404);
    const coat = await post({ chatId, stackId: "st-coat" });
    assert.equal(coat.statusCode, 409);
    assert.equal(coat.json().reason, "no-use");
    assert.equal((await post({ chatId })).statusCode, 400);
    const unchanged = await chats.getById(chatId);
    assert.deepEqual(
      (typeof unchanged!.metadata === "string" ? JSON.parse(unchanged!.metadata) : unchanged!.metadata).gameInventory,
      metadata.gameInventory,
    );
    const plain = await newGame([{ id: "st-rope", name: "Rope", quantity: 1 }], false);
    const noRuleset = await post({ chatId: plain, stackId: "st-rope" });
    assert.equal(noRuleset.statusCode, 409);
    assert.equal(noRuleset.json().reason, "no-ruleset");
  }

  // In a room, the same use belongs to one guest. Its sheet, bag, turn and receipt commit together.
  {
    const { createMultiplayerRoomStore, createRoomParticipant, nextRound } =
      await import("../../../packages/server/src/services/multiplayer/room-store.js");
    const { roomItemControl } = await import("../../../packages/server/src/services/multiplayer/game-items.js");
    const { roomUserText } = await import("../../../packages/server/src/services/multiplayer/room-projection.js");
    const host = createRoomParticipant("Host", { name: "Dawn", description: "" }, true);
    const guest = createRoomParticipant("Guest", { name: "Juno", description: "" });
    const potion = { id: "st-poultice", name: "Poultice", item: "outfitter/poultice", quantity: 2, holder: "Juno" };
    const other = { ...potion, id: "st-host", holder: undefined };
    const chatId = await newGame([potion, other]);
    const room: MultiplayerStoredRoom = {
      version: 1,
      role: "host",
      roomId: "test_room",
      epoch: "test_epoch",
      status: "active",
      revision: 1,
      generation: "idle",
      generationOperationId: null,
      pendingResponse: false,
      automaticReplies: true,
      generations: 0,
      maxGenerations: 10,
      participants: [host, guest],
      characters: [],
      round: null,
      receipts: [],
      lastActivityAt: new Date().toISOString(),
    };
    room.round = nextRound(room);
    await chats.patchMetadata(chatId, {
      multiplayer: room,
      gameSessionStatus: "active",
      gameCharacterCards: [
        { name: "Dawn", multiplayerParticipantId: host.id },
        { name: "Juno", multiplayerParticipantId: guest.id, rulesetSheet: { v: 1, build: juno } },
      ],
    });
    const store = createMultiplayerRoomStore(db, chatId, room.roomId, room.epoch);
    const request = {
      type: "game-item",
      roundId: room.round.id,
      sequence: 0,
      operationId: "use_poultice",
      version: roomItemControl(potion).version,
      command: { op: "use" },
    } as const;
    await assert.rejects(store.action(guest.id, { ...request, version: roomItemControl(other).version }), {
      code: "stale-action",
    });
    await store.change((current) => {
      current.generations = current.maxGenerations;
    });
    await assert.rejects(store.action(guest.id, request), { code: "busy" });
    const capped = await store.read();
    assert.deepEqual(capped.room.round!.submissions, {});
    assert.equal((capped.metadata.gameInventory as GameInventoryStack[])[0]!.quantity, 2);
    await store.change((current) => {
      current.generations = 0;
    });
    assert.equal((await store.action(guest.id, request)).claim, null);
    assert.ok((await store.action(guest.id, request)).duplicate);
    const saved = await store.read();
    assert.deepEqual(
      (saved.metadata.gameInventory as GameInventoryStack[]).map((stack) => stack.quantity),
      [1, 2],
    );
    const live = JSON.parse((await states.getLatest(chatId))!.rulesetLive as string);
    assert.ok(live.juno.pools.grit.value > 0 && !live.dawn);
    // The host last saw Juno at zero. A live edit in the same round must merge only Dawn's pool.
    assert.equal(saved.room.round!.id, request.roundId);
    // Before the next poll, even editing a different pool on Juno's sheet would replace
    // her healed Grit. A stale base or missing base must leave her current sheet intact.
    const expected = { pools: { grit: { value: 0 } } };
    for (const base of [undefined, { roomId: room.roomId, expected }, { roomId: "old_room", expected: live.juno }]) {
      const stale = await app.inject({
        method: "POST",
        url: "/game/inventory/live",
        payload: { chatId, character: "Juno", room: base, live: { pools: { ...expected.pools, mana: { value: 5 } } } },
      });
      assert.equal(stale.statusCode, 409, stale.body);
      assert.deepEqual(JSON.parse((await states.getLatest(chatId))!.rulesetLive as string), live);
    }
    const dawn = { pools: { grit: { value: 1 } } };
    const edit = await app.inject({
      method: "POST",
      url: "/game/inventory/live",
      payload: { chatId, character: "Dawn", room: { roomId: room.roomId, expected: null }, live: dawn },
    });
    assert.equal(edit.statusCode, 200, edit.body);
    assert.deepEqual(edit.json().rulesetLive, { ...live, dawn });
    assert.deepEqual(JSON.parse((await states.getLatest(chatId))!.rulesetLive as string), { ...live, dawn });
    const updated = { ...live.juno, pools: { ...live.juno.pools, mana: { value: 5 } } };
    const refreshed = await app.inject({
      method: "POST",
      url: "/game/inventory/live",
      payload: { chatId, character: "Juno", room: { roomId: room.roomId, expected: live.juno }, live: updated },
    });
    assert.equal(refreshed.statusCode, 200, refreshed.body);
    assert.deepEqual(refreshed.json().rulesetLive, { juno: updated, dawn });
    assert.match(saved.room.round!.submissions[guest.id]!.itemResult!, /Juno uses Poultice/);
    await assert.rejects(
      store.action(guest.id, {
        type: "pass",
        roundId: room.round.id,
        sequence: 1,
        submissionRevision: 1,
        operationId: "skip_item",
      }),
      { code: "stale-action" },
    );
    assert.equal((await post({ chatId, stackId: other.id })).statusCode, 409);
    const hostUse = { ...request, version: roomItemControl(other).version, operationId: "host_use" };
    await assert.rejects(store.action(host.id, { ...hostUse, version: roomItemControl(potion).version }), {
      code: "stale-action",
    });
    const { claim } = await store.action(host.id, hostUse);
    assert.ok(claim);
    assert.ok((await store.action(host.id, hostUse)).duplicate);
    assert.deepEqual(
      ((await store.read()).metadata.gameInventory as GameInventoryStack[]).map((stack) => stack.quantity),
      [1, 1],
    );
    const turns = await chats.listMessages(chatId);
    assert.ok(turns.some((m) => m.content.includes("Dawn uses Poultice")));
    const played = turns.find((m) => m.content.includes("Juno uses Poultice"))!;
    assert.match(played.content, /\[item_used\]\nJuno uses Poultice/);
    assert.equal(
      roomUserText(played.content),
      "I use my Poultice.",
      "the GM sees the result, other guests do not see private pool values",
    );

    // A paid move survives the loss of its seat or listener, even though no
    // other player has acted. Ordinary drafts are still discarded.
    for (const exit of ["kick", "stop", "restart", "fight"] as const) {
      const otherChat = await newGame(saved.metadata.gameInventory as GameInventoryStack[]);
      const copy = structuredClone(saved.room);
      const pending = copy.round!;
      const actor = exit === "fight" ? host : guest;
      if (exit === "fight") {
        pending.submissions[host.id] = {
          ...pending.submissions[guest.id]!,
          operationId: hostUse.operationId,
          itemResult: "Dawn uses Poultice.",
        };
        delete pending.submissions[guest.id];
      } else {
        const idle = createRoomParticipant("Waiting", { name: "Sage", description: "" });
        copy.participants.push(idle);
        pending.requiredParticipantIds.push(idle.id);
        pending.submissions[host.id] = {
          operationId: "ordinary",
          text: "An uncommitted move.",
          revision: 0,
          pass: false,
        };
      }
      await chats.patchMetadata(otherChat, { multiplayer: copy });
      const isolated = createMultiplayerRoomStore(db, otherChat, copy.roomId, copy.epoch);
      if (exit === "kick") {
        await isolated.kick(guest.id);
        await isolated.kick(guest.id);
        assert.ok(!(await isolated.read()).room.participants.some((one) => one.id === guest.id));
        await isolated.stop();
      } else if (exit === "stop") {
        await isolated.stop();
        await assert.rejects(isolated.stop(), { code: "room-ended" });
      } else if (exit === "restart") {
        const { MultiplayerService } = await import("../../../packages/server/src/services/multiplayer/service.js");
        const { createAppSettingsStorage } =
          await import("../../../packages/server/src/services/storage/app-settings.storage.js");
        await createAppSettingsStorage(db).set("multiplayer", "true");
        for (let attempt = 0; attempt < 2; attempt++) {
          const restarted = new MultiplayerService({ db, available: true, tls: () => null, abortGeneration() {} });
          await restarted.initialize();
          assert.equal(await restarted.hostState(), null);
          await restarted.close();
        }
      } else {
        assert.ok(await isolated.fightResult("Won the fight.", { roomId: copy.roomId, roundId: pending.id }));
        await isolated.stop();
      }
      const recorded = (await chats.listMessages(otherChat)).filter((m) => m.role === "user");
      assert.equal(recorded.length, exit === "fight" ? 2 : 1, exit);
      const used = recorded.find((m) => m.content.includes("[item_used]"))!;
      assert.ok(used?.content.includes(actor.persona.name + " uses Poultice"), exit);
      const extra = typeof used.extra === "string" ? JSON.parse(used.extra) : used.extra;
      assert.equal(extra.personaSnapshot.name, actor.persona.name);
      assert.deepEqual(extra.multiplayer, {
        participantId: actor.id,
        operationId: pending.submissions[actor.id]!.operationId,
      });
      assert.equal((await isolated.read()).room.status, "ended");
      if (exit === "fight") assert.equal(recorded.at(-1)?.content, "Won the fight.");
    }

    // Use and inventory effects compose on the visible sheet. The consumed salve
    // kept a condition on its user until it left their bag.
    for (const inRoom of [false, true]) {
      const salve = { ...potion, id: "st-salve", item: "outfitter/ember-salve", name: "Ember salve", quantity: 1 };
      const burning = await newGame([salve]);
      await states.updateLatest(burning, {
        rulesetLive: {
          juno: { pools: { grit: { value: 0 } }, conditions: ["wounded"], wornFrom: { wounded: salve.id } },
          dawn: { pools: { grit: { value: 7 } } },
        },
      });
      let response;
      if (inRoom) {
        await chats.patchMetadata(burning, {
          multiplayer: room,
          gameSessionStatus: "active",
          gameCharacterCards: [
            { name: "Dawn", multiplayerParticipantId: host.id },
            { name: "Juno", multiplayerParticipantId: guest.id, rulesetSheet: { v: 1, build: juno } },
          ],
        });
        const roomStore = createMultiplayerRoomStore(db, burning, room.roomId, room.epoch);
        const use = { ...request, version: roomItemControl(salve).version };
        await roomStore.action(guest.id, use);
        assert.ok((await roomStore.action(guest.id, use)).duplicate);
      } else {
        const result = await post({ chatId: burning, stackId: salve.id });
        assert.equal(result.statusCode, 200, result.body);
        response = result.json().rulesetLive;
      }
      const after = JSON.parse((await states.getLatest(burning))!.rulesetLive as string);
      assert.equal(after.juno.pools.grit.value, 3, "five healed, two lost to touch");
      assert.equal(after.juno.wornFrom, undefined);
      assert.ok(!after.juno.conditions?.includes("wounded"));
      assert.deepEqual(after.dawn, { pools: { grit: { value: 7 } } });
      if (!inRoom) assert.deepEqual(response, after, "the response carries the final sheet");
    }
  }

  // ── The Game Master's tag ──
  {
    const context = { definition: ember, packageId: null, cards: [{ name: "Juno", build: juno }], playerName: null };
    const stacks: GameInventoryStack[] = [
      { id: "st-poultice", name: "Poultice", item: "outfitter/poultice", quantity: 3, holder: "Juno" },
    ];
    const party = { members: ["Juno"] };
    const base = { juno: { pools: { grit: { value: 2 } } } };
    const tell = (content: string, seed = 11) => {
      const user = gameInventoryItemUser(context as never, emberBook.itemOf, base, seed);
      return { ...applyGameInventoryTags(content, stacks, party, undefined, emberBook, user.useItem), user };
    };
    const once = tell(`She presses it on. [inventory: action="use" item="Poultice" who="Juno"]`);
    assert.equal(once.stacks[0]!.quantity, 2);
    assert.equal(once.user.used(), true);
    const [answer] = readResolvedInventoryTags(once.content);
    assert.deepEqual(
      answer && { action: answer.action, item: answer.item, count: answer.count, ok: answer.ok, now: answer.now },
      { action: "use", item: "Poultice", count: 1, ok: true, now: 2 },
    );
    assert.match(once.content, /note="Juno uses Poultice: heals \d \(Grit \d+\/\d+[^"]*\)\. 2 left\."/);
    const grit = readRulesetLive(ember, juno, once.user.live().juno).pools.find((pool) => pool.key === "grit")!.value;
    assert.ok(grit > 2, "the sheet the turn saves has the heal");
    assert.deepEqual(once.journal, [{ item: "Poultice", action: "used", quantity: 1 }]);
    // Worked out again from the same seed, it rolls the same: the preview and the saved reply agree.
    assert.equal(tell(`She presses it on. [inventory: action="use" item="Poultice" who="Juno"]`).content, once.content);
    // Two at once, and more than there are.
    const twice = tell(`[inventory: action="use" item="Poultice" who="Juno" count="5"]`);
    assert.equal(twice.stacks.length, 0);
    assert.equal(readResolvedInventoryTags(twice.content)[0]!.count, 3);
    // Nothing to use it with, or nothing held.
    const bare = applyGameInventoryTags(
      `[inventory: action="use" item="Poultice" who="Juno"]`,
      stacks,
      party,
      undefined,
      emberBook,
    );
    assert.match(bare.content, /result="refused" reason="cannot-use"/);
    assert.match(tell(`[inventory: action="use" item="Hand axe" who="Juno"]`).content, /reason="none-held"/);
    assert.match(
      tell(`[inventory: action="use" item="Poultice"]`).content,
      /reason="none-held"/,
      "not in the player's bag",
    );
    // Written as a bare word, as the Game Master sometimes does, it is still a use.
    assert.equal(
      readResolvedInventoryTags(tell(`[inventory: use item="Poultice" who="Juno"]`).content)[0]?.action,
      "use",
    );
  }

  // ── The block, and the prompt ──
  {
    assert.ok(RESERVED_GM_TAG_NAMES.includes("item_used"));
    const sent = "I use my Poultice.\n\n[item_used]\nJuno uses Poultice: heals 4 (Grit 6/11). 1 left.\n[/item_used]";
    assert.equal(stripEngineResultBlocks(sent).trim(), "I use my Poultice.");
    assert.equal(stripGmTags(sent).trim(), "I use my Poultice.");
    assert.equal(
      stripEngineResultBlocks("[combat_result]\nWon.\n[/combat_result] After [item_used]x[/item_used]").trim(),
      "After",
    );
    const reminder = (definition: RulesetDefinition) =>
      buildGmFormatReminder({ hasSceneModel: true, ruleset: definition } as never);
    assert.match(reminder(ember), /\[inventory: action="use" item="Name" who="Name"\]/);
    assert.match(reminder(ember), /\[item_used\] block/);
    const noItems = parsedOrThrow(
      variant(emberText, (doc) => {
        doc.catalogs = doc.catalogs.filter((catalog: { holds?: string }) => catalog.holds !== "items");
      }),
      "Ember Roads without a catalog of items",
    );
    assert.doesNotMatch(reminder(noItems), /action="use"/);
  }

  console.log(
    "Ruleset item use outside a fight: restore at import, the 1.60 gate, restore in a fight and the picker, a use on its user or aimed away, refusals, the Use route, the Game Master's tag, the block and the prompt passed.",
  );
} finally {
  await app.close();
  await closeDB();
  rmSync(dataDir, { recursive: true, force: true });
}
