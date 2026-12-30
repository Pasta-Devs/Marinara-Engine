// An attack rolled in the story is a check named after the weapon: it adds what the sheet adds to hit, as a battle does.
import assert from "node:assert/strict";
import {
  defaultRulesetSheetBuild,
  parseRulesetDefinition,
  parseSkillCheckTagBody,
  rulesetSheetBuildSchema,
  serializeResolvedSkillCheckTag,
} from "../../../packages/shared/src/index.js";
import { runNamedCases } from "../fixtures/named-cases.js";
import { makeTempStore } from "../fixtures/temp-store.js";
import { fiveEText } from "../fixtures/ruleset-harness.js";

const store = makeTempStore("attack-check");
const { buildSkillCheckRulesetContext, resolveSkillCheckWithContext, rulesetCheckModifierFor } =
  await import("../../../packages/server/src/services/game/skill-check-resolution.service.js");
const { damageThrown, rulesetAttackNamed, rulesetSheetAttacks, rulesetShotTags } =
  await import("../../../packages/server/src/services/game/ruleset-attack-check.service.js");
const { tellFoeRolls, narratedFoeDefense, narratedPartyAttacksText } =
  await import("../../../packages/server/src/services/game/narrated-foes.service.js");

const parsed = parseRulesetDefinition(JSON.parse(fiveEText));
assert.ok(parsed.ok);
const { definition } = parsed;
const attack = (name: string, ability: string) => ({
  name,
  ability,
  proficient: true,
  bonus: 0,
  damage: "1d8",
  damage_type: "piercing",
});
const build = rulesetSheetBuildSchema.parse({
  abilities: { str: 10, dex: 16, con: 12, int: 10, wis: 14, cha: 8 },
  fields: { level: 1, ac: 14, speed: 30, hp_max: 12 },
  lists: { attacks: [attack("Longbow", "dex"), attack("Club", "str")] },
});
const ranger = { name: "Tamsin", rulesetSheet: { v: 1, build } };
const blank = { name: "Bram", rulesetSheet: { v: 1, build: defaultRulesetSheetBuild(definition) } };
const context = buildSkillCheckRulesetContext(definition, [ranger, blank], ranger);

const read = rulesetSheetAttacks(definition, { name: "Tamsin", build })!;

const page = { round: 2, page: "They come on." };
const inFight = narratedPartyAttacksText({ definition, cards: [{ name: "Tamsin", build }], live: null }, page);
const under = {
  ...definition,
  resolution: {
    ...definition.resolution,
    kind: "roll-against",
    dice: { count: 1, sides: 20 },
    against: "at-most",
    difficultyLadder: [{ label: "Standard", dc: 0 }],
  },
  combat: {
    ...definition.combat,
    attackRoll: { dice: { count: 1, sides: 20 }, advantage: true, naturals: { max: "critical-hit", min: "auto-miss" } },
  },
} as unknown as typeof definition;
const old = { ruleset: buildSkillCheckRulesetContext(under, [ranger, blank], ranger) } as never as Parameters<
  typeof resolveSkillCheckWithContext
>[0];
const shoot = (extra: object, face: number) =>
  resolveSkillCheckWithContext(old, { skill: "Longbow", ...extra } as never, () => face);

