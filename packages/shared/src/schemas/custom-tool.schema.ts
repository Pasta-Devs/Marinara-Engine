import { z } from "zod";
import { partialInput } from "../utils/zod-input.js";

export const toolExecutionTypeSchema = z.enum(["webhook", "static", "script"]);

export const createCustomToolSchema = z.object({
  name: z
    .string()
    .min(1)
    .max(100)
    .regex(/^[a-z][a-z0-9_]*$/, "Tool name must be lowercase snake_case"),
  description: z.string().min(1).max(500),
  parametersSchema: z.record(z.string(), z.unknown()).prefault({}),
  executionType: toolExecutionTypeSchema.default("static"),
  webhookUrl: z.string().url().nullable().default(null),
  staticResult: z.string().nullable().default(null),
  scriptBody: z.string().nullable().default(null),
  includeHiddenContext: z.boolean().default(false),
  enabled: z.boolean().default(true),
  sortOrder: z.number().int().optional(),
});

export const updateCustomToolSchema = partialInput(createCustomToolSchema);
export const reorderCustomToolsSchema = z.object({
  toolIds: z.array(z.string().min(1)),
});

export const bulkSetCustomToolsEnabledSchema = z.object({
  toolIds: z.array(z.string().min(1).max(256)).min(1).max(10_000),
  enabled: z.boolean(),
});

export type CreateCustomToolInput = z.infer<typeof createCustomToolSchema>;
export type UpdateCustomToolInput = z.infer<typeof updateCustomToolSchema>;
export type ReorderCustomToolsInput = z.infer<typeof reorderCustomToolsSchema>;

/** One failed call in a custom tool's statistics. The error never holds the webhook's address. */
export interface CustomToolFailure {
  at: string;
  error: string;
  /** What the model sent, as it wrote it, cut when long. It need not be valid JSON. */
  arguments: string;
  /** What a script wrote to its console before it failed, an entry a line. */
  console?: string;
}

/** What a custom tool's calls came to while the "usageAndActivationStats" switch was on. */
export interface CustomToolStats {
  toolId: string;
  calls: number;
  failures: number;
  lastCalledAt: string | null;
  /** Newest first. */
  recentFailures: CustomToolFailure[];
}
