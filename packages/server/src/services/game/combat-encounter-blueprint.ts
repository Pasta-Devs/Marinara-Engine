// A combat encounter's blueprint as the model writes it: reading its JSON, telling a cut-off answer from an invalid
// one, and the shape it has to arrive in.
import { z } from "zod";
import {
  combatAiHintsSchema,
  combatBossSchema,
  lenientCombatInterruptFields,
  rulesetProposedCreatureSchema,
  COMBAT_START_PLACES,
} from "@marinara-engine/shared";

/**
 * Whether a blueprint answer stopped before it finished: the provider said it ran out of room, or the
 * JSON ends part way through, inside a string or with an object or list still open. A reply that
 * merely fails to parse is not this; it is an invalid answer.
 */
export function combatBlueprintCutOff(finishReason: string | undefined, content: string | null | undefined): boolean {
  if (finishReason && ["length", "max_tokens", "max_output_tokens"].includes(finishReason.toLowerCase())) return true;
  const text = (content ?? "").replace(/```\s*$/u, "").trim();
  const start = text.indexOf("{");
  if (start < 0) return false;
  let depth = 0;
  let quoted = false;
  let escaped = false;
  for (const char of text.slice(start)) {
    if (quoted) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === "{" || char === "[") depth++;
    else if (char === "}" || char === "]") depth--;
  }
  return quoted || depth > 0;
}

/** JSON text with the raw line breaks and tabs inside its strings escaped, as JSON requires. */
export function escapeRawStringBreaks(text: string): string {
  let out = "";
  let inString = false;
  let escape = false;
  for (const ch of text) {
    if (escape) escape = false;
    else if (ch === "\\") escape = inString;
    else if (ch === '"') inString = !inString;
    else if (inString && (ch === "\n" || ch === "\r" || ch === "\t")) {
      out += ch === "\n" ? "\\n" : ch === "\r" ? "\\r" : "\\t";
      continue;
    }
    out += ch;
  }
  return out;
}

/** Extract reliable JSON from an LLM response that may include markdown fences. */
export function parseJSON(raw: string): unknown {
  // Strip code fences (```json ... ``` or ``` ... ```)
  let cleaned = raw
    .trim()
    .replace(/^```(?:json|markdown)?\s*\n?/i, "")
    .replace(/\n?```\s*$/i, "");
  // Find the first { and use balanced braces to find the matching }
  const start = cleaned.indexOf("{");
  if (start === -1) throw new Error("No JSON object found in AI response");
  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = start; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (escape) {
      escape = false;
      continue;
    }
    if (ch === "\\") {
      escape = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) {
        const text = cleaned.substring(start, i + 1);
        try {
          return JSON.parse(text);
        } catch (error) {
          // A model that breaks a line inside a string ("Shape Dru" / "id") wrote JSON that is wrong only there: those breaks are read as escaped.
          const repaired = escapeRawStringBreaks(text);
          if (repaired === text) throw error;
          return JSON.parse(repaired);
        }
      }
    }
  }
  throw new Error("Unbalanced JSON in AI response");
}

/** What an attack does, read leniently: a word for one of the four ("damage", "healing") is that
 *  one, and any other word leaves it unsaid rather than refusing the fight (`kind: "damage"` refused a whole setup). */
const ATTACK_KIND_WORDS: Record<string, "attack" | "heal" | "buff" | "debuff"> = {
  damage: "attack",
  harm: "attack",
  offense: "attack",
  offensive: "attack",
  strike: "attack",
  melee: "attack",
  ranged: "attack",
  healing: "heal",
  restore: "heal",
  support: "buff",
  boon: "buff",
  hinder: "debuff",
  control: "debuff",
  curse: "debuff",
};
const encounterAttackKindSchema = z
  .preprocess(
    (value) => {
      if (typeof value !== "string") return value;
      const word = value.trim().toLowerCase();
      return ATTACK_KIND_WORDS[word] ?? word;
    },
    z.enum(["attack", "heal", "buff", "debuff"]).optional(),
  )
  .catch(undefined);

/** The shape a blueprint has to arrive in. Only ever loosened, never tightened: the Game Master
 *  writes prose and numbers, and the Engine checks what it will act on rather than the whole reply.
 *  Hoisted out of the handler so it is built once and a regression can drive it. */
export const encounterBlueprintSchema = z
  .object({
    party: z.array(
      z
        .object({
          projectile: z.boolean().optional(),
          requiresSight: z.boolean().optional(),
          aiHints: combatAiHintsSchema.optional(),
          // Caught unaware as the fight begins (1.237); a ruleset fight reads it.
          surprised: z.boolean().optional().catch(undefined),
          // Where the story put them; a ruleset fight reads it.
          start: z.enum(COMBAT_START_PLACES).optional().catch(undefined),
          // What it set up before the fight, standing as it begins (1.462); a ruleset fight reads it.
          standing: z
            .array(
              z
                .object({
                  entry: z.string().min(1).max(200),
                  at: z.enum(["self", "between"]).optional().catch(undefined),
                  stores: z.string().min(1).max(200).optional().catch(undefined),
                  on: z.array(z.string().min(1).max(200)).max(12).optional().catch(undefined),
                  kind: z.string().min(1).max(80).optional().catch(undefined),
                  mode: z.string().min(1).max(200).optional().catch(undefined),
                  into: z.string().min(1).max(200).optional().catch(undefined),
                  spares: z.array(z.string().min(1).max(80)).max(8).optional().catch(undefined),
                  tag: z.string().min(1).max(80).optional().catch(undefined),
                  kinds: z.array(z.string().min(1).max(80)).max(16).optional().catch(undefined),
                })
                .strip(),
            )
            .max(6)
            .optional()
            .catch(undefined),
          spellSlots: z.record(z.string().regex(/^[1-9]$/), z.number().int().min(0).max(100)).optional(),
          attacks: z
            .array(
              z
                .object({
                  ...lenientCombatInterruptFields,
                  kind: encounterAttackKindSchema,
                  mpCost: z.number().min(0).max(10000).optional(),
                })
                .passthrough(),
            )
            .optional(),
        })
        .passthrough(),
    ),
    enemies: z.array(
      z
        .object({
          projectile: z.boolean().optional(),
          requiresSight: z.boolean().optional(),
          aiHints: combatAiHintsSchema.optional(),
          // Caught unaware as the fight begins (1.237); a ruleset fight reads it, and any other fight checks such an opponent's morale first.
          surprised: z.boolean().optional().catch(undefined),
          // What it set up before the fight, standing as it begins (1.462); a ruleset fight reads it.
          standing: z
            .array(
              z
                .object({
                  entry: z.string().min(1).max(200),
                  at: z.enum(["self", "between"]).optional().catch(undefined),
                  stores: z.string().min(1).max(200).optional().catch(undefined),
                  on: z.array(z.string().min(1).max(200)).max(12).optional().catch(undefined),
                  kind: z.string().min(1).max(80).optional().catch(undefined),
                  mode: z.string().min(1).max(200).optional().catch(undefined),
                  into: z.string().min(1).max(200).optional().catch(undefined),
                  spares: z.array(z.string().min(1).max(80)).max(8).optional().catch(undefined),
                  tag: z.string().min(1).max(80).optional().catch(undefined),
                  kinds: z.array(z.string().min(1).max(80)).max(16).optional().catch(undefined),
                })
                .strip(),
            )
            .max(6)
            .optional()
            .catch(undefined),
          // Fights in its own lair (1.315); a ruleset fight reads it.
          inLair: z.boolean().optional().catch(undefined),
          // Where the Game Master starts it; a ruleset fight reads it.
          start: z.enum(COMBAT_START_PLACES).optional().catch(undefined),
          // What it has on it (1.795), the ruleset's items by name; a ruleset fight reads it.
          carrying: z.array(z.string().min(1).max(200)).max(16).optional().catch(undefined),
          spellSlots: z.record(z.string().regex(/^[1-9]$/), z.number().int().min(0).max(100)).optional(),
          boss: combatBossSchema.optional(),
          mp: z.number().min(0).max(100000).optional(),
          maxMp: z.number().min(0).max(100000).optional(),
          // The ruleset's own terms for this opponent. A malformed stat block costs its
          // opponent the proposal, never the whole blueprint: the Engine falls back to the
          // bestiary and then to the tier.
          creature: z.string().max(200).optional().catch(undefined),
          // What an invented one is (a humanoid cultist), which spells that hold only some read.
          creatureType: z.string().max(80).optional().catch(undefined),
          tier: z.string().max(80).optional().catch(undefined),
          proposed: rulesetProposedCreatureSchema.optional().catch(undefined),
          attacks: z
            .array(
              z
                .object({
                  ...lenientCombatInterruptFields,
                  kind: encounterAttackKindSchema,
                  mpCost: z.number().min(0).max(10000).optional(),
                })
                .passthrough(),
            )
            .optional(),
        })
        .passthrough()
        .refine(({ mp, maxMp }) => mp === undefined || maxMp === undefined || mp <= maxMp, "Invalid resource pool."),
    ),
  })
  .passthrough();
