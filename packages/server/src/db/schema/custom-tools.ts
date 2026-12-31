import { integer, fileTable, text } from "../file-schema.js";

export const customTools = fileTable("custom_tools", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  /** JSON Schema defining the tool parameters (ToolParameterSchema) */
  parametersSchema: text("parameters_schema").notNull().default("{}"),
  /** How the tool result is produced: "webhook" | "static" | "script" */
  executionType: text("execution_type").notNull().default("static"),
  /** Webhook URL for execution_type=webhook */
  webhookUrl: text("webhook_url"),
  /** Static result string for execution_type=static (returned as-is) */
  staticResult: text("static_result"),
  /** JS expression for execution_type=script — evaluated server-side in a sandbox */
  scriptBody: text("script_body"),
  /** Whether webhook/script execution receives hidden Marinara runtime context */
  includeHiddenContext: text("include_hidden_context").notNull().default("false"),
  enabled: text("enabled").notNull().default("true"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

/**
 * One row per tool that was called while the "usageAndActivationStats" switch was on. Written in batches by
 * services/tools/custom-tool-stats.ts; never read by generation itself.
 */
export const customToolStats = fileTable("custom_tool_stats", {
  toolId: text("tool_id").primaryKey(),
  calls: integer("calls").notNull().default(0),
  failures: integer("failures").notNull().default(0),
  lastCalledAt: text("last_called_at"),
  /** JSON array of CustomToolFailure, newest first */
  recentFailures: text("recent_failures").notNull().default("[]"),
});
