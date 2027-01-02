// ──────────────────────────────────────────────
// How a ruleset's fights go in Choose Your Action (Capability API 1.882). Rules without a board: an action is picked, whoever it is aimed at may answer, and what the dice show decides. Every part but the
// actions is optional, and none belongs to one system.
//
//   order     who acts when
//   actions   what may be done on a turn, and answers what its target may do about it
//   health    how harm is taken: off a pool, on boxes and consequences, or as steps of a danger
//   weapons   what the weapon list on the sheet means in a fight
//   spends    what is paid once a roll has fallen
//   dread     what the sight of a creature does
//   zones     where people stand, and how they move; chase, how they run
//   foes      grades and creatures, each with its own numbers and moves
// ──────────────────────────────────────────────
import { z } from "zod";
import { promptSafeText } from "./prompt-safe-text.js";

export const cyaId = z
  .string()
  .max(48)
  .regex(/^[a-z][a-z0-9_-]*$/, "An id is lower-case letters, digits, _ and -");
const label = promptSafeText(60);
const text = promptSafeText(240);
const ids = z.array(cyaId).min(1).max(100);
const whole = (min: number, max: number) => z.number().int().min(min).max(max);

/** A number off the sheet. On a foe it is read from the foe's own `numbers`, by the same id. */
export const cyaNumberSchema = z.union([
  z.number().min(-1000).max(1000),
  z.object({ skill: cyaId }).strict(),
  z.object({ save: cyaId }).strict(),
  z.object({ ability: cyaId }).strict(),
  z.object({ derived: cyaId }).strict(),
  z.object({ field: cyaId }).strict(),
  z.object({ track: cyaId }).strict(),
  z.object({ pool: cyaId }).strict(),
]);

/** Dice and numbers added up: "1d10+2", "2d6+db", "margin". A word is one of `amounts`; `margin` is what the roll won
 *  by, `half(...)` rounds down. */
export const cyaAmountSchema = z
  .string()
  .min(1)
  .max(60)
  .regex(/^[0-9a-z+\-() _]+$/iu, "An amount is dice, numbers and words added up, such as 1d10+2 or margin");

export function cyaAmountTerms(amount: string): Array<{ term: string; sign: 1 | -1 }> {
  const words = amount.toLowerCase().replace(/\s+/gu, "");
  return [...words.matchAll(/([+-]?)(half\([^()]*\)|[^+-]+)/gu)].map((found) => ({
    term: found[2]!,
    sign: found[1] === "-" ? -1 : 1,
  }));
}

/** A word an amount may use: one the sums above read as a single word, and none of their own. */
const amountWord = z
  .string()
  .max(48)
  .regex(/^(?!(?:margin|weapon|d\d+)$)[a-z][a-z0-9_]*$/, "A word in an amount is lower-case letters, digits and _");

/** Counters and conditions something moves on the sheet, or on a foe that has them. */
const mark = z
  .object({ track: cyaId.optional(), pool: cyaId.optional(), by: whole(-100, 100) })
  .strict()
  .refine((one) => (one.track === undefined) !== (one.pool === undefined), "A mark is on one track or one pool");

const stakes = z
  .string()
  .max(30)
  .regex(/^[0-9d+/ ]+$/u, "Stakes are what a success and a failure cost, such as 1/1d8");

const effect = z
  .object({
    /** Whom it befalls: the one it was aimed at, or the one who acts. */
    to: z.enum(["target", "actor", "target-side", "actor-side"]).default("target"),
    /** Only when the one who rolled landed in one of these bands. */
    bands: ids.optional(),
    /** Harm: `weapon` is what the weapon in hand does. */
    harm: z.union([z.literal("weapon"), cyaAmountSchema]).optional(),
    /** Which kind, where harm is of several. */
    kind: cyaId.optional(),
    /** Never less than nothing by armor. */
    pierces: z.literal(true).optional(),
    heal: cyaAmountSchema.optional(),
    mark: mark.optional(),
    condition: z
      .object({
        id: cyaId,
        off: z.literal(true).optional(),
        /** Turns of theirs it lasts; without it, until it is taken off. */
        turns: whole(1, 20).optional(),
      })
      .strict()
      .optional(),
    /** A new opening with so many free uses: an aspect, oil on the floor. Its name is the player's words, or this. */
    opening: z
      .object({
        label: label.optional(),
        kind: cyaId.default("aspect"),
        free: whole(0, 9).default(0),
        /** Gone once its free uses are. */
        fleeting: z.literal(true).optional(),
        on: z.enum(["target", "place"]).default("target"),
      })
      .strict()
      .optional(),
    /** Free uses added to the opening that was picked. */
    more: whole(1, 9).optional(),
    /** Out of the fight. */
    out: z.enum(["down", "dying", "dead", "fled", "yielded", "conceded", "left"]).optional(),
    /** To the zone that was picked, or one zone toward or away from whom it was aimed at. */
    move: z.enum(["picked", "toward", "away"]).optional(),
    /** Their next turn's main action is lost. "held": only while whoever did it is still in the
     *  fight, so a friend who deals with the one that holds them frees them. One of the party who is held has that turn
     *  for whoever holds them and nobody else, where there is anything they could do to them. */
    loses: z.enum(["turn", "held"]).optional(),
    /** Steps off a danger that is counted in successes. */
    step: whole(-9, 9).optional(),
    /** Changes to their next roll, or to all of them until their next turn; `for` keeps it to attacks or answers. */
    next: z
      .object({
        bonus: whole(-20, 20).optional(),
        dice: whole(-9, 9).optional(),
        /** Dark dice thrown with it, where the ruleset has them. */
        dark: whole(1, 9).optional(),
        until: z.enum(["roll", "turn"]).default("roll"),
        /** `shots`: what helps a shot and no blow, as taking aim does. */
        for: z.enum(["any", "actions", "answers", "shots"]).default("any"),
      })
      .strict()
      .optional(),
    /** A weak spot of theirs nobody had seen is seen; or the opening that was picked is gone. */
    reveal: z.literal(true).optional(),
    remove: z.literal(true).optional(),
    /** Somebody who is dying no longer is; or is up and in the fight again. */
    steady: z.literal(true).optional(),
    back: z.literal(true).optional(),
    /** Their side runs and the other hunts it, over the places of `chase`. */
    chase: z.literal(true).optional(),
    /** Told to the Game Master and shown: what the rules leave to the story. */
    say: text.optional(),
  })
  .strict();
