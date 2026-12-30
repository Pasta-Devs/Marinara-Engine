// In a fight the Game Master tells, the Engine's tactics list what each foe the story named would likely do next.
import { describeSheetWounds } from "../../../packages/client/src/components/game/GameRulesetSheet.js";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  applySheetCommandTags,
  defaultRulesetSheetBuild,
  parseRulesetDefinition,
  toldFoeCreature,
  toldFoeStandIns,
  toldFoesLeft,
  type RulesetCatalogEntriesById,
} from "../../../packages/shared/src/index.js";
import { runNamedCases } from "../fixtures/named-cases.js";
import { makeTempStore } from "../fixtures/temp-store.js";

const store = makeTempStore("narrated-foes");
const {
  narratedCompanionsText,
  narratedDownText,
  narratedFightNow,
  narratedFoughtText,
  narratedFoesLikely,
  narratedPoolAttacksText,
  narratedFoesPromptText,
  narratedHarmText,
  narratedSavesThrown,
  toldCreatures,
} = await import("../../../packages/server/src/services/game/narrated-foes.service.js");

const parsed = parseRulesetDefinition(
  JSON.parse(readFileSync(new URL("../../../docs/development/ruleset-5e-2014.example.json", import.meta.url), "utf8")),
);
assert.ok(parsed.ok);
const { definition } = parsed;
const bestiary: RulesetCatalogEntriesById = {};
for (const catalog of definition.catalogs ?? [])
  if (catalog.holds === "creatures")
    bestiary[catalog.id] = (catalog as unknown as { entries: RulesetCatalogEntriesById[string] }).entries;
const creatures = toldCreatures(definition, bestiary);
const [first, second] = creatures;
const build = defaultRulesetSheetBuild(definition);
const party = {
  definition,
  cards: ["Ada", "Bo"].map((name) => ({ name, build })),
  rawCards: ["Ada", "Bo"].map((name) => ({ name, rulesetSheet: { v: definition.sheet.version, build } })),
  playerName: "Ada",
  live: null,
  partyCatalogs: {},
  bestiary,
  creatures,
  difficulty: "normal",
};
const fight = narratedFightNow([`[foes: ${first!.label}; 2 ${second!.label} (hurt)] [state: combat]`])!;
const likely = narratedFoesLikely(fight, party);

