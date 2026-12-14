// loadPrompt — registry-aware prompt resolver
//
// Looks up a user override; on hit, renders it
// against the call-site context using the simple
// ${name} substitution engine. Falls back to the
// canonical default builder on miss, on disabled,
// or on any failure (so prompt rendering can
// never break the surrounding feature).
import { logger } from "../../lib/logger.js";
import type { PromptOverridesStorage } from "../storage/prompt-overrides.storage.js";
import { renderTemplate } from "./template.js";
import type { PromptOverrideKeyDef } from "./registry.js";

export async function loadPrompt<TCtx extends Record<string, string | number | undefined>>(
  storage: PromptOverridesStorage,
  def: PromptOverrideKeyDef<TCtx>,
  ctx: TCtx,
  /** Optional renderer for saved templates, for keys that need compatibility handling. */
  renderSaved?: (template: string) => string,
): Promise<string> {
  return (await loadPromptWithSource(storage, def, ctx, renderSaved)).text;
}

/** loadPrompt that also says whether the text came from the user's saved, enabled template (`custom`). */
export async function loadPromptWithSource<TCtx extends Record<string, string | number | undefined>>(
  storage: PromptOverridesStorage,
  def: PromptOverrideKeyDef<TCtx>,
  ctx: TCtx,
  renderSaved?: (template: string) => string,
): Promise<{ text: string; custom: boolean }> {
  const builtIn = () => ({ text: def.defaultBuilder(ctx), custom: false });
  try {
    const declared = def.variables.map((v) => v.name);
    const render = (template: string) => {
      const text = renderSaved?.(template) ?? renderTemplate(template, ctx, declared);
      return def.allowEmpty && !text.trim() ? "" : text;
    };
    const row = await storage.get(def.key);
    if (row) {
      return row.enabled ? { text: render(row.template), custom: true } : builtIn();
    }
    for (const legacyKey of def.legacyKeys ?? []) {
      const legacyRow = await storage.get(legacyKey);
      if (legacyRow) {
        return legacyRow.enabled ? { text: render(legacyRow.template), custom: true } : builtIn();
      }
    }
  } catch (err) {
    logger.warn(err, "[prompt-overrides] Failed to load %s, falling back to default", def.key);
  }
  return builtIn();
}

/**
 * True when loadPrompt would render the user's own template for this key instead of the built-in one. Callers that
 * have a provider-specific form of a built-in template (NovelAI tags) use it only while this is false.
 */
export async function hasActivePromptOverride(
  storage: PromptOverridesStorage | null | undefined,
  def: Pick<PromptOverrideKeyDef<Record<string, string | number | undefined>>, "key" | "legacyKeys">,
): Promise<boolean> {
  if (!storage) return false;
  try {
    for (const key of [def.key, ...(def.legacyKeys ?? [])]) {
      const row = await storage.get(key);
      if (row) return row.enabled;
    }
  } catch (err) {
    logger.warn(err, "[prompt-overrides] Failed to read %s", def.key);
  }
  return false;
}
