import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** The published ruleset JSON Schema as committed, each repeated subschema written once under `definitions`. */
export const readPublishedRulesetSchemaText = () =>
  readFileSync(fileURLToPath(new URL("../../../docs/extending/ruleset.schema.json", import.meta.url)), "utf8");

/**
 * The published ruleset JSON Schema with every `$ref` replaced by the definition it names: the tree the
 * generator builds before it shares repeated subschemas. A check that finds a node by its shape, or follows
 * a path through `properties`, reads this one, since a `$ref` would hide the node it looks for.
 */
export function readPublishedRulesetSchema(): Record<string, any> {
  const { definitions, ...schema } = JSON.parse(readPublishedRulesetSchemaText());
  const expand = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(expand);
    if (!node || typeof node !== "object") return node;
    const { $ref } = node as { $ref?: unknown };
    if (typeof $ref === "string") return expand(definitions[$ref.slice("#/definitions/".length)]);
    return Object.fromEntries(Object.entries(node).map(([key, value]) => [key, expand(value)]));
  };
  return expand(schema) as Record<string, any>;
}