try {
  await runNamedCases([
    {
      name: "the fight is read from the replies",
      run: async () => {
        // The fight that is on, from the replies: its foes as last written, how hurt they are, and none once it is over.
        const start = "They charge. [foes: 3 raiders; Vance the Red] [state: combat]";
        assert.equal(narratedFightNow(["A calm road. [state: exploration]"]), null);
        assert.equal(
          narratedFightNow(["Steel rings. [state: combat]"]),
          null,
          "a fight whose foes nobody named is left be",
        );
        const on = narratedFightNow([
          start,
          "One falls. [foes: 2 raiders (hurt); Vance the Red (badly hurt)]",
          "They circle.",
        ])!;
        assert.deepEqual(
          on.foes.map(({ name, count, left }) => [name, count, left]),
          [
            ["raiders", 2, 0.6],
            ["Vance the Red", undefined, 0.25],
          ],
        );
        assert.equal(on.round, 3);
        // Who is out of it is remembered until it ends, also under a shorter name.
        assert.deepEqual(on.out, ["raider"]);
        const fallen = "Both wolves lie still. [foes: the knight (hurt)]";
        const outOf = (...pages: string[]) =>
          narratedFightNow(["[state: combat] [foes: 2 eye-wolves; Rotted knight]", ...pages])!.out;
        assert.deepEqual(outOf(fallen), ['2 of the kind "eye-wolf"']);
        assert.deepEqual(outOf(fallen, "[state: exploration]", start), []);
        assert.equal(narratedFightNow([start, "They run. [state: exploration]", "Quiet."]), null);
      },
    },
    {
      name: "a name means a creature of its kind",
      run: async () => {
        // Who a name means: no dragon for a red-haired man, and nobody at all for a beast the ruleset does not have.
        const kinds = [
          { label: "Young red dragon", type: "dragon" },
          { label: "Street thug", type: "person" },
        ];
        assert.equal(toldFoeCreature("Vance the Red", kinds), undefined);
        assert.deepEqual(toldFoeStandIns("Vance the Red", kinds), [kinds[1]]);
        assert.deepEqual(toldFoeStandIns("a wolf", kinds), []);
        // A Guardian Naga guards nothing of the kind, and a person told by their work alone is a person.
        const guards = [
          { label: "Guardian Naga", type: "monstrosity" },
          { label: "Hunter Shark", type: "beast" },
          { label: "Guard", type: "humanoid" },
        ];
        for (const name of ["Serrik Vane", "knife-man", "two gatekeepers", "Red Sash crossbowmen"])
          assert.deepEqual(toldFoeStandIns(name, guards), [guards[2]], name);
        assert.equal(toldFoeCreature("the town guard", guards), guards[2]);
      },
    },
    {
      name: "every foe has its likely moves",
      run: async () => {
        assert.equal(likely.length, 2, "every foe is weighed, not only the one whose turn it is");
        for (const foe of likely) {
          assert.ok(foe.moves.length >= 1 && foe.moves.length <= 3);
          assert.match(foe.moves[0]!, /at (?:Ada|Bo)/u);
          // the dice of the move are thrown for the Game Master, one by one for several of a kind
          assert.match(foe.moves[0]!, /\[dice thrown: .*(?:hurt|missed|did not hurt) /u);
        }
        assert.deepEqual(narratedFoesLikely(fight, party), likely, "asked again, it says the same");
        // Named with what they are once, they stay that when a later reply names them alone, with the same health all along
        //.
        {
          const start = `[foes: Garrick Thorne (${first!.label.toLowerCase()}, a scarred face); Tam] [state: combat]`;
          const pages = ["[foes: Garrick Thorne; Tam]", "[foes: Garrick Thorne (hurt); Tam]", "[foes: Garrick Thorne]"];
          const seen = pages.map((_, at) => {
            const now = narratedFightNow([start, ...pages.slice(0, at + 1)])!;
            assert.equal(now.foes[0]!.kind, first!.label.toLowerCase());
            return narratedFoesLikely(now, party).find((one) => one.name === "Garrick Thorne")!;
          });
          assert.ok(seen.every((one) => one.creature === first!.label && one.health!.max === seen[0]!.health!.max));
          assert.equal(narratedFightNow(["[foes: Tam (hurt, 3 of 9 left)] [state: combat]"])!.foes[0]!.kind, undefined);
        }
        const text = narratedFoesPromptText(likely);
        assert.match(text, /LIKELY TO DO NEXT/u);
        assert.match(text, /- each of the 2 /u);
        assert.equal(narratedFoesPromptText([]), "");
        assert.match(narratedHarmText(definition), /op="damage" pool="Hit points" amount="N" from="Enemy: Attack"/iu);
        {
          const cards = ["Ada", "Bo"].map((name) => ({ name })) as never;
          assert.match(narratedCompanionsText({ cards, playerName: "Ada" }), /COMPANIONS\. Bo fights beside/u);
          assert.equal(narratedCompanionsText({ cards: [{ name: "Ada" }] as never, playerName: "Ada" }), "");
        }
      },
    },
    {
      name: "who is out, dying or left",
      run: async () => {
        // Whoever the list says is out of the fight is no longer in it, and each hurt one keeps its own health.
        {
          const told = (foes: string) =>
            narratedFightNow([`[state: combat] [foes: ${foes}]`])?.foes.map(
              ({ name, count, left }) => `${count ?? 1} ${name} ${Math.round(left * 100)}`,
            ) ?? null;
          assert.deepEqual(told("raider (3 of 6 health left); raider"), ["1 raider 50", "1 raider 100"]);
          assert.deepEqual(told("2 raiders (3 of 6, 6 of 6 health left)"), ["1 raider 50", "1 raider 100"]);
          assert.deepEqual(told("raider (dead); Vance the Red (0 of 9 health left); cur"), ["1 cur 100"]);
          assert.deepEqual(told("3 goblins (one down)"), ["2 goblins 100"]);
          assert.deepEqual(told("2-3 goblins"), ["3 goblins 100"]);
          assert.deepEqual(told("whatever goblins still stand"), ["1 goblins 100"]);
          assert.equal(told("raider (dead)"), null);
          // a bracket without a number keeps what the reply before it said
          const kept = narratedFightNow([
            "[state: combat] [foes: Rusk (3 of 6 health left)]",
            "[foes: Rusk (less your blow)]",
          ]);
          assert.equal(kept!.foes[0]!.left, 0.5);
          // after the fight, those who were in it are all there were
          const over = [
            "[state: combat] [foes: Rusk; 2 raiders]",
            "[foes: Rusk; raider]",
            "[state: dialogue] He gives up.",
          ];
          assert.match(
            narratedFoughtText(over),
            /before its last reply: raider\.\n- In it to the end: Rusk; raider\./u,
          );
          assert.equal(narratedFoughtText(over.slice(0, 2)), "");
          assert.equal(narratedFoughtText([...over, "a", "b", "c", "d"]), "");
          assert.equal(told("none"), null);
        }
        // Whoever has no health left lies there, and the Engine throws the dying saves: one a reply on top of what the sheet
        // counts, always the same one, and marks it there itself.
        {
          const cards = [{ name: "Ada", build }] as never;
          const at = (hp: number, live: object = {}) =>
            ({ definition, cards, live: { ada: { pools: { hp: { value: hp } }, ...live } } }) as never;
          const page = ["Ada falls."];
          assert.doesNotMatch(narratedDownText(at(3), page), /^- Ada/mu, "nobody lies there with health left");
          assert.deepEqual(narratedSavesThrown(at(3), page), []);
          assert.match(
            narratedDownText(at(0), page),
            /^- Ada .*(?:The death save thrown for this reply is a \d+, |they come to)/mu,
          );
          assert.deepEqual(narratedSavesThrown(at(0), page), narratedSavesThrown(at(0), page));
          // Reply after reply, the sheet takes what was thrown, failures too, until it is decided.
          let live: object = { ada: { pools: { hp: { value: 0 } } } };
          let failed = 0;
          let decided = "";
          for (let reply = 0; reply < 12 && !decided; reply++) {
            const [save] = narratedSavesThrown(
              { definition, cards, live } as never,
              Array.from({ length: reply + 1 }, () => "The fight goes on."),
            );
            assert.ok(save, "a save each reply");
            const told = applySheetCommandTags(save.sheet, {
              definition,
              cards,
              playerName: "Ada",
              live: live as never,
              savesFailed: { ada: save.failures },
            });
            assert.equal(told.outcomes[0]?.ok, true, told.outcomes[0]?.tag);
            // The player is told what was thrown, whatever it changed.
            const [line] = describeSheetWounds(
              told.outcomes[0]!.tag,
              ((key: string, values: { roll: number }) => `${key} ${values.roll}`) as never,
            );
            assert.equal(line, `game.ruleset.sheet.wound.dyingSave ${save.last}`);
            failed = Math.max(failed, save.failures);
            live = told.live;
            if (save.out !== "dying") decided = save.out;
          }
          assert.ok(decided, "decided after a few replies");
          assert.deepEqual(
            narratedSavesThrown({ definition, cards, live } as never, page),
            [],
            "and no more are thrown",
          );
          // More failures than were thrown are still nobody's to write.
          const more = applySheetCommandTags('[sheet: who="Ada" op="track" track="Death save failures" to="2"]', {
            definition,
            cards,
            playerName: "Ada",
            live: { ada: { pools: { hp: { value: 0 } } } } as never,
            savesFailed: { ada: 1 },
          });
          assert.equal(more.outcomes[0]?.ok, false);
        }
        // The same for the player, in words: who is left and how hurt, and nobody once the fight is over.
        {
          const on = "[foes: 2 raiders; Vance (4 of 11 health left)] [state: combat]";
          const told = [
            { name: "raiders", count: 2, left: 1 },
            { name: "Vance", left: 4 / 11 },
          ];
          assert.deepEqual(toldFoesLeft(["[state: exploration]", on, "They circle. [state: combat]"]), told);
          assert.deepEqual(toldFoesLeft([on, "It is over. [state: exploration]", "Night falls."]), []);
          assert.deepEqual(toldFoesLeft([on, "[foes: none] [state: combat]"]), []);
        }
        // A foe keeps the full health the story first gave it, however it is called a page later.
        {
          const later = narratedFightNow([
            "[foes: Crossbowman (11 of 11 health left); Rusk (20 of 20)] [state: combat]",
            "[foes: the wounded crossbowman (20 of 32 health left); Rusk (less your blow)]",
          ])!;
          assert.deepEqual(
            later.foes.map(({ full }) => full),
            [11, 20],
          );
          // The hurt Rusk under a fuller name is no fresh foe, and a wolf is not measured by the dire wolf before it.
          const renamed = narratedFightNow([
            "[foes: Rusk (7 of 11); dire wolf (10 of 30)] [state: combat]",
            "[foes: the wounded Rusk (less your blow); wolf (5 of 11)]",
          ])!;
          assert.deepEqual(
            renamed.foes.map(({ left, full }) => [left, full]),
            [
              [7 / 11, 11],
              [5 / 11, 11],
            ],
          );
          assert.deepEqual(narratedFightNow(["[foes: bandits] [state: combat]", "[foes: 2 bandits]"])!.out, []);
        }
      },
    },
    {
      name: "dice pools have their harm told",
      run: async () => {
        // In a system of dice pools each blow of the party comes with what it does by the successes of its attack, with the foe's
        // soak off it.
        {
          const pools = parseRulesetDefinition(
            JSON.parse(
              readFileSync(new URL("../../../docs/examples/rulesets/gravewatch.json", import.meta.url), "utf8"),
            ),
          );
          assert.ok(pools.ok);
          const kinds: RulesetCatalogEntriesById = {};
          for (const catalog of pools.definition.catalogs ?? [])
            if (catalog.holds === "creatures")
              kinds[catalog.id] = (catalog as unknown as { entries: RulesetCatalogEntriesById[string] }).entries;
          const known = toldCreatures(pools.definition, kinds);
          const bare = defaultRulesetSheetBuild(pools.definition);
          const spade = { name: "Spade", rating: "sinew", trade: "dig", dice: "2d10", harm: "tearing" };
          const sheet = { ...bare, lists: { ...bare.lists, arms: [spade] } };
          const watch = {
            ...party,
            definition: pools.definition,
            cards: [{ name: "Ada", build: sheet }],
            rawCards: [{ name: "Ada", rulesetSheet: { v: pools.definition.sheet.version, build: sheet } }],
            bestiary: kinds,
            creatures: known,
          };
          const now = narratedFightNow([`[foes: ${known[0]!.label}] [state: combat]`])!;
          const blows = narratedPoolAttacksText(now, watch);
          const harms = [...blows.matchAll(/: (\d+(?:\/\d+){4})[.;]/gu)].map((match) =>
            match[1]!.split("/").map(Number),
          );
          assert.ok(harms.length > 0, blows);
          for (const harm of harms)
            assert.deepEqual(
              harm,
              [...harm].sort((a, b) => a - b),
              "more successes never do less",
            );
          assert.equal(narratedPoolAttacksText(now, watch), blows, "asked again, it says the same");
          assert.equal(
            narratedPoolAttacksText(fight, party),
            "",
            "a system without pools has its damage told elsewhere",
          );
        }
      },
    },
    {
      name: "a creature keeps its type, and a long list its health",
      run: async () => {
        const [[catalog, entries]] = Object.entries(bestiary).filter(([, all]) =>
          all.some(({ creature }) => creature),
        ) as never as [[string, Array<{ creature?: object }>]];
        const beasts = entries.map((entry) => ({
          ...entry,
          creature: entry.creature && { ...entry.creature, type: "beast" },
        }));
        const typed = toldCreatures(definition, { [catalog]: beasts } as never);
        assert.ok(typed.length > 0 && typed.every(({ type }) => type === "beast"));
        const names = Array.from(
          { length: 8 },
          (_, at) =>
            `Foe number ${at + 1} of the long and winding company of the black banner under the hill (7 of 11 health left)`,
        );
        const long = narratedFightNow([`[foes: ${names.join("; ")}] [state: combat]`])!;
        assert.equal(long.foes.length, 8);
        assert.ok(long.foes.every(({ left }) => left === 7 / 11));
        assert.equal(
          narratedFightNow(["[foes: Troll (1 of 200 health left)] [state: combat]"])!.foes[0]!.left,
          1 / 200,
        );
      },
    },
  ]);
} finally {
  await store.remove();
}
