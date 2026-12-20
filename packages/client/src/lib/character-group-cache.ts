export type CachedGroup = { id: string } & Record<string, unknown>;

/** A pending folder edit: a folder id to delete, or the fields of an update. */
export type GroupEdit = string | ({ id: string; characterIds?: string[] } & Record<string, unknown>);

/**
 * Show pending folder edits on top of the server list, in the order they were made. A failed edit is
 * simply no longer pending, so nothing has to be put back and other edits keep their values.
 */
export function applyGroupEdits(groups: CachedGroup[], edits: GroupEdit[]): CachedGroup[] {
  return edits.reduce<CachedGroup[]>((list, edit) => {
    if (typeof edit === "string") return removeGroup(list, edit);
    const { id, characterIds, ...fields } = edit;
    // The server stores members as a JSON string.
    const patch = characterIds ? { ...fields, characterIds: JSON.stringify(characterIds) } : fields;
    return list.map((group) => (group.id === id ? { ...group, ...patch } : group));
  }, groups);
}

function memberIds(value: unknown): string[] {
  try {
    const parsed: unknown = typeof value === "string" ? JSON.parse(value) : value;
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

/** A deleted folder's subfolders and members move to its parent, as the server moves them (#10402). */
function removeGroup(list: CachedGroup[], id: string): CachedGroup[] {
  const removed = list.find((group) => group.id === id);
  if (!removed) return list;
  const rest = list.filter((group) => group.id !== id);
  const parentId =
    typeof removed.parentId === "string" && rest.some((group) => group.id === removed.parentId)
      ? removed.parentId
      : null;
  const moving = memberIds(removed.characterIds);
  return rest.map((group) => {
    if (group.parentId === id) return { ...group, parentId };
    if (parentId && group.id === parentId && moving.length) {
      return { ...group, characterIds: JSON.stringify([...new Set([...memberIds(group.characterIds), ...moving])]) };
    }
    return group;
  });
}