const effects = z.array(effect).max(8);

const check = z
  .object({
    /** One of these, whichever the player picks, or the best a foe has. */
    skills: ids.optional(),
    saves: ids.optional(),
    abilities: ids.optional(),
    /** A number the sheet works out: a dodge, a parry. */
    derived: ids.optional(),
    /** The skill of the weapon in hand. */
    weapon: z.literal(true).optional(),
    bonus: whole(-20, 20).optional(),
  })
  .strict()
  .refine(
    (one) => !!(one.skills ?? one.saves ?? one.abilities ?? one.derived ?? one.weapon),
    "A check names a skill, a save, an ability, a derived number or the weapon",
  );

const extra = z
  .object({
    id: cyaId,
    label,
    text: text.optional(),
    /** What it adds: to a sum, bonus dice of the ruleset (tens dice, more dice), or dark dice. */
    bonus: whole(-9, 9).optional(),
    dice: whole(-9, 9).optional(),
    dark: whole(1, 9).optional(),
    cost: mark.optional(),
    /** Only where the sheet says so, above nothing. */
    when: cyaNumberSchema.optional(),
  })
  .strict();

const action = z
  .object({
    id: cyaId,
    label,
    text: text.optional(),
    group: z.enum(["attack", "act", "opening", "talk", "item", "leave"]).default("act"),
    uses: z.enum(["main", "bonus", "free"]).default("main"),
    at: z.enum(["foe", "ally", "self", "anyone", "zone", "opening", "nobody"]).default("foe"),
    /** Aimed at somebody of one's own side who has fallen, and nobody else. */
    fallen: z.literal(true).optional(),
    /** Only for somebody whose list has a row by one of these names: a spell, a ritual, a tool. */
    has: z
      .object({ list: cyaId, names: z.array(z.string().min(1).max(60)).min(1).max(20) })
      .strict()
      .optional(),
    /** Paid as it is done, whatever comes of it; somebody who cannot pay cannot do it. */
    cost: z.array(mark).max(4).optional(),
    /** What it puts at stake on the save of `dread`, as a check's `stakes`. */
    stakes: stakes.optional(),
    /** Whom it is offered to; everybody. */
    by: z.enum(["party", "foe"]).optional(),
    /** Only with a weapon that is, or is not, for range. */
    weapon: z.enum(["any", "melee", "ranged"]).optional(),
    /** How many zones it reaches; without it, the same one. A ranged weapon reaches as far as it says. */
    reach: whole(0, 9).optional(),
    check: check.optional(),
    /** Dark dice it is always thrown with: a ritual. */
    dark: whole(1, 9).optional(),
    /** Only for somebody whose counter stands here. */
    stands: z
      .object({ track: cyaId, atLeast: whole(-1000, 1000).optional(), atMost: whole(-1000, 1000).optional() })
      .strict()
      .optional(),
    /** What the target may answer with, the first being what somebody does who has no choice left. */
    answers: ids.optional(),
    /** Without an answer: the number it is rolled against, or the ladder's first step. */
    dc: whole(-100, 1000).optional(),
    /** Built like the target or worse: each step of the difference takes dice, and past `most` it cannot be tried. */
    versus: z
      .object({ number: cyaNumberSchema, dice: whole(-9, -1), most: whole(1, 9) })
      .strict()
      .optional(),
    win: effects.optional(),
    tie: effects.optional(),
    lose: effects.optional(),
    /** Things to add to it. Without a check, `win` simply happens. */
    extras: z.array(extra).max(8).optional(),
    words: z.enum(["optional", "required"]).optional(),
    /** Only when the target, or the one who acts, has this condition, or has not. */
    needs: z
      .object({ on: z.enum(["target", "actor"]).default("target"), condition: cyaId, not: z.literal(true).optional() })
      .strict()
      .optional(),
    /** Kinds of harm it does, where it differs by the skill used. */
    kinds: z.record(cyaId, cyaId).optional(),
    /** Times one fighter may do it in a fight. */
    times: whole(1, 9).optional(),
  })
  .strict();

