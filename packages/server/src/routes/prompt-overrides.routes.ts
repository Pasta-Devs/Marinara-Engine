// Routes: Prompt Overrides
//
// Lists registered overridable prompts, returns
// canonical defaults, and accepts user templates
// validated against each prompt's declared
// variable schema.
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  createPromptOverridesStorage,
  type PromptOverrideRow,
  type PromptOverridesStorage,
} from "../services/storage/prompt-overrides.storage.js";
import {
  PROMPT_OVERRIDE_REGISTRY,
  getPromptOverrideDef,
  type PromptOverrideKeyDef,
  renderTemplate,
  validateTemplate,
} from "../services/prompt-overrides/index.js";
import { notFound } from "../utils/not-found.js";

const upsertBodySchema = z.object({
  template: z.string(),
  enabled: z.boolean().optional().default(true),
});

const previewBodySchema = z.object({
  template: z.string(),
  context: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
});

function resolvePromptOverrideRow(
  overrideByKey: ReadonlyMap<string, PromptOverrideRow>,
  def: PromptOverrideKeyDef<any>,
): PromptOverrideRow | null {
  return (
    overrideByKey.get(def.key) ?? (def.legacyKeys ?? []).map((key) => overrideByKey.get(key)).find(Boolean) ?? null
  );
}

async function getStoredPromptOverride(
  storage: PromptOverridesStorage,
  def: PromptOverrideKeyDef<any>,
): Promise<PromptOverrideRow | null> {
  const row = await storage.get(def.key);
  if (row) return { ...row, key: def.key };
  for (const legacyKey of def.legacyKeys ?? []) {
    const legacyRow = await storage.get(legacyKey);
    if (legacyRow) return { ...legacyRow, key: def.key };
  }
  return null;
}

async function removeStoredPromptOverride(storage: PromptOverridesStorage, def: PromptOverrideKeyDef<any>) {
  await storage.remove(def.key);
  for (const legacyKey of def.legacyKeys ?? []) {
    await storage.remove(legacyKey);
  }
}

export async function promptOverridesRoutes(app: FastifyInstance) {
  const storage = createPromptOverridesStorage(app.db);

  /** List every registered key with override status. */
  app.get("/", async () => {
    const overrides = await storage.list();
    const overrideByKey = new Map(overrides.map((row) => [row.key, row]));
    return PROMPT_OVERRIDE_REGISTRY.map((def) => {
      const row = resolvePromptOverrideRow(overrideByKey, def);
      return {
        key: def.key,
        label: def.label ?? null,
        description: def.description,
        allowEmpty: def.allowEmpty === true,
        variables: def.variables,
        hasOverride: !!row,
        enabled: row?.enabled ?? false,
        updatedAt: row?.updatedAt ?? null,
      };
    });
  });

  /** Read the current override (if any) for a single key. */
  app.get<{ Params: { key: string } }>("/:key", async (req, reply) => {
    const def = getPromptOverrideDef(req.params.key);
    if (!def) return notFound(reply, "Unknown prompt key");
    const row = await getStoredPromptOverride(storage, def);
    return {
      key: def.key,
      label: def.label ?? null,
      description: def.description,
      allowEmpty: def.allowEmpty === true,
      variables: def.variables,
      override: row ?? null,
    };
  });

  /** Render the canonical default with the registered example context. */
  app.get<{ Params: { key: string } }>("/:key/default", async (req, reply) => {
    const def = getPromptOverrideDef(req.params.key);
    if (!def) return notFound(reply, "Unknown prompt key");
    return {
      key: def.key,
      label: def.label ?? null,
      template: def.defaultBuilder(def.exampleContext),
      exampleContext: def.exampleContext,
    };
  });

  /** Save or replace an override for the given key. */
  app.put<{ Params: { key: string } }>("/:key", async (req, reply) => {
    const def = getPromptOverrideDef(req.params.key);
    if (!def) return notFound(reply, "Unknown prompt key");
    const input = upsertBodySchema.parse(req.body);
    if (!def.allowEmpty && !input.template.trim()) {
      return reply.status(400).send({ error: "Template must not be empty" });
    }
    const declared = def.variables.map((v) => v.name);
    const validation = validateTemplate(input.template, declared);
    if (!validation.valid) {
      return reply.status(400).send({
        error: "Template references unknown variables",
        unknownVariables: validation.unknownVariables,
        declaredVariables: declared,
      });
    }
    const row = await storage.upsert({ key: def.key, template: input.template, enabled: input.enabled });
    for (const legacyKey of def.legacyKeys ?? []) {
      await storage.remove(legacyKey);
    }
    return row;
  });

  /** Reset a key by removing its override row. */
  app.delete<{ Params: { key: string } }>("/:key", async (req, reply) => {
    const def = getPromptOverrideDef(req.params.key);
    if (!def) return notFound(reply, "Unknown prompt key");
    await removeStoredPromptOverride(storage, def);
    return reply.status(204).send();
  });

  /** Render an arbitrary template with optional caller-supplied context (defaults to example). */
  app.post<{ Params: { key: string } }>("/:key/preview", async (req, reply) => {
    const def = getPromptOverrideDef(req.params.key);
    if (!def) return notFound(reply, "Unknown prompt key");
    const input = previewBodySchema.parse(req.body);
    const declared = def.variables.map((v) => v.name);
    const validation = validateTemplate(input.template, declared);
    if (!validation.valid) {
      return reply.status(400).send({
        error: "Template references unknown variables",
        unknownVariables: validation.unknownVariables,
        declaredVariables: declared,
      });
    }
    const ctx = { ...def.exampleContext, ...(input.context ?? {}) };
    return { rendered: renderTemplate(input.template, ctx, declared) };
  });
}
