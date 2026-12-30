// In a fight the Game Master tells, the Engine throws the round beforehand and writes what it did: the story names what the
// party does with [act: ...], and no wound, cost or foe's health is left to the Game Master.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  applySheetCommandTags,
  defaultRulesetSheetBuild,
  parseRulesetDefinition,
  type RulesetCatalogEntriesById,
} from "../../../packages/shared/src/index.js";
import { runNamedCases } from "../fixtures/named-cases.js";
import { makeTempStore } from "../fixtures/temp-store.js";

const store = makeTempStore("narrated-round");
const { narratedFightNow, narratedRound, toldCreatures } =
  await import("../../../packages/server/src/services/game/narrated-foes.service.js");
const { askedFor, askedOfEach, heldRead, toldFoesHeld, toldRoundText, writeToldRound } =
  await import("../../../packages/server/src/services/game/narrated-round.service.js");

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
const [first] = creatures;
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
const kind = first!.label;
const page = `They charge. [foes: 2 ${kind}] [state: combat]`;
const fight = narratedFightNow([page])!;
const round = (await narratedRound(fight, party))!;

// A blow of the party: what the list said is taken from the foe it was aimed at, and shown with its dice.
const hitting = round.party[0]!.actions.find(
  (one) => one.side === "foe" && [...one.throws[0]!.at.values()].some(({ harm }) => harm > 0),
);
const blow = hitting ?? round.party[0]!.actions.find((one) => one.side === "foe")!;
const target = round.foes.find(({ id }) => (blow.throws[0]!.at.get(id)?.harm ?? 0) > 0) ?? round.foes[0]!;
const harm = blow.throws[0]!.at.get(target.id)?.harm ?? 0;
const shooting = structuredClone(round);
shooting.party[0]!.actions = [
  { ...blow, label: "Bow", strikes: 3, attack: true, shoots: { item: "Arrows", per: 1, held: 2 } },
];
const swinging = structuredClone(round);
const [foeOne, foeTwo] = swinging.foes;
foeOne!.value = foeOne!.max = foeTwo!.value = foeTwo!.max = 20;
const swing = (harm: number) => ({
  at: new Map(
    swinging.foes.map(({ id }) => [id, { said: `hit, ${harm}`, harm, sheet: [], cards: [], shown: { harm } }] as const),
  ),
  own: [],
});
swinging.party[0]!.actions = [
  {
    ...blow,
    label: "Sword",
    side: "foe",
    most: 1,
    strikes: 2,
    strike: undefined,
    attack: true,
    throws: [8, 5, 7, 3].map(swing),
  },
  {
    ...blow,
    label: "Surge",
    side: "self",
    most: 1,
    strikes: 1,
    strike: undefined,
    more: true,
    throws: [{ at: new Map(), own: [] }],
  },
];
const sword = (at: string) => `[act: who="Ada" does="Sword" at="${at}"]`;
const after = (reply: string) => writeToldRound(swinging, reply).shown.foes.map(({ left: now }) => now);
swinging.party[0]!.actions.push({ ...blow, label: "Shove", side: "foe", strikes: 1, main: true, strike: true });
const mending = structuredClone(round);
mending.party[0]!.actions = [
  {
    ...blow,
    label: "Mend",
    side: "friend",
    most: 1,
    strikes: 1,
    throws: [
      {
        at: new Map([
          ["party1", { said: "", harm: 0, sheet: [], cards: [] }],
          [mending.party[1]!.id, { said: "heals 4", harm: -4, sheet: ["[healed]"], cards: [], passing: ["Blessed"] }],
        ]),
        own: ['[sheet: who="Ada" op="note" field="Concentrating on" value="Mend"]'],
      },
    ],
  },
];

