import { z } from "zod";

// Status bars and RPG stats, checked the same way through the persona route and the card route (#10015 D4d-2a).
// Their own file, because the persona schema imports the character schema.

const finiteNumberSchema = z.number().finite();

function validateRpgValueRange(value: { value: number; max: number }, ctx: z.RefinementCtx): void {
  if (value.max < 1) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["max"], message: "Maximum must be at least 1" });
  }
  if (value.value < 0) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["value"], message: "Value cannot be negative" });
  } else if (value.value > value.max) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["value"], message: "Value cannot exceed maximum" });
  }
}

export const personaStatBarSchema = z
  .object({ name: z.string(), value: finiteNumberSchema, max: finiteNumberSchema, color: z.string() })
  .passthrough();

const rpgStatPoolSchema = z
  .object({ name: z.string(), value: finiteNumberSchema, max: finiteNumberSchema, color: z.string() })
  .passthrough()
  .superRefine(validateRpgValueRange);

export const rpgStatsSchema = z
  .object({
    enabled: z.boolean(),
    attributes: z.array(z.object({ name: z.string(), value: finiteNumberSchema }).passthrough()),
    hp: z
      .object({ value: finiteNumberSchema, max: finiteNumberSchema })
      .passthrough()
      .superRefine(validateRpgValueRange),
    pools: z.array(rpgStatPoolSchema).optional(),
  })
  .passthrough();

/**
 * `extensions.personaStats` on a card: the status bars. A persona card also keeps its classic picks here; RPG stats
 * and ruleset sheets are their own extensions on a card.
 */
export const cardPersonaStatsSchema = z
  .object({ enabled: z.boolean(), bars: z.array(personaStatBarSchema) })
  .passthrough();