const answer = z
  .object({
    id: cyaId,
    label,
    text: text.optional(),
    /** Without a check the blow simply lands. */
    check: check.optional(),
    /** Who has it when both did as well. */
    ties: z.enum(["actor", "target", "tie"]).default("actor"),
    /** Where both did, whoever made it by more has it, not whoever has the better band: two
     *  people talking against each other, while a blow made by however much is still dodged. */
    margins: z.literal(true).optional(),
    /** What the answer does when it is the better one, beside the blow missing. */
    win: effects.optional(),
    /** Rolled first and settled alone; made, it takes so many bonus dice off the blow. */
    first: z
      .object({ dice: whole(-9, -1) })
      .strict()
      .optional(),
    /** Whatever comes of it. */
    always: effects.optional(),
    /** Not against a weapon for range, or only against one. */
    against: z.enum(["melee", "ranged"]).optional(),
    /** Only with a weapon in hand for close fighting. */
    armed: z.literal(true).optional(),
    /** Only where the sheet says so, above nothing: a block with a shield on the arm. */
    when: cyaNumberSchema.optional(),
  })
  .strict();

const weapon = z
  .object({
    id: cyaId,
    label,
    /** Other names the sheet may write it by. */
    names: z.array(z.string().min(1).max(60)).max(12).optional(),
    skill: cyaId,
    damage: cyaAmountSchema,
    /** Zones it reaches at its own difficulty. Absent for close fighting. */
    range: whole(0, 9).optional(),
    /** `impales`: the best bands add the roll to the most it can do. */
    impales: z.literal(true).optional(),
    /** Shots in it, and a roll of so much or more jams it. */
    shots: whole(1, 200).optional(),
    /** The item it is loaded with, one for each shot, as "<catalog>/<entry>". */
    ammo: z
      .string()
      .max(81)
      .regex(/^[a-z][a-z0-9_]{0,39}\/[a-z0-9]+(?:-[a-z0-9]+)*$/, "An item is named as <catalog>/<entry>")
      .optional(),
    jams: whole(2, 100).optional(),
    /** Attacks in one turn, each past the first with a penalty die. */
    volley: whole(1, 9).optional(),
    kind: cyaId.optional(),
    pierces: z.literal(true).optional(),
  })
  .strict();

const foeMove = z
  .object({
    /** One of the ruleset's actions it is played as, with what it changes. */
    action: cyaId,
    label,
    text: text.optional(),
    skill: cyaId.optional(),
    damage: cyaAmountSchema.optional(),
    range: whole(0, 9).optional(),
    impales: z.literal(true).optional(),
    pierces: z.literal(true).optional(),
    kind: cyaId.optional(),
    /** How likely it is among its moves, and how often in a fight. */
    weight: whole(1, 20).default(3),
    times: whole(1, 9).optional(),
    /** On top of what the action does when it wins. */
    also: effects.optional(),
    /** Those it is aimed at are warned, and may answer it as a blow they see coming. */
    warns: z.literal(true).optional(),
    /** Only once its foe's `phase` has begun, or (`false`) only until it has. */
    inPhase: z.boolean().optional(),
  })
  .strict();

const foeOpening = z
  .object({
    label,
    text: text.optional(),
    kind: cyaId.default("weak"),
    /** Seen from the start, or only once somebody has looked for it. */
    seen: z.literal(true).optional(),
    free: whole(0, 9).default(1),
  })
  .strict();

const foeShape = {
  id: cyaId,
  label,
  text: text.optional(),
  /** By the ids of skills, saves, abilities, derived values and fields; `any` is every skill it does not name. */
  numbers: z.record(cyaId, whole(-100, 1000)),
  /** Its health: a pool's or danger's size, or boxes and consequences by track. */
  health: z.union([whole(1, 1000), z.record(cyaId, whole(0, 20))]),
  armor: whole(0, 100).optional(),
  attacks: whole(1, 6).optional(),
  moves: z.array(foeMove).max(12).default([]),
  /** How it fights once it has `at` of its health or less left (half, unless it says), from a turn of its own on
   * : the fight says so in `text`, and its moves with `inPhase` true take the place of those
   *  with `inPhase` false. */
  phase: z
    .object({ at: z.number().min(0.1).max(0.9).default(0.5), text })
    .strict()
    .optional(),
  openings: z.array(foeOpening).max(4).optional(),
  /** What seeing it puts at stake, as a check's `stakes`: "1/1d8". */
  dread: stakes.optional(),
  /** Whether it can be talked to, and whether it breaks: a beast runs, a mindless thing never does. */
  mind: z.enum(["mindless", "beast", "person", "leader", "alien"]).default("person"),
  /** Harm it takes half of, or none, by a weapon's kind. */
  resists: ids.optional(),
  immune: ids.optional(),
};
const foeGrade = z
  .object({
    ...foeShape,
    /** The settings it belongs to, by world kit id: a guard with a halberd, and one with a radio. */
    settings: z.array(cyaId).min(1).max(20).optional(),
  })
  .strict();
const foeCreature = z
  .object({
    ...foeShape,
    /** How dangerous it is beside one member of the party: 1 is an even fight. */
    threat: z.number().min(0.05).max(100),
    /** The settings it belongs to, by world kit id; every setting without it. */
    settings: z.array(cyaId).min(1).max(20).optional(),
    /** How many come together. */
    band: z.tuple([whole(1, 20), whole(1, 20)]).optional(),
    /** Too great to be met by chance. */
    rare: z.literal(true).optional(),
  })
  .strict();

const consequence = z.object({ track: cyaId, takes: whole(1, 20), note: cyaId.optional() }).strict();
const harmKind = z.object({ id: cyaId, label, boxes: cyaId.optional() }).strict();

