// Typed references between lorebook entries and the things they link to (`LorebookEntry.relationships` keys).
//
// A key is either a bare entry id (the original form, still what entry-to-entry links store) or a typed
// `<kind>:<id>` reference to a card, persona, lorebook or map location. Packages such as the Lorebook Manager
// write the typed forms, so every Engine path that copies or remaps relationships must understand both.

export type EntityRefKind = "lore" | "char" | "persona" | "book" | "npc" | "item" | "itemdef" | "loc";

export interface ParsedEntityRef {
  kind: EntityRefKind;
  id: string;
  /** Canonical `<kind>:<id>` form. */
  ref: string;
}

export const ENTITY_REF_KINDS: readonly EntityRefKind[] = Object.freeze([
  "lore",
  "char",
  "persona",
  "book",
  "npc",
  "item",
  "itemdef",
  "loc",
]);

const KNOWN_KINDS: ReadonlySet<string> = new Set(ENTITY_REF_KINDS);

/** Parse a relationship key or entity reference. A bare id without a known prefix is a lorebook entry. */
export function parseEntityRef(raw: string): ParsedEntityRef | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const colonIndex = trimmed.indexOf(":");
  if (colonIndex > 0) {
    const prefix = trimmed.slice(0, colonIndex);
    const id = trimmed.slice(colonIndex + 1).trim();
    if (KNOWN_KINDS.has(prefix) && id) {
      return { kind: prefix as EntityRefKind, id, ref: `${prefix}:${id}` };
    }
  }
  return { kind: "lore", id: trimmed, ref: `lore:${trimmed}` };
}

/** Build the canonical `<kind>:<id>` reference. */
export function formatEntityRef(kind: EntityRefKind, id: string): string {
  const cleanId = id.trim();
  if (!cleanId) throw new Error(`Cannot format an empty ${kind} entity reference`);
  return `${kind}:${cleanId}`;
}

/**
 * The key an entry is stored under: its bare id, unless that id would read back as something else (`loc:5` as a map
 * location, `lore:abc` as entry `abc`). Then it keeps the explicit `lore:` prefix.
 */
function loreRelationshipKey(entryId: string): string {
  const parsed = parseEntityRef(entryId);
  return parsed?.kind === "lore" && parsed.id === entryId ? entryId : `lore:${entryId}`;
}

/** The key a link is stored under in `LorebookEntry.relationships`: bare id for entries, typed for the rest. */
export function toRelationshipKey(targetRef: string): string {
  const parsed = parseEntityRef(targetRef);
  if (!parsed) throw new Error(`Invalid entity reference: ${targetRef}`);
  return parsed.kind === "lore" ? loreRelationshipKey(parsed.id) : parsed.ref;
}

/**
 * Remap a copied entry's relationships onto the copy's entry ids.
 *
 * Links to entries that were copied along point at their copies. Links to anything else keep pointing where
 * they did: an entry in another lorebook still exists, and a card, persona, lorebook or map location is not
 * part of the copy. Dropping those (the old behaviour) lost every card and cross-book link on duplicate.
 */
export function remapEntryRelationships(
  relationships: Record<string, string> | null | undefined,
  entryIdMap: ReadonlyMap<string, string>,
): Record<string, string> {
  // Collected as pairs and built with fromEntries, so a key such as `__proto__` stays an own property.
  const remapped: Array<[string, string]> = [];
  for (const [key, relation] of Object.entries(relationships ?? {})) {
    if (typeof relation !== "string") continue;
    // A key naming a copied entry is that entry, even one whose id looks like a typed reference (`loc:5`).
    const copiedId = entryIdMap.get(key);
    if (copiedId !== undefined) {
      remapped.push([loreRelationshipKey(copiedId), relation]);
      continue;
    }
    const parsed = parseEntityRef(key);
    if (!parsed) continue;
    remapped.push([
      parsed.kind === "lore" ? loreRelationshipKey(entryIdMap.get(parsed.id) ?? parsed.id) : parsed.ref,
      relation,
    ]);
  }
  return Object.fromEntries(remapped);
}