try {
  await runNamedCases([
    {
      name: "a round is thrown once and written as it was thrown",
      run: async () => {
        assert.ok(round, "a ruleset with fights on numbers has its rounds thrown");
        assert.deepEqual(
          round.foes.map(({ name }) => name),
          [`${kind} 1`, `${kind} 2`],
          "each of a kind is one of its own",
        );
        assert.deepEqual(await narratedRound(fight, party), round, "the same page always throws the same");
        assert.ok(askedFor("casts fire bolt, and shield if attacked", "End Fire Shield (warm)"));
        assert.ok(!askedFor("casts fire bolt, and shield if attacked", "End Fire Shield (warm)", true));
        const text = toldRoundText(round);
        for (const { name, max } of round.foes) assert.ok(text.includes(`- ${name} (health ${max}):`));

        const told = writeToldRound(
          round,
          `She strikes. [act: who="Ada" does="${blow.label}" at="${target.name}"] [sheet: who="Bo" op="damage" amount="99" from="${kind.split(" ")[0]}: Claws"]`,
        );
        assert.doesNotMatch(
          told.content,
          /\[act:|amount="99"/u,
          "the reply's own numbers for a foe's blow are dropped",
        );
        assert.match(told.content, /\[skill_check: skill="[^"]+" dc="\d+" rolls=/u);
        const left = Math.max(0, target.value - harm);
        if (left > 0) assert.ok(told.content.includes(`${target.name} (${left} of ${target.max} health left)`));
        else assert.ok(!told.content.includes(`${target.name} (`));
        assert.equal(told.over, false);
        // The next page counts on from there.
        const next = (await narratedRound(narratedFightNow([page, told.content])!, party))!;
        if (left > 0) assert.equal(next.foes.find(({ name }) => name === target.name)!.value, left);

        // Every standing foe's harm reaches the sheets, and a foe who left does nothing.
        const thrown = round.foes.flatMap(({ effects }) => effects.flatMap(({ sheet }) => sheet));
        const quiet = writeToldRound(round, "They wait.");
        assert.equal(quiet.sheet, thrown.join(" "));
        const applied = applySheetCommandTags(quiet.sheet, {
          definition,
          cards: party.cards,
          playerName: "Ada",
          live: {},
        });
        assert.ok(
          applied.outcomes.every(({ ok }) => ok),
          JSON.stringify(applied.outcomes),
        );
        const gone = writeToldRound(round, `One runs. [foe_out: ${kind} 1]`);
        // (without the first one's blows nobody falls to the second's)
        assert.equal(
          gone.sheet,
          round.foes[1]!.effects.flatMap(({ sheet, healed }) => healed?.sheet ?? sheet).join(" "),
        );
        assert.ok(quiet.sheet.includes("Unconscious") && !gone.sheet.includes("Unconscious"));
        assert.ok(!gone.content.includes(`${kind} 1`) && gone.content.includes(`${kind} 2 (`));
        const all = writeToldRound(round, `Both run. [foe_out: ${kind} 1; ${kind} 2]`);
        assert.ok(all.over && all.content.includes("[state: exploration]") && all.sheet === "");
        // Somebody new joins those who stand; who is there already is not doubled.
        const more = writeToldRound(round, `A horn. [foes: 2 ${kind}; Vance the Red]`).content;
        assert.ok(more.includes("Vance the Red") && more.split("[foe_state")[0]!.split(`${kind} `).length === 3, more);

        // Whoever the ruleset has no creature for fights all the same.
        const strange = (await narratedRound(narratedFightNow([`[foes: ${kind}; Qworvath] [state: combat]`])!, party))!;
        assert.deepEqual(
          strange.foes.map(({ name }) => name),
          [kind, "Qworvath"],
        );
        assert.ok(strange.foes[1]!.max > 0 && strange.foes[1]!.does.length > 0);
      },
    },
    {
      name: "dying, shooting and swinging",
      run: async () => {
        // A friend whose dying is stopped without a point of health is stable on the sheet too, and that stays in the list
        // (Spare the Dying was told and nothing changed).
        const aidDoc = JSON.parse(
          readFileSync(new URL("../../../docs/development/ruleset-5e-2014.example.json", import.meta.url), "utf8"),
        );
        aidDoc.combat.contests.push({
          id: "first_aid",
          label: "First aid",
          budget: "action",
          attacker: { checks: ["might"] },
          difficulty: 1,
          targets: "ally",
          targetDying: true,
          onWin: { stabilizes: true },
        });
        const aidRules = parseRulesetDefinition(aidDoc);
        assert.ok(aidRules.ok, JSON.stringify(!aidRules.ok && aidRules.issues));
        const lying = { bo: { pools: { hp: { value: 0 } }, conditions: ["unconscious"] } };
        const tended = (await narratedRound(fight, {
          ...party,
          definition: aidRules.definition,
          live: lying as never,
        }))!;
        assert.equal(tended.party.find(({ name }) => name === "Bo")!.down, true);
        const aided = writeToldRound(tended, `She kneels. [act: who="Ada" does="First aid" at="Bo"]`);
        assert.match(aided.sheet, /who="Bo" op="track" track="[^"]+" to="3"/u);

        // What an attack shoots leaves the bag, never more than was in it.
        const act = '[act: who="Ada" does="Bow"]';
        assert.match(
          writeToldRound(shooting, `${act} ${act} ${act}`).content,
          /\[inventory: action="remove" item="Arrows" count="2" who="Ada"\]/u,
        );
        // A reply that tells its round twice acts once: a gift was paid for and healed twice.
        const twice = structuredClone(round);
        twice.party[0]!.actions = [{ ...blow, strikes: 1, main: true }];
        delete twice.turns;
        const blowOnce = `[act: who="Ada" does="${blow.label}"]`;
        assert.equal(
          writeToldRound(twice, `${blowOnce} ${blowOnce} ${blowOnce}`).shown.lines.filter(({ who }) => who === "Ada")
            .length,
          1,
        );
        // One command stands for every attack of an action, and commands past the actions somebody has are an attack each.
        // The player's list holds all of them, and a foe who is down is struck no more.
        assert.deepEqual(after(sword(foeOne!.name)), [7, 20], "both attacks at one");
        assert.deepEqual(after(sword(`${foeOne!.name}, ${foeTwo!.name}`)), [12, 15], "one at each");
        assert.deepEqual(after(`${sword(foeOne!.name)} ${sword(foeTwo!.name)}`), [12, 15], "a command for each attack");
        assert.deepEqual(
          after(`${sword(foeOne!.name)} [act: who="Ada" does="Surge"] ${sword(foeTwo!.name)}`),
          [7, 10],
          "one more action is one more command",
        );
        assert.deepEqual(
          after(`[act: who="Ada" does="Surge"] ${sword(foeOne!.name)}`),
          [0, 20],
          "one command with one more action makes the attacks of both",
        );
        // A shove takes the place of one of them.
        assert.deepEqual(
          after(`[act: who="Ada" does="Shove"] ${sword(foeOne!.name)}`),
          [12, 20],
          "a shove and one attack",
        );
        const listed = writeToldRound(swinging, sword(foeOne!.name)).shown.lines[0]!;
        assert.deepEqual(
          [listed.who, listed.what, listed.results.map(({ harm: did }) => did)],
          ["Ada", "Sword", [8, 5]],
        );
      },
    },
    {
      name: "healing, holding on and what lasts",
      run: async () => {
        // Healing a friend counts from the health they have, and help that names nobody goes to whoever needs it. What the fight
        // put on them ends with it.
        const mended = writeToldRound(mending, '[act: who="Ada" does="Mend"]');
        assert.ok(mended.sheet.includes("[healed]"));
        assert.match(mended.content, /\[foe_state: [^\]]*Bo = Blessed/u);
        const following = (await narratedRound(narratedFightNow([page, mended.content])!, party))!;
        assert.deepEqual(following.passing?.get("Bo"), ["Blessed"]);
        const finished = writeToldRound(following, "It is over. [state: exploration]").sheet;
        assert.match(finished, /who="Bo" op="condition" condition="Blessed" state="off"/u);
        assert.match(finished, /who="Ada" op="note" field="Concentrating on" value=""/u);
        // Something new to hold on to ends what was held on to before, for everybody it was on.
        {
          const again = structuredClone(mending);
          again.passing = new Map([
            ["Ada", ["Concentrating on: Shine"]],
            ["Bo", ["Shining"]],
          ]);
          again.party[0]!.holds = { note: "Concentrating on", conditions: ["Shining"] };
          const anew = writeToldRound(again, '[act: who="Ada" does="Mend"]');
          assert.match(anew.sheet, /who="Bo" op="condition" condition="Shining" state="off"/u);
          assert.doesNotMatch(anew.content, /Shining|Shine/u);
          assert.match(writeToldRound(again, "They wait.").content, /Ada = Concentrating on: Shine\b.*Bo = Shining/u);
        }
        // Two healings in one reply come to no more than the second of them may give.
        {
          const twice = structuredClone(mending);
          const bo = twice.party[1]!;
          bo.health = 3;
          const heals = (label: string, healed: number, most: number) => ({
            ...twice.party[0]!.actions[0]!,
            label,
            throws: [
              {
                at: new Map([
                  [
                    bo.id,
                    {
                      said: "",
                      harm: 0,
                      sheet: [`[sheet: who="Bo" op="restore" pool="Hit points" amount="${healed}"]`],
                      cards: [],
                      shown: { healed },
                      most,
                    },
                  ],
                ]),
                own: [],
              },
            ],
          });
          twice.party[0]!.actions = [heals("Mend", 4, 20), { ...heals("Share", 7, 10), more: true }] as never;
          const both = writeToldRound(
            twice,
            '[act: who="Ada" does="Mend" at="Bo"] [act: who="Ada" does="Share" at="Bo"]',
          );
          assert.deepEqual(
            both.shown.lines.flatMap(({ results }) => results.map(({ healed }) => healed)).filter(Boolean),
            [4, 3],
          );
          assert.match(both.sheet, /amount="4".*amount="3"/u);
        }
        // What lasts so many rounds is counted down, and an aim is over with the attack made after it.
        const aiming = {
          ...mending,
          passing: new Map([["Ada", ["Aiming for 9 rounds or one attack", "Blessed for 1 rounds"]]]),
        };
        aiming.party = structuredClone(mending.party);
        aiming.party[0]!.actions = [{ ...aiming.party[0]!.actions[0]!, attack: true }];
        const waited = writeToldRound(aiming, "They wait.");
        assert.match(waited.content, /Ada = Aiming for 8 rounds or one attack/u);
        assert.match(waited.sheet, /who="Ada" op="condition" condition="Blessed" state="off"/u);
        assert.doesNotMatch(waited.sheet, /condition="Aiming"/u);
        assert.match(
          writeToldRound(aiming, '[act: who="Ada" does="Mend" at="Bo"]').sheet,
          /who="Ada" op="condition" condition="Aiming" state="off"/u,
        );
        // A command written as brackets of its parts counts too.
        assert.equal(
          writeToldRound(aiming, "[Ada] [act] [Mend] [Bo] They wait.").sheet,
          writeToldRound(aiming, '[act: who="Ada" does="Mend" at="Bo"] They wait.').sheet,
        );
        // What a foe puts on somebody lasts through their next turn, and is written down until then.
        const struck = {
          ...mending,
          foes: mending.foes.map((foe) => ({
            ...foe,
            effects: [
              {
                member: mending.party[0]!.id,
                sheet: ['[sheet: who="Ada" op="condition" condition="Prone" state="on"]'],
                passing: [{ to: "Ada", items: ["Prone for 2 rounds"] }],
              },
            ],
          })),
        };
        const fallen = writeToldRound(struck, "They wait.");
        assert.match(fallen.content, /Ada = [^;\]]*Prone for 1 rounds/u);
        assert.match(
          writeToldRound({ ...mending, passing: new Map([["Ada", ["Prone for 1 rounds"]]]) }, "They wait.").sheet,
          /who="Ada" op="condition" condition="Prone" state="off"/u,
        );
      },
    },
    {
      name: "guards and turns of several actions",
      run: async () => {
        // What the party does first counts against the foes' blows: the same dice, thrown at somebody who dodges.
        const wary = round.foes.flatMap(({ effects }) => effects).find(({ unless }) => unless?.length);
        if (wary) {
          const [, who, label, on] = /^([^:]+):(.+)@(.+)$/u.exec(wary.unless![0]!.by)!;
          const nameOf = (id: string) => round.party.find((one) => one.id === id)!.name;
          const { sheet } = writeToldRound(round, `[act: who="${nameOf(who!)}" does="${label}" at="${nameOf(on!)}"]`);
          for (const tag of wary.unless![0]!.sheet) assert.ok(sheet.includes(tag));
        }
        assert.ok(
          round.party[0]!.actions.some(({ label }) => label === "Dodge"),
          "dodging is something to do in a told fight",
        );
        assert.ok(round.foes.every(({ does }) => !does.some((one) => one.startsWith("dodge"))));

        // Where a turn has several actions each attack is its own command, and the later ones follow the earlier.
        const threeDoc = structuredClone(
          JSON.parse(
            readFileSync(new URL("../../../docs/development/ruleset-5e-2014.example.json", import.meta.url), "utf8"),
          ),
        );
        threeDoc.combat.economy.budgets[0].count = 3;
        const threeRules = parseRulesetDefinition(threeDoc);
        assert.ok(threeRules.ok, JSON.stringify(!threeRules.ok && threeRules.issues));
        const armed = {
          ...build,
          lists: {
            ...build.lists,
            attacks: [
              { name: "Club", ability: "str", proficient: true, damage: "1d4", damage_type: "bludgeoning", reach: 5 },
            ],
          },
        };
        const three = (await narratedRound(fight, {
          ...party,
          definition: threeRules.definition,
          cards: party.cards.map((card) => ({ ...card, build: armed })),
          rawCards: ["Ada", "Bo"].map((name) => ({
            name,
            rulesetSheet: { v: definition.sheet.version, build: armed },
          })),
        }))!;
        assert.equal(three.turns, 3);
        assert.match(toldRoundText(three), /each of them has 3 actions/u);
        const often = three.party[0]!.actions.find(({ attack }) => attack)!;
        assert.equal(often.throws.length, 3);
        const each = [0, 1, 2].map((nth) => often.throws[nth]!.at.get(three.foes[0]!.id)?.harm ?? 0);
        const act3 = `[act: who="Ada" does="${often.label}" at="${three.foes[0]!.name}"]`;
        assert.equal(
          writeToldRound(three, `${act3} ${act3} ${act3}`).shown.foes[0]!.left,
          Math.max(0, three.foes[0]!.value - each.reduce((sum, one) => sum + one, 0)),
        );
      },
    },
    {
      name: "answers, holds and endings",
      run: async () => {
        // A shield that went up against a foe who fell first goes up against the next, and costs what it costs; a reaction is had
        // once a round.
        {
          const [one, two] = round.foes;
          const ada = round.party[0]!;
          const spend = `[sheet: who="Ada" op="spend" pool="1st-level slots" amount="1"]`;
          const shield = { by: "Ada", uses: "reaction", sheet: [spend] };
          const line = (what: string, answer?: true) => ({
            who: "Ada",
            what,
            results: [],
            ...(answer ? { answer } : {}),
          });
          const blow = {
            member: ada.id,
            sheet: [spend],
            lines: [line("Shield", true)],
            answers: [{ ...shield, line: line("Shield", true), lasts: true as const }],
          };
          const block = {
            member: ada.id,
            sheet: [],
            lines: [line("Block", true)],
            answers: [{ by: "Ada", uses: "reaction", sheet: [], line: line("Block", true) }],
            tired: { sheet: [], lines: [line("Hit")] },
          };
          const next = { member: ada.id, sheet: [], lines: [line("Miss")] };
          const after = writeToldRound(
            {
              ...round,
              party: [ada],
              foes: [
                { ...one!, effects: [blow] },
                { ...two!, effects: [next, block] },
              ],
            },
            `One falls. [foe_out: ${one!.name}]`,
          );
          assert.equal(after.sheet, spend);
          assert.deepEqual(
            after.shown.lines.map(({ what }) => what),
            ["Miss", "Shield", "Hit"],
          );
        }

        // What a foe is held by lasts as long as it says, a round less each time, and ends as it is hurt where the rules say so.
        {
          const foe = {
            ...round.foes[0]!,
            held: ["Asleep for 3 rounds", "Prone"],
            memory: ["stood first-fall", "used ability:1 2"],
            effects: round.foes[0]!.effects.map((one) => ({ ...one, passing: [], unless: [] })),
          };
          const quiet = { ...round, foes: [foe], wakes: ["Asleep"], party: [] };
          const page = writeToldRound(quiet, "They wait.").content;
          assert.match(page, /= Asleep for 2 rounds, Prone, stood first-fall, used ability:1 2\]/u);
          assert.deepEqual(toldFoesHeld(page).get(foe.name.toLowerCase()), [
            "Asleep for 2 rounds",
            "Prone",
            "stood first-fall",
            "used ability:1 2",
          ]);
          const last = writeToldRound(
            { ...quiet, foes: [{ ...foe, held: ["Asleep for 1 rounds"], memory: [] }] },
            "They wait.",
          );
          assert.ok(!last.content.includes("foe_state"));
          assert.deepEqual(heldRead("Held for 9 rounds with a save each round (Wisdom Save 15)"), {
            label: "Held",
            rounds: 9,
            saves: true,
            save: { label: "Wisdom Save", against: 15 },
          });
          assert.deepEqual(heldRead("Held for 10 rounds with a save each round"), {
            label: "Held",
            rounds: 10,
            saves: true,
          });
        }
        // A sentence that goes on about a friend is the friend's, not the player's character's.
        {
          const two = [
            { id: "ada", name: "Ada" },
            { id: "ben", name: "Ben Hollis" },
          ];
          const said = askedOfEach("Ben strikes the wolf. If a blow comes, he dodges. I aim.", two, "ada");
          assert.match(said.get("ben")!, /strikes.*dodges/u);
          assert.equal(said.get("ada")!.trim(), "i aim");
        }
        // "Knock it prone" asks for no "Knock out", and a longer name is heard by most of its words.
        assert.ok(!askedFor("ada shoves the ogre to knock it prone", "Knock out"));
        assert.ok(askedFor("ada takes aim", "Take aim"));
        assert.ok(askedFor("ada casts ray of frost at it", "Ray of Frost"));
        // A story that ends the fight while a foe it has struck at still stands, with no word that the foe is out of it, goes on.
        {
          const strike = sword(foeOne!.name);
          assert.equal(writeToldRound(swinging, `${strike} [state: exploration]`).over, false);
          // (nor where only the one who fell is said to be out of it)
          assert.equal(
            writeToldRound(swinging, `${strike} [foe_out: ${foeOne!.name}] [state: exploration]`).over,
            false,
          );
          assert.equal(writeToldRound(swinging, `${strike} [foe_out: all of them] [state: exploration]`).over, true);
          assert.equal(
            writeToldRound(swinging, `${strike} [foe_out: ${foeOne!.name}, ${foeTwo!.name}] [state: exploration]`).over,
            true,
          );
          assert.equal(writeToldRound(swinging, "They run. [state: exploration]").over, true);
        }
      },
    },
    {
      name: "saves, names and arrows",
      run: async () => {
        // ── What holds a foe is saved against by its own dice, and told ──
        {
          const save = definition.sheet.saves[0]!;
          const held = definition.sheet.live.conditions[0]!;
          const next = (against: number) =>
            `They wait. [foes: ${kind} 1; ${kind} 2] [foe_state: ${kind} 1 = ${held.label} for 5 rounds with a save each round (${save.label} ${against})]`;
          for (const [against, free] of [
            [99, false],
            [0, true],
          ] as const) {
            const after = (await narratedRound(narratedFightNow([page, next(against)])!, party))!;
            assert.equal(after.shaken?.length, 1);
            assert.equal(after.shaken![0]!.free, free);
            assert.equal(after.shaken![0]!.roll?.against, against);
            assert.match(toldRoundText(after), free ? /1 is no longer / : /1 is still /u);
            assert.equal(writeToldRound(after, "They wait.").shown.lines[0]!.what, held.label);
          }
        }
        // ── The number in a foe's name counts, and a punctuated name is a name ──
        {
          const [one, two] = swinging.foes.map(({ name }) => name);
          const both = writeToldRound(swinging, `${sword(one!)} [foe_out: ${one}]`);
          assert.equal(both.shown.foes.find(({ name }) => name === one)!.left, 0);
          const down = structuredClone(swinging);
          down.foes.find(({ name }) => name === one)!.value = 0;
          const late = writeToldRound(down, sword(one!));
          assert.equal(late.shown.lines[0]!.results[0]!.note, "alreadyDown");
          assert.equal(late.shown.foes.find(({ name }) => name === two)!.left, down.foes[1]!.value);
          const wanted = askedOfEach(
            "Shaun O'Brien swings the sword.",
            [
              { id: "a", name: "Ada" },
              { id: "b", name: "O'Brien" },
            ],
            "a",
          );
          assert.equal(wanted.get("a"), "");
          assert.match(wanted.get("b")!, /sword/u);
        }
        // ── One archer's arrows taken out by the reply are not the other's ──
        {
          const volley = structuredClone(shooting);
          const bow = volley.party[0]!.actions.find(({ shoots }) => shoots)!;
          volley.party[1]!.actions = [structuredClone(bow)];
          const item = bow.shoots!.item;
          const page = `[act: who="Ada" does="${bow.label}"] [act: who="Bo" does="${bow.label}"] [inventory: action="remove" item="${item}" count="99" who="Ada"]`;
          const taken = [...writeToldRound(volley, page).content.matchAll(/action="remove"[^\]]*who="(\w+)"/gu)];
          assert.deepEqual(
            taken.map(([, who]) => who),
            ["Ada", "Bo"],
          );
        }
      },
    },
    {
      name: "nobody does more than they can pay for, and what a blow does to others counts",
      run: async () => {
        const act = (label: string, at = "") => `[act: who="Ada" does="${label}" at="${at}"]`;
        const [one, two] = round.foes;
        const quiet = structuredClone(round);
        for (const foe of quiet.foes) foe.effects = [];
        const own = (label: string, extra: object) =>
          ({
            ...blow,
            label,
            side: "foe",
            most: 1,
            strikes: 1,
            asked: undefined,
            throws: [{ ...swing(3), ...extra }],
            ...("price" in extra ? { price: 2 } : {}),
          }) as typeof blow;
        const spend = '[sheet: who="Ada" op="spend" pool="Slots" amount="1"]';
        const stack = { id: "wand1", ref: "items/wand" };
        const item = { stack, name: "Wand", counts: "charges" as const, from: 3, by: 2 };
        quiet.turns = 3;
        quiet.party[0]!.pools = new Map([["slots", { value: 1, max: 4 }]]);
        quiet.party[0]!.actions = [
          own("Bolt", { own: [spend] }),
          own("Wand", { item }),
          { ...own("Heave", { price: 2 }), main: true },
        ];
        for (const foe of quiet.foes) foe.value = foe.max = 20;
        const did = (reply: string) => writeToldRound(quiet, reply);
        const bolts = did(`${act("Bolt", one!.name)} ${act("Bolt", one!.name)}`);
        assert.equal(bolts.sheet, spend, "one slot pays for one bolt");
        assert.equal(bolts.shown.foes[0]!.left, 17);
        assert.equal(bolts.shown.lines.at(-1)!.results[0]!.note, "notPossible");
        const wand = did(
          `${act("Wand", one!.name)} ${act("Wand", one!.name)} [inventory: action="use" item="Wand" who="Ada"]`,
        );
        assert.deepEqual(wand.items, [{ stack, name: "Wand", taken: 0, charges: 1 }]);
        // One slot pays for one further action, however often the reply asks for it, and for none once it is spent.
        const surging = structuredClone(quiet);
        surging.party[0]!.actions = [
          { ...own("Hit", {}), main: true },
          { ...own("Bolt", { own: [spend] }), main: undefined },
          { ...own("Surge", { own: [spend] }), side: "self", more: true, main: undefined },
        ];
        const [hit, surge] = [act("Hit", one!.name), act("Surge")];
        const left = (reply: string) => writeToldRound(surging, reply).shown.foes[0]!.left;
        assert.equal(left(`${surge} ${surge} ${hit} ${hit} ${hit} ${hit}`), 8);
        assert.equal(left(`${act("Bolt", one!.name)} ${hit} ${hit} ${hit} ${hit} ${surge}`), 8);
        // A buff written twice is paid once, and what an earlier action gives back pays too.
        const ample = structuredClone(surging);
        ample.party[0]!.pools = new Map([["slots", { value: 2, max: 4 }]]);
        ample.party[0]!.actions.push({
          ...own("Buff", { own: [spend] }),
          side: "self",
          main: undefined,
          throws: [{ at: new Map(), own: [spend] }],
        });
        // What comes to nothing for want of points is not counted as used either.
        const once = structuredClone(ample);
        Object.assign(
          once.party[0]!.actions.find(({ label }) => label === "Surge")!,
          { limited: "surge" },
        );
        assert.match(writeToldRound(once, surge).content, /used surge 1/u);
        once.party[0]!.pools = new Map([["slots", { value: 0, max: 4 }]]);
        assert.doesNotMatch(writeToldRound(once, surge).content, /used surge/u);
        const four = `${hit} ${hit} ${hit} ${hit}`;
        assert.equal(writeToldRound(ample, `${act("Buff")} ${act("Buff")} ${surge} ${four}`).shown.foes[0]!.left, 8);
        const back = '[sheet: who="Ada" op="restore" pool="Slots" amount="1"]';
        const effect = { said: "", harm: 0, sheet: [back], cards: [] };
        surging.party[0]!.actions.push({
          ...own("Recover", {}),
          side: "self",
          main: undefined,
          throws: [{ at: new Map([[surging.party[0]!.id, effect]]), own: [] }],
        });
        assert.equal(left(`${act("Recover")} ${act("Recover")} ${surge} ${four}`), 8);
        assert.equal(left(`${act("Recover")} ${act("Bolt", one!.name)} ${surge} ${four}`), 5);
        // What only a further action nobody paid for gave back pays for nobody else's.
        const [ada, bo] = [surging.party[0]!, structuredClone(surging.party[0]!)];
        const lent = { ...effect, sheet: [back.replace("Ada", "Bo")] };
        Object.assign(bo, { id: "bo", name: "Bo" });
        for (const action of bo.actions)
          for (const thrown of action.throws) thrown.own = thrown.own?.map((tag) => tag.replace("Ada", "Bo"));
        ada.actions.push({
          ...own("Lend", {}),
          side: "friend",
          main: true,
          throws: [{ at: new Map([["bo", lent]]), own: [] }],
        });
        surging.party = [ada, bo];
        surging.foes[0]!.value = surging.foes[0]!.max = 100;
        const bos = (reply: string) => reply.replaceAll('who="Ada"', 'who="Bo"');
        const bolt = act("Bolt", one!.name);
        assert.equal(
          left(`${bolt} ${bos(bolt)} ${hit} ${hit} ${hit} ${act("Lend", "Bo")} ${surge} ${bos(`${surge} ${four}`)}`),
          100 - 8 * 3,
        );
        // Later throws of one action are made with less in the item already, which counts once.
        const spare = structuredClone(quiet);
        const shots = [5, 4, 3].map((from) => ({ ...swing(1), item: { ...item, from, by: 1 } }));
        spare.party[0]!.actions = [{ ...own("Rod", {}), attack: true, throws: shots }];
        const rod = act("Rod", one!.name);
        assert.equal(writeToldRound(spare, `${rod} ${rod} ${rod}`).items[0]!.charges, 2);
        assert.doesNotMatch(wand.content, /\[inventory:/u);
        assert.equal(
          did(`${act("Heave", one!.name)} ${act("Heave", one!.name)}`).shown.foes[0]!.left,
          17,
          "three actions are no four",
        );
        // A foe who mends another mends it in the list, and a wound brings the save against what waits for one.
        const page = (mends: Array<{ id: string; harm: number }>, held: string[]) => {
          const now = structuredClone(quiet);
          Object.assign(now.foes[0]!, { value: 5, held });
          now.foes[1]!.effects = [{ member: "", sheet: [], mends }];
          return writeToldRound(now, "They wait.");
        };
        assert.equal(page([{ id: one!.id, harm: -4 }], []).shown.foes[0]!.left, 9);
        assert.equal(page([{ id: one!.id, harm: -40 }], []).shown.foes[0]!.left, 20);
        const waits = "Charmed for 5 rounds with a save when hurt (Wisdom Save 15)";
        assert.match(page([], [waits]).content, /Charmed for 4 rounds with a save when hurt/u);
        assert.match(page([{ id: one!.id, harm: 1 }], [waits]).content, /Charmed for 4 rounds with a save once hurt/u);
        assert.equal(heldRead(waits).waits, true);
        assert.equal(two!.id, quiet.foes[1]!.id);
      },
    },
  ]);
} finally {
  await store.remove();
}