const zeroes = z
  .object({
    out: z.enum(["down", "dying", "dead"]),
    conditions: ids.optional(),
    states: z.record(cyaId, z.string().max(80)).optional(),
  })
  .strict();

const health = z.discriminatedUnion("how", [
  /** Harm comes off a pool. */
  z
    .object({
      how: z.literal("pool"),
      pool: cyaId,
      /** Taken off every blow that does not pierce. */
      armor: cyaNumberSchema.optional(),
      /** One blow of this part of the maximum: conditions, and a check to stay in the fight. */
      major: z
        .object({
          part: z.number().gt(0).max(1),
          conditions: ids.optional(),
          /** What it sets on the sheet while they are still up. */
          states: z.record(cyaId, z.string().max(80)).optional(),
          check: check.optional(),
          fails: zeroes.optional(),
          /** Conditions of a turn, and that turn gone, for whoever fails and still stands. */
          reels: ids.optional(),
        })
        .strict()
        .optional(),
      /** At nothing, and at nothing after a major blow. */
      zero: zeroes,
      zeroMajor: zeroes.optional(),
      /** One blow of the whole maximum. */
      whole: zeroes.optional(),
      /** At the end of every round somebody is dying: made, they hold on; failed, they are dead. */
      dying: check.optional(),
      /** Conditions put on the dead, beside what took them. */
      dead: ids.optional(),
      /** What a kind of harm comes to once armor has stopped its part: cuts half as much
       *  again, stabs twice. By the weapon's kind. */
      deeper: z.record(cyaId, z.number().min(0.1).max(5)).optional(),
      /** Hurt costs the next actions its own amount, never more than this. */
      shock: whole(1, 20).optional(),
    })
    .strict(),
  /** Harm is a number of steps, taken on one box that holds as much, on consequences, or on both. */
  z
    .object({
      how: z.literal("boxes"),
      kinds: z.array(harmKind).min(1).max(4),
      consequences: z.array(consequence).max(6).default([]),
      /** Boxes hold their place in the row (1, 2, 3), or one each. */
      worth: z.enum(["place", "one"]).default("place"),
      /** Taken off every blow that does not pierce, and which kinds of harm it stops (all of them without this). */
      armor: cyaNumberSchema.optional(),
      armorKinds: ids.optional(),
      zero: zeroes,
    })
    .strict(),
  /** Nobody has health: a danger is a number of successes, and what it costs the party is marked by the rolls. */
  z.object({ how: z.literal("steps"), label: label.default("Danger") }).strict(),
]);

const spend = z.union([
  /** One of the ruleset's own `resolution.buys`. */
  z.object({ buy: cyaId, when: z.enum(["lost", "any"]).default("lost") }).strict(),
  /** The dice thrown again, with more dark ones among them. */
  z
    .object({
      id: cyaId,
      label,
      text: text.optional(),
      again: z.object({ dark: whole(0, 9).default(0), dice: whole(-9, 9).default(0) }).strict(),
      times: whole(1, 9).default(1),
      /** `light`: as long as no dark die is the highest. */
      when: z.enum(["lost", "any", "light"]).default("lost"),
      cost: mark.optional(),
    })
    .strict(),
]);

const boost = z.object({ bonus: whole(-20, 20).optional(), dice: whole(-9, 9).optional() }).strict();

/** What is on somebody in a fight: one of the ruleset's own conditions, or one that only lasts as long as the fight. */
const condition = z
  .object({
    id: cyaId,
    label,
    /** On their own rolls, on their answers alone, and on rolls against them. */
    own: boost.optional(),
    answers: boost.optional(),
    against: boost
      // Only on actions of this group: cover is in the way of a shot, not of a word.
      .extend({ group: z.literal("attack").optional() })
      .optional(),
    /** Their turns pass, and they cannot answer. */
    helpless: z.literal(true).optional(),
    /** They cannot move. */
    held: z.literal(true).optional(),
    /** Whoever has weapons of their own fights with bare hands while it is on, and `own` is for the rest. */
    unarmed: z.literal(true).optional(),
  })
  .strict();

const hazard = z.object({ id: cyaId, label, text: text.optional(), check, lose: effects.optional() }).strict();