try {
  await runNamedCases([
    {
      name: "a check named after a weapon adds what the sheet adds",
      run: async () => {
        assert.equal(read.defense, 14);
        const bow = read.attacks.find((one) => one.label === "Longbow")!;
        assert.equal(bow.toHit, 5, "Dexterity and proficiency");
        for (const asked of ["Longbow", "Longbow attack", "Attack roll with the longbow", "attack"])
          assert.equal(rulesetCheckModifierFor(context, asked), 5, asked);
        // An ability named beside the weapon is what the weapon uses already.
        assert.equal(rulesetCheckModifierFor(context, "Longbow attack", undefined, "Dexterity"), 5);
        assert.equal(rulesetCheckModifierFor(context, "Club", "Tamsin"), 2);
        // What the sheet has a name for stays that check.
        assert.equal(rulesetCheckModifierFor(context, "Dexterity"), 3);
        assert.equal(rulesetAttackNamed("Persuasion", read.attacks), undefined);
        assert.equal(rulesetCheckModifierFor(context, "Longbow attack", "A stranger"), 0);

        const told = narratedPartyAttacksText({ definition, cards: [{ name: "Tamsin", build }], live: null });
        assert.match(told, /Tamsin: defense 14; Longbow \(\+5 to hit, 1d8\+3 piercing damage\)/u);
        // A weapon in the pack is drawn in the story, and rolled with its bonus.
        {
          const item = {
            label: "Shortbow",
            slots: ["main_hand"],
            attack: {
              budget: "action",
              toHit: { abilities: ["dex"] },
              damage: { dice: "1d6", type: "piercing" },
              range: { normal: 80 },
            },
          };
          const at = (worn: boolean) =>
            rulesetSheetAttacks(definition, {
              name: "Tamsin",
              build,
              items: [{ item, quantity: 1, worn, name: "Shortbow" }] as never,
            })!.attacks.find((one) => one.label === "Shortbow")?.toHit;
          assert.equal(at(true), 3);
          assert.equal(at(false), at(true));
          // What the story shoots leaves the bag: twenty arrows stayed twenty.
          const shooting = { ...item, attack: { ...item.attack, ammo: { tag: "arrow" } } };
          const items = [
            { item: shooting, quantity: 1, worn: false, name: "Shortbow" },
            {
              item: { category: "gear", tags: ["arrow"], ammoRider: {} },
              quantity: 2,
              worn: false,
              name: "Arrow of Slaying",
            },
            { item: { category: "gear", tags: ["arrow"] }, quantity: 20, worn: false, name: "Arrow" },
          ] as never;
          const shot = rulesetSheetAttacks(definition, { name: "Tamsin", build, items })!.attacks.find(
            (one) => one.label === "Shortbow",
          )!;
          const taken = { who: "Tamsin", attack: shot, items };
          assert.equal(
            rulesetShotTags([taken, taken], "Two shots."),
            '\n[inventory: action="remove" item="Arrow" count="2" who="Tamsin"]',
          );
          assert.equal(
            rulesetShotTags([taken], '[inventory: action="remove" item="Arrow" count="1" who="Tamsin"]'),
            "",
          );
          assert.equal(rulesetShotTags([{ ...taken, attack: read.attacks[0]! }], ""), "");
        }
      },
    },
    {
      name: "damage thrown beforehand is on the card",
      run: async () => {
        // Inside a fight each weapon has its damage thrown beforehand, the same however often the reply is written.
        assert.match(
          inFight,
          /Longbow \(\+5 to hit, 1d8\+3 piercing damage\) \[damage thrown: \d+, \d+, \d+; critical hit: \d+\]/u,
        );
        assert.equal(
          inFight,
          narratedPartyAttacksText({ definition, cards: [{ name: "Tamsin", build }], live: null }, page),
        );
        // A hit says on its card what it did, by the very numbers the prompt named.
        {
          const toldAttacks = { ...page, catalogs: {}, made: new Map() };
          const fight = { ruleset: { ...context, toldAttacks } } as never as Parameters<
            typeof resolveSkillCheckWithContext
          >[0];
          const hit = (face: number) => resolveSkillCheckWithContext(fight, { skill: "Longbow", dc: 13 }, () => face);
          const [, , second, critical] = /Longbow [^[]*\[damage thrown: (\d+), (\d+), \d+; critical hit: (\d+)/u.exec(
            inFight,
          )!;
          assert.equal(hit(2).damage, undefined, "a miss does nothing, and uses the first number up");
          const last = hit(15);
          assert.equal(last.damage, `${second} piercing (1d8+3)`);
          assert.equal(hit(20).damage, `${critical} piercing (1d8+3)`);
          const kept = serializeResolvedSkillCheckTag(last);
          assert.equal(parseSkillCheckTagBody(kept.slice(13, -1))?.resolvedResult?.damage, last.damage);
          assert.equal(resolveSkillCheckWithContext(fight, { skill: "Dexterity", dc: 5 }, () => 15).damage, undefined);
        }
        // A spell of the sheet is rolled like a weapon where it is named, and never for a plain "attack".
        {
          const spell = { label: "Guiding Bolt", toHit: 7, ranged: true, damage: "4d6 radiant", spell: true as const };
          const all = [...read.attacks, spell];
          assert.equal(rulesetAttackNamed("Guiding Bolt", all), spell);
          assert.equal(rulesetAttackNamed("Guiding Bolt spell attack", all), spell);
          assert.equal(rulesetAttackNamed("spell attack", all), spell);
          assert.equal(rulesetAttackNamed("attack", all)?.label, "Longbow");
        }
        // A foe's blow is shown with what it rolled, where the wound is one of the hits thrown for it.
        {
          const rolls = [{ move: "Greataxe", target: "Mirelle", dealt: 9, roll: "19 against 16" }];
          const wound = (amount: number, from = "Orc: Greataxe") =>
            `[sheet: who="Mirelle" op="damage" pool="Hit points" amount="${amount}" from="${from}"]`;
          assert.equal(tellFoeRolls(`Hit. ${wound(9)}`, rolls), `Hit. ${wound(9, "Orc: Greataxe (19 against 16)")}`);
          for (const other of [wound(8), wound(9, "Orc: Javelin"), '[sheet: who="Mirelle" op="rest" rest="short"]'])
            assert.equal(tellFoeRolls(other, rolls), other);
        }
        assert.equal(
          damageThrown("1d8+3 piercing", () => 0.99),
          11,
        );
        assert.equal(
          damageThrown("1d6-3 cr", () => 0),
          1,
        );
        assert.equal(
          damageThrown("1d6 + 2d4 fire", () => 0.99),
          14,
        );
      },
    },
    {
      name: "checks rolled under the sheet, attacks against a defense",
      run: async () => {
        // Checks rolled at or under the sheet's own number, attacks added up against a defense (Old-School Essentials): the story's
        // attack rolls the attack dice, against the number its tag wrote, the foe's defense or a usual one.
        assert.deepEqual([shoot({}, 6).success, shoot({}, 7).success], [false, true], "a usual defense of 12");
        old.ruleset!.foeDefense = 15;
        assert.deepEqual([shoot({}, 9).success, shoot({}, 10).success], [false, true], "the foe's own defense");
        assert.equal(
          shoot({ skill: "Attack", withAbility: "Strength" }, 18).success,
          true,
          "high is good, whatever ability is named",
        );
        assert.deepEqual([shoot({ dc: 18 }, 12).success, shoot({ dc: 18 }, 13).success], [false, true]);
        // An ability stays a check of that ability, where low is good.
        assert.equal(shoot({ skill: "Dexterity", dc: 0 }, 20).success, false);
        assert.match(
          narratedPartyAttacksText({ definition: under, cards: [{ name: "Tamsin", build }], live: null }),
          /to hit/u,
        );
        assert.equal(
          narratedFoeDefense("FOES\n- Goblin (2), defense 13, health 7: bites.\n- Ogre, defense 15: hits."),
          13,
        );
        assert.equal(narratedFoeDefense(undefined), undefined);

        // A branch whose check wrote no number keeps the half that happened.
        const { createGameTurnChanceSession, resolveGameTurnBranches } =
          await import("../../../packages/server/src/services/game/one-request-dice.js");
        const session = createGameTurnChanceSession({
          db: {} as never,
          chatId: "c",
          roll: () => 19,
          loadModifierContext: async () => old,
        });
        const arm = await resolveGameTurnBranches(
          '[skill_check: skill="Attack" with="Strength" branch="cut"][branch: cut][on success]The blade bites.[on failure]The blade slips.[/branch]',
          session,
        );
        assert.match(JSON.stringify(arm), /The blade bites/u);
        assert.doesNotMatch(JSON.stringify(arm), /The blade slips/u);

        // Its number is the target's armor, which the record says: "DC 14" stood on the card of a sword's blow.
        {
          const armor = definition.sheet.fields.find((one) => one.id === "ac")!.label;
          const kept = serializeResolvedSkillCheckTag(shoot({ dc: 14 }, 9));
          assert.match(kept, new RegExp(`dcLabel="${armor}"`, "u"));
          assert.equal(parseSkillCheckTagBody(kept.slice(13, -1))?.resolvedResult?.dcLabel, armor);
        }
      },
    },
    {
      name: "what is on the attacker changes a told attack",
      run: async () => {
        // What is on the attacker changes a told attack as it does a played one: Bless adds its die, poison takes the better roll
        // away, and what helps only ability checks does not count.
        {
          const { rulesetCheckEffects } = await import("../../../packages/shared/src/index.js");
          const sources = [
            { name: "Blessed", modifiers: [{ to: "attacks", dice: "1d4" }] },
            { name: "Poisoned", effects: ["own-attacks-disadvantage", "own-checks-disadvantage"] },
            { name: "Guidance", modifiers: [{ to: "checks", dice: "1d4" }] },
            { name: "Reach", modifiers: [{ to: "attacks", flat: 2, whenTarget: "prone" }] },
          ] as never;
          const attack = rulesetCheckEffects(sources, null, false, undefined, "weapon");
          assert.deepEqual([attack.modifiers.map((one) => one.from), attack.disadvantage], [["Blessed"], ["Poisoned"]]);
          assert.deepEqual(
            rulesetCheckEffects(sources, null).modifiers.map((one) => one.from),
            ["Guidance"],
          );
        }
      },
    },
    {
      name: "each shooter pays for their own shots",
      run: async () => {
        const items = [
          { item: { category: "gear", tags: ["arrow"] }, quantity: 20, worn: false, name: "Arrow" },
        ] as never;
        const shot = { ...read.attacks[0]!, ammo: { tag: "arrow", per: 1 } };
        const by = (who: string) => ({ who, attack: shot, items });
        assert.equal(
          rulesetShotTags(
            [by("Tamsin"), by("Tamsin"), by("Bram")],
            '[inventory: action="remove" item="Arrow" count="1" who="Tamsin"]',
          )
            .match(/count="\d" who="\w+"/gu)
            ?.join(),
          'count="1" who="Tamsin",count="1" who="Bram"',
        );
      },
    },
  ]);
} finally {
  await store.remove();
}
