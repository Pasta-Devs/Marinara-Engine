// ──────────────────────────────────────────────
// What a check does to the sheet, and what a player may buy for it (Capability API 1.880). Both belong to no one
// system:
//
//   marks    the roll writes on the sheet by itself: Stress for a resisted consequence, Ruin for a dark die, Sanity
//            for what was seen, a quiet Hearth for a perfect day
//   buys     what the player may pay for a roll: a push before it, or Luck, a Fate point, a Hero Point once it failed
//   atMax    what comes of a counter that is full, or run out: Stress past its last box is a Trauma, and begins again
// ──────────────────────────────────────────────
import { z } from "zod";
import { promptSafeText } from "./prompt-safe-text.js";

const id = z.string().max(40);
/** The Game Master writes it on a check, so it is held to the rule of every id a tag names. */
const ownId = id.regex(
  /^[a-z][a-z0-9_]*$/,
  "An id is lowercase letters, digits and underscores, beginning with a letter",
);
const label = promptSafeText(80);
const ids = z.array(id).min(1).max(100);

/** Which checks a rule is for; every check without it. */
const forChecks = {
  skills: ids.optional(),
  saves: ids.optional(),
  abilities: ids.optional(),
};

/** What came of the roll, for a mark. `dark-highest`: a dark die beat every light one. `exact`: once for each die
 *  that showed exactly the target. */
export const RULESET_MARK_EVENTS = [
  "always",
  "success",
  "failure",
  "critical-success",
  "critical-failure",
  "complication",
  "dark-highest",
  "exact",
] as const;
export type RulesetMarkEvent = (typeof RULESET_MARK_EVENTS)[number];

const markAmount = z.union([
  z.number().int().min(1).max(1000),
  z
    .object({
      count: z.number().int().min(1).max(20),
      sides: z.number().int().min(2).max(100),
      flat: z.number().int().min(-100).max(100).default(0),
    })
    .strict(),
  /** This number less the highest die that was thrown: 6 less a 4 is 2. */
  z.object({ lessHighest: z.number().int().min(1).max(100) }).strict(),
  /** What the Game Master says is at stake on the check itself: stakes="1/1d6", on a success and on a failure. */
  z.literal("stakes"),
]);

export const rulesetCheckMarkSchema = z
  .object({
    on: z.array(z.enum(RULESET_MARK_EVENTS)).min(1).max(8),
    /** Only in these outcome bands, by id. */
    bands: ids.optional(),
    ...forChecks,
    track: id.optional(),
    pool: id.optional(),
    /** Whether the counter goes up or down by it. */
    goes: z.enum(["up", "down"]).default("up"),
    amount: markAmount.default(1),
    /** Only when the highest die thrown is more, or less, than what this counter stands at. */
    over: id.optional(),
    under: id.optional(),
  })
  .strict()
  .refine((mark) => (mark.track === undefined) !== (mark.pool === undefined), "A mark is on one track or one pool");

export const rulesetCheckBuySchema = z
  .object({
    /** What the Game Master writes: buy="push". */
    id: ownId,
    label,
    ...forChecks,
    /** What it costs, each time. A pool is spent; a track goes `up` (Stress) or `down` (Fate points). */
    track: id.optional(),
    pool: id.optional(),
    goes: z.enum(["up", "down"]).default("down"),
    cost: z.number().int().min(1).max(100).default(1),
    /** Dice added before the roll, where the ruleset throws a pool of them. */
    dice: z.number().int().min(1).max(20).optional(),
    /** Added once the roll has failed, and only as often as makes it succeed; nothing is paid where it could not. */
    bonus: z.number().int().min(1).max(100).optional(),
    /** The whole roll thrown again once it has failed; the new one stands. */
    reroll: z.literal(true).optional(),
    /** The most times on one check. */
    most: z.number().int().min(1).max(100).default(1),
    text: promptSafeText(200).optional(),
    /** Asked for by the player on the sheet as well: a state that stands at this value until the buy is made. */
    asked: z
      .object({ state: id, is: z.string().min(1).max(80) })
      .strict()
      .optional(),
  })
  .strict()
  .refine((buy) => (buy.track === undefined) !== (buy.pool === undefined), "It is paid from one track or one pool")
  .refine(
    (buy) => [buy.dice, buy.bonus, buy.reroll].filter((one) => one !== undefined).length === 1,
    "It buys dice, a bonus or a new roll: one of them",
  );

/** What comes of a plain track that reaches its last number, or its first. */
export const rulesetTrackEndSchema = z
  .object({
    /** Another counter it moves. */
    marks: z
      .array(z.object({ track: id, by: z.number().int().min(-100).max(100) }).strict())
      .min(1)
      .max(4)
      .optional(),
    /** A state the sheet is put in. */
    state: z
      .object({ state: id, value: z.string().min(1).max(80) })
      .strict()
      .optional(),
    /** Where the track goes back to. */
    resets: z.number().int().min(-1000).max(1000).optional(),
    /** What it means at the table: told to the Game Master as it happens. */
    text: promptSafeText(240).optional(),
  })
  .strict()
  .refine((end) => Object.values(end).some((part) => part !== undefined), "The end of a track does something");

export type RulesetCheckMark = z.infer<typeof rulesetCheckMarkSchema>;
export type RulesetCheckBuy = z.infer<typeof rulesetCheckBuySchema>;
export type RulesetTrackEnd = z.infer<typeof rulesetTrackEndSchema>;