export const rulesetCyaSchema = z
  .object({
    /** For the Game Master: how fights go here, in a few sentences. */
    text: promptSafeText(600).optional(),
    /** By a number, the greatest first, or the party and then its foes. `ready` is added for a weapon for range. */
    order: z
      .union([z.literal("party-first"), z.object({ by: cyaNumberSchema, ready: whole(0, 1000).optional() }).strict()])
      .default("party-first"),
    turn: z
      .object({ main: whole(1, 4).default(1), bonus: whole(0, 4).default(0) })
      .strict()
      .optional(),
    /** How two rolls are held against each other: by their bands, by their totals, or each alone. */
    compare: z.enum(["bands", "totals"]).default("totals"),
    /** Counters shown beside everybody in the party. */
    shows: z.array(cyaId).max(6).default([]),
    /** Words an amount may use, off the sheet: dice of so many sides, and a number. */
    amounts: z
      .record(
        amountWord,
        z
          .object({
            count: cyaNumberSchema.optional(),
            sides: cyaNumberSchema.optional(),
            flat: cyaNumberSchema.optional(),
          })
          .strict(),
      )
      .optional(),
    health,
    /** The bands in which a blow does the most it can, on the turn of the one who struck. */
    best: ids.optional(),
    weapons: z
      .object({
        /** The list on the sheet and its columns. */
        list: cyaId,
        name: cyaId,
        skill: cyaId.optional(),
        damage: cyaId.optional(),
        /** Everybody's bare hands. */
        bare: weapon,
        known: z.array(weapon).max(200).default([]),
        /** The turn it takes to fill an empty weapon, and to free one that jammed. */
        reload: z
          .object({ label, text: text.optional(), shots: whole(1, 200).optional() })
          .strict()
          .optional(),
        clear: z.object({ label, text: text.optional(), check: check.optional() }).strict().optional(),
        /** Picking up the weapon of somebody of the party who has fallen beside them. */
        take: z
          .object({ label, text: text.optional(), uses: z.enum(["main", "bonus"]).default("bonus") })
          .strict()
          .optional(),
        /** What each further shot of a volley is called. */
        volley: label.optional(),
        /** Dice for a shot at somebody a friend of the shooter's is fighting hand to hand. */
        crossfire: z
          .object({ dice: whole(-3, -1) })
          .strict()
          .optional(),
      })
      .strict()
      .optional(),
    /** Bonus dice for every blow after so many at the same target in one round. */
    crowded: z
      .object({ after: whole(1, 9), dice: whole(1, 3) })
      .strict()
      .optional(),
    /** A ranged blow past its reach is a step harder each time it is doubled; in the same zone it gains dice. */
    range: z
      .object({
        near: z
          .object({ zones: whole(0, 3).default(0), dice: whole(1, 3) })
          .strict()
          .optional(),
        /** Steps of the difficulty ladder, by label. */
        steps: z.array(label).max(4).default([]),
      })
      .strict()
      .optional(),
    actions: z.array(action).min(1).max(40),
    answers: z.array(answer).max(12).default([]),
    spends: z.array(spend).max(8).default([]),
    /** Openings with free uses add this to a roll, or throw it again; a paid one costs what `buy` says. */
    invoke: z
      .object({
        label,
        bonus: whole(1, 9),
        /** What throwing the dice again instead is called. */
        reroll: label.optional(),
        buy: cyaId.optional(),
        /** Lists whose rows are aspects of their own, invoked for the price. */
        lists: z
          .array(z.object({ list: cyaId, name: cyaId }).strict())
          .max(4)
          .default([]),
        /** Fields of the sheet that hold one aspect each. */
        fields: ids.optional(),
      })
      .strict()
      .optional(),
    /** A weak spot that is known helps whoever goes for it, where nothing is invoked. */
    weak: boost.optional(),
    /** Conditions as a fight reads them. */
    conditions: z.array(condition).max(40).default([]),
    /** Things a place gives, by kind (drop, fire, water, choke, cover, height, dark, footing, crowd): an action that is
     *  there while the place has one. */
    places: z.record(cyaId, action).optional(),
    /** A counter at its end takes somebody out of the fight. */
    ends: z
      .array(
        z
          .object({
            track: cyaId,
            at: z.enum(["max", "min"]),
            out: z.enum(["down", "dead", "fled", "left"]),
            conditions: ids.optional(),
            states: z.record(cyaId, z.string().max(80)).optional(),
          })
          .strict(),
      )
      .max(8)
      .default([]),
    /** The Game Master's own points, for foes: so many for each of the party. */
    pool: whole(0, 9).optional(),
    /** What a list on the sheet may add to a roll when its owner picks it: a stunt's bonus to its skill. */
    bonuses: z
      .array(
        z
          .object({
            list: cyaId,
            name: cyaId,
            skill: cyaId,
            bonus: cyaId,
            text: cyaId.optional(),
            /** The column that says what it helps with: "attack", "defend" or "other". A row
             *  that says anything else helps with all of them. */
            on: cyaId.optional(),
            /** The column that says "hurt" where it counts only against somebody who already bears a wound. */
            against: cyaId.optional(),
          })
          .strict(),
      )
      .max(4)
      .optional(),
    dread: z
      .object({
        save: cyaId,
        /** This much at once, and a check: what comes of it for so many rounds. */
        breaks: z
          .object({
            at: whole(1, 100),
            check: check.optional(),
            /** The check that does it is one that succeeds: they understand what they saw. */
            on: z.enum(["success", "failure"]).default("failure"),
            conditions: ids.optional(),
            states: z.record(cyaId, z.string().max(80)).optional(),
            rounds: cyaAmountSchema,
            bouts: z
              .array(
                z.object({ label, text, does: z.enum(["flees", "freezes", "raves", "faints", "clings"]) }).strict(),
              )
              .min(1)
              .max(20),
          })
          .strict()
          .optional(),
        /** What losing more and more comes to, in a fight and out of one: a counter that has risen to a part of
         *  another (a fifth of the day's Sanity), or fallen to a number (none left). */
        limits: z
          .array(
            z
              .object({
                track: cyaId,
                part: z
                  .object({ of: cyaId, share: z.number().gt(0).max(1) })
                  .strict()
                  .optional(),
                falls: whole(-1000, 1000).optional(),
                conditions: ids,
                states: z.record(cyaId, z.string().max(80)).optional(),
                text: text.optional(),
              })
              .strict()
              .refine((one) => (one.part === undefined) !== (one.falls === undefined), "A limit is a part or a number"),
          )
          .max(6)
          .optional(),
      })
      .strict()
      .optional(),
    /** People stand in zones. A fight the Game Master draws none for has these. */
    zones: z
      .object({ usual: z.array(label).min(1).max(8), foes: whole(0, 7).default(0) })
      .strict()
      .optional(),
    chase: z
      .object({
        speed: cyaNumberSchema,
        /** Rolled once as it starts: a good roll is a step faster, a bad one a step slower. */
        check: check.optional(),
        /** Places ahead of the hunters at which the hunted are away, and how many there are in all. */
        away: whole(1, 20).default(5),
        length: whole(4, 24).default(12),
        run: z.object({ label, text: text.optional() }).strict(),
        /** Places with nothing in the way. */
        open: z.array(label).min(1).max(12),
        hazards: z.array(hazard).min(1).max(20),
      })
      .strict()
      .optional(),
    foes: z
      .object({
        grades: z.array(foeGrade).min(1).max(20),
        creatures: z.array(foeCreature).max(200).default([]),
      })
      .strict(),
    /** What a side that has given up is paid, once. */
    concede: z
      .object({
        label,
        text: text.optional(),
        marks: z.array(mark).max(4).default([]),
        /** The same again for every consequence taken in this fight. */
        perConsequence: z.literal(true).optional(),
        conditions: ids.optional(),
      })
      .strict()
      .optional(),
    /** The rest that comes by itself when a fight is over. */
    after: cyaId.optional(),
  })
  .strict();

