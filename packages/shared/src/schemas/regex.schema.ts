import { z } from "zod";
import { partialInput } from "../utils/zod-input.js";

export const regexPlacementSchema = z.enum(["ai_output", "user_input"]);
export const regexApplyModeSchema = z.enum(["prompt", "display", "both", "message"]);

function isValidPattern(source: string, flags: string): boolean {
  try {
    new RegExp(source, flags);
    return true;
  } catch {
    return false;
  }
}

function validateDepthRange(data: { minDepth?: number | null; maxDepth?: number | null }, ctx: z.RefinementCtx): void {
  if (data.minDepth != null && data.maxDepth != null && data.minDepth > data.maxDepth) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["maxDepth"],
      message: "Maximum depth must be greater than or equal to minimum depth.",
    });
  }
}

const regexScriptShape = z.object({
  name: z.string().min(1).max(200),
  enabled: z.boolean().default(true),
  findRegex: z.string().min(1),
  replaceString: z.string().default(""),
  trimStrings: z.array(z.string()).default([]),
  /** "result" (Marinara's rule) or "match" (SillyTavern's). Left out = "result". */
  trimScope: z.enum(["match", "result"]).optional(),
  placement: z.array(regexPlacementSchema).min(1),
  flags: z
    .string()
    .default("gi")
    .refine((flags) => isValidPattern("", flags), "Invalid or duplicated regex flags."),
  promptOnly: z.boolean().default(false),
  applyMode: regexApplyModeSchema.optional(),
  targetCharacterIds: z.array(z.string().min(1)).default([]),
  targetPromptPresetIds: z.array(z.string().min(1)).default([]),
  order: z.number().int().optional(),
  minDepth: z.number().int().nullable().default(null),
  maxDepth: z.number().int().nullable().default(null),
});

function validatePatternSyntax(data: { findRegex?: string; flags?: string }, ctx: z.RefinementCtx): void {
  if (data.findRegex === undefined) return;

  // Macros like {{char}} are resolved before the pattern is compiled.
  const source = data.findRegex.replace(/\{\{[^}]*\}\}/g, "x");
  // An update can leave the flags out, and some patterns are valid only with u or v.
  const flags = data.flags === undefined ? ["", "u", "v"] : [data.flags];
  if (!flags.some((value) => isValidPattern(source, value))) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["findRegex"],
      message: "Invalid regex pattern.",
    });
  }
}

function validateRegexScript(
  data: { findRegex?: string; flags?: string; minDepth?: number | null; maxDepth?: number | null },
  ctx: z.RefinementCtx,
): void {
  validateDepthRange(data, ctx);
  validatePatternSyntax(data, ctx);
}

export const createRegexScriptSchema = regexScriptShape.superRefine(validateRegexScript);
export const importRegexScriptSchema = createRegexScriptSchema;
export const updateRegexScriptSchema = partialInput(regexScriptShape).superRefine(validateRegexScript);
export const reorderRegexScriptsSchema = z.object({
  scriptIds: z.array(z.string().min(1)),
});

export const bulkSetRegexEnabledSchema = z.object({
  scriptIds: z.array(z.string().min(1).max(256)).min(1).max(10_000),
  enabled: z.boolean(),
});

export type CreateRegexScriptInput = z.infer<typeof createRegexScriptSchema>;
export type ImportRegexScriptInput = z.infer<typeof importRegexScriptSchema>;
export type UpdateRegexScriptInput = z.infer<typeof updateRegexScriptSchema>;
export type ReorderRegexScriptsInput = z.infer<typeof reorderRegexScriptsSchema>;