export type RulesetCya = z.infer<typeof rulesetCyaSchema>;
export type RulesetCyaAction = RulesetCya["actions"][number];
export type RulesetCyaAnswer = RulesetCya["answers"][number];
export type RulesetCyaEffect = NonNullable<RulesetCyaAction["win"]>[number];
export type RulesetCyaCheck = NonNullable<RulesetCyaAction["check"]>;
export type RulesetCyaWeapon = NonNullable<RulesetCya["weapons"]>["bare"];
export type RulesetCyaFoe = RulesetCya["foes"]["grades"][number] & Partial<RulesetCya["foes"]["creatures"][number]>;
export type RulesetCyaMove = RulesetCyaFoe["moves"][number];
export type RulesetCyaNumber = z.infer<typeof cyaNumberSchema>;
export type RulesetCyaHealth = RulesetCya["health"];
export type RulesetCyaMark = z.infer<typeof mark>;
export type RulesetCyaZero = z.infer<typeof zeroes>;

/** Every id the block names is one of the ruleset's own. */
export function rulesetCyaIssues(
  cya: RulesetCya,
  known: Record<
    | "skills"
    | "saves"
    | "abilities"
    | "derived"
    | "fields"
    | "tracks"
    | "pools"
    | "lists"
    | "bands"
    | "buys"
    | "steps"
    | "rests"
    | "items"
    /** Tracks of boxes, and what is written on the sheet in play. */
    | "wounds"
    | "notes"
    /** Catalogs whose entries lie in a file that is not read yet. */
    | "files"
    /** Catalogs of another ruleset: a fight never reads their entries. */
    | "borrowed",
    Set<string>
  > & {
    states: Map<string, readonly string[]>;
    columns: Map<string, Set<string>>;
    conditions: Set<string>;
  },
  issue: (path: Array<string | number>, message: string) => void,
): void {
  const actions = new Set(cya.actions.map((one) => one.id));
  const answers = new Set(cya.answers.map((one) => one.id));
  const conditions = new Set([...known.conditions, ...cya.conditions.map((one) => one.id)]);
  const kinds = new Set(cya.health.how === "boxes" ? cya.health.kinds.map((one) => one.id) : []);
  const need = (set: Set<string>, id: string | undefined, what: string, path: Array<string | number>) => {
    if (id !== undefined && !set.has(id)) issue(["cya", ...path], `Unknown ${what} "${id}"`);
  };
  const all = (set: Set<string>, list: readonly string[] | undefined, what: string, path: Array<string | number>) =>
    list?.forEach((id) => need(set, id, what, path));
  const number = (ref: RulesetCyaNumber | undefined, path: Array<string | number>) => {
    if (typeof ref !== "object") return;
    const [[of, id]] = Object.entries(ref) as [[string, string]];
    const set = {
      skill: "skills",
      save: "saves",
      ability: "abilities",
      derived: "derived",
      field: "fields",
      track: "tracks",
      pool: "pools",
    }[of]!;
    need(known[set as "skills"], id, of, path);
  };
  const checked = (one: RulesetCyaCheck | undefined, path: Array<string | number>) => {
    all(known.skills, one?.skills, "skill", path);
    all(known.saves, one?.saves, "save", path);
    all(known.abilities, one?.abilities, "ability", path);
    all(known.derived, one?.derived, "derived number", path);
  };
  /** A check made with no weapon in hand: the weapon's skill alone would leave nothing to roll. */
  const alone = (one: RulesetCyaCheck | undefined, path: Array<string | number>) => {
    checked(one, path);
    if (one && !(one.skills ?? one.saves ?? one.abilities ?? one.derived))
      issue(["cya", ...path], "No weapon is in hand here: name a skill, a save, an ability or a derived number");
  };
  const amount = (sum: string | undefined, path: Array<string | number>) => {
    for (const { term } of sum === undefined ? [] : cyaAmountTerms(sum)) {
      let word = term;
      for (let half; (half = /^half\((.+)\)$/u.exec(word));) word = half[1]!;
      if (!/^(?:\d+|\d*d\d+|margin)$/u.test(word) && !Object.hasOwn(cya.amounts ?? {}, word))
        issue(["cya", ...path], `"${word}" is neither dice nor a number nor one of the ruleset's amounts`);
    }
  };
  const marked = (one: RulesetCyaMark | undefined, path: Array<string | number>) => {
    need(known.tracks, one?.track, "track", path);
    if (one?.track && known.wounds.has(one.track))
      issue(["cya", ...path], `"${one.track}" is a wound track: only harm marks its boxes`);
    need(known.pools, one?.pool, "pool", path);
  };
  const stated = (states: Record<string, string> | undefined, path: Array<string | number>) => {
    for (const [id, value] of Object.entries(states ?? {}))
      if (!known.states.get(id)?.includes(value)) issue(["cya", ...path], `"${value}" is no value of a state "${id}"`);
  };
  const befell = (list: RulesetCyaEffect[] | undefined, path: Array<string | number>) =>
    list?.forEach((one, at) => {
      all(known.bands, one.bands, "band", [...path, at, "bands"]);
      need(conditions, one.condition?.id, "condition", [...path, at, "condition"]);
      if (kinds.size) need(kinds, one.kind, "kind of harm", [...path, at, "kind"]);
      marked(one.mark, [...path, at, "mark"]);
      if (one.harm !== "weapon") amount(one.harm, [...path, at, "harm"]);
      amount(one.heal, [...path, at, "heal"]);
      if (one.chase && !cya.chase) issue(["cya", ...path, at, "chase"], "The ruleset has no chase");
    });
  const column = (list: string, columns: Array<string | undefined>, path: Array<string | number>) => {
    need(known.lists, list, "list", path);
    for (const one of columns) if (known.columns.has(list)) need(known.columns.get(list)!, one, "column", path);
  };
  const ended = (one: Pick<RulesetCyaZero, "conditions" | "states"> | undefined, path: Array<string | number>) => {
    all(conditions, one?.conditions, "condition", path);
    stated(one?.states, path);
  };
  const twice = (list: ReadonlyArray<{ id: string }>, path: Array<string | number>) =>
    list.forEach((one, at) => {
      if (list.findIndex((other) => other.id === one.id) !== at)
        issue(["cya", ...path, at, "id"], `Duplicate id "${one.id}"`);
    });
  const done = (one: RulesetCyaAction, path: Array<string | number>, unarmed = false) => {
    (unarmed ? alone : checked)(one.check, [...path, "check"]);
    need(known.tracks, one.stands?.track, "track", [...path, "stands"]);
    if (kinds.size) all(kinds, Object.values(one.kinds ?? {}), "kind of harm", [...path, "kinds"]);
    all(answers, one.answers, "answer", [...path, "answers"]);
    number(one.versus?.number, [...path, "versus"]);
    befell(one.win, [...path, "win"]);
    befell(one.tie, [...path, "tie"]);
    befell(one.lose, [...path, "lose"]);
    need(conditions, one.needs?.condition, "condition", [...path, "needs"]);
    need(known.lists, one.has?.list, "list", [...path, "has"]);
    one.cost?.forEach((cost, at) => marked(cost, [...path, "cost", at]));
    twice(one.extras ?? [], [...path, "extras"]);
    one.extras?.forEach((extra, at) => {
      marked(extra.cost, [...path, "extras", at]);
      number(extra.when, [...path, "extras", at]);
    });
    if (one.stakes && !cya.dread) issue(["cya", ...path, "stakes"], "Stakes are read by the save of `dread`");
    if (one.at === "zone" && !cya.zones) issue(["cya", ...path, "at"], "The ruleset has no zones");
    if ((one.check?.weapon || one.weapon) && !cya.weapons) issue(["cya", ...path], "The ruleset has no weapons");
  };
  twice(cya.actions, ["actions"]);
  twice(cya.answers, ["answers"]);
  twice(cya.conditions, ["conditions"]);
  twice([...cya.foes.grades, ...cya.foes.creatures], ["foes"]);
  if (typeof cya.order === "object") number(cya.order.by, ["order"]);
  all(new Set([...known.tracks, ...known.pools]), cya.shows, "counter", ["shows"]);
  for (const [id, words] of Object.entries(cya.amounts ?? {}))
    for (const one of [words.count, words.sides, words.flat]) number(one, ["amounts", id]);
  all(known.bands, cya.best, "band", ["best"]);
  const { health } = cya;
  if (health.how === "pool") {
    need(known.pools, health.pool, "pool", ["health", "pool"]);
    number(health.armor, ["health", "armor"]);
    all(conditions, health.major?.conditions, "condition", ["health", "major"]);
    alone(health.major?.check, ["health", "major"]);
    alone(health.dying, ["health", "dying"]);
    all(conditions, health.major?.reels, "condition", ["health", "major", "reels"]);
    all(conditions, health.dead, "condition", ["health", "dead"]);
    for (const one of [health.major, health.major?.fails, health.zero, health.zeroMajor, health.whole])
      ended(one, ["health"]);
  } else if (health.how === "boxes") {
    for (const kind of health.kinds) need(known.wounds, kind.boxes, "wound track", ["health", "kinds"]);
    for (const one of health.consequences) {
      marked({ track: one.track, by: 1 }, ["health", "consequences"]);
      need(known.notes, one.note, "text field in play", ["health", "consequences"]);
    }
    ended(health.zero, ["health", "zero"]);
    number(health.armor, ["health", "armor"]);
    all(kinds, health.armorKinds, "kind of harm", ["health", "armorKinds"]);
  }
  if (cya.weapons) {
    const { list, name, skill, damage, bare, known: table } = cya.weapons;
    column(list, [name, skill, damage], ["weapons", "list"]);
    [bare, ...table].forEach((one, at) => {
      need(known.skills, one.skill, "skill", ["weapons", "known", at - 1]);
      if (kinds.size) need(kinds, one.kind, "kind of harm", ["weapons", "known", at - 1, "kind"]);
      amount(one.damage, ["weapons", "known", at - 1, "damage"]);
      const from = one.ammo?.split("/")[0] ?? "";
      if (known.borrowed.has(from))
        issue(
          ["cya", "weapons", "known", at - 1, "ammo"],
          `"${from}" is borrowed: ammunition is the ruleset's own item`,
        );
      else if (!known.files.has(from)) need(known.items, one.ammo, "item", ["weapons", "known", at - 1, "ammo"]);
      if (one.ammo && !one.shots) issue(["cya", "weapons", "known", at - 1, "ammo"], "It holds no shots to load");
    });
    twice([bare, ...table], ["weapons", "known"]);
    checked(cya.weapons.clear?.check, ["weapons", "clear"]);
  }
  all(known.steps, cya.range?.steps, "difficulty step", ["range", "steps"]);
  cya.actions.forEach((one, at) => done(one, ["actions", at]));
  // (nobody uses what lies in a place with a weapon in hand)
  for (const [kind, one] of Object.entries(cya.places ?? {})) done(one, ["places", kind], true);
  cya.answers.forEach((one, at) => {
    checked(one.check, ["answers", at, "check"]);
    number(one.when, ["answers", at, "when"]);
    befell(one.win, ["answers", at, "win"]);
    befell(one.always, ["answers", at, "always"]);
  });
  twice(
    cya.spends.map((one, at) => ("id" in one ? one : { id: `${at}~` })),
    ["spends"],
  );
  cya.spends.forEach((one, at) => {
    if ("buy" in one) need(known.buys, one.buy, "buy", ["spends", at]);
    else marked(one.cost, ["spends", at]);
  });
  need(known.buys, cya.invoke?.buy, "buy", ["invoke", "buy"]);
  all(known.fields, cya.invoke?.fields, "field", ["invoke", "fields"]);
  need(known.rests, cya.after, "rest", ["after"]);
  for (const one of cya.invoke?.lists ?? []) column(one.list, [one.name], ["invoke", "lists"]);
  cya.ends.forEach((one, at) => {
    need(known.tracks, one.track, "track", ["ends", at]);
    ended(one, ["ends", at]);
  });
  cya.bonuses?.forEach((one, at) =>
    column(one.list, [one.name, one.skill, one.bonus, one.text, one.on, one.against], ["bonuses", at]),
  );
  if (cya.dread) {
    need(known.saves, cya.dread.save, "save", ["dread", "save"]);
    alone(cya.dread.breaks?.check, ["dread", "breaks"]);
    amount(cya.dread.breaks?.rounds, ["dread", "breaks", "rounds"]);
    ended(cya.dread.breaks, ["dread", "breaks"]);
    cya.dread.limits?.forEach((one, at) => {
      need(known.tracks, one.track, "track", ["dread", "limits", at]);
      need(known.tracks, one.part?.of, "track", ["dread", "limits", at]);
      ended(one, ["dread", "limits", at]);
    });
  }
  if (cya.zones && cya.zones.foes >= cya.zones.usual.length) issue(["cya", "zones", "foes"], "There is no such zone");
  if (cya.chase) {
    number(cya.chase.speed, ["chase", "speed"]);
    alone(cya.chase.check, ["chase", "check"]);
    cya.chase.hazards.forEach((one, at) => {
      alone(one.check, ["chase", "hazards", at]);
      befell(one.lose, ["chase", "hazards", at, "lose"]);
    });
  }
  cya.concede?.marks.forEach((one, at) => marked(one, ["concede", at]));
  all(conditions, cya.concede?.conditions, "condition", ["concede"]);
  for (const part of ["grades", "creatures"] as const)
    cya.foes[part].forEach((foe, at) => {
      if (!foe.phase && foe.moves.some((move) => move.inPhase !== undefined))
        issue(["foes", part, at, "moves"], "Only a foe with a phase has moves of one");
      const path = ["foes", part, at];
      if ((typeof foe.health === "number") === (health.how === "boxes"))
        issue(["cya", ...path, "health"], "Health here is as the ruleset counts it: boxes by track, or a number");
      if (typeof foe.health === "object") all(known.tracks, Object.keys(foe.health), "track", [...path, "health"]);
      foe.moves.forEach((move, index) => {
        need(actions, move.action, "action", [...path, "moves", index, "action"]);
        need(known.skills, move.skill, "skill", [...path, "moves", index, "skill"]);
        if (kinds.size) need(kinds, move.kind, "kind of harm", [...path, "moves", index, "kind"]);
        amount(move.damage, [...path, "moves", index, "damage"]);
        befell(move.also, [...path, "moves", index, "also"]);
      });
    });
}
