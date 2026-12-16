// Name of a new chat branch: the name the client asked for, made unique among the chat's branches.

/** What an unnamed branch is called. The client treats this exact text as "no name yet". */
export const DEFAULT_BRANCH_NAME = "New Branch";

const MAX_BRANCH_NAME_LENGTH = 120;

/**
 * Resolve the name to store for a new branch. A missing or blank request keeps the default name.
 * A name another chat in the group already shows gets " (2)", " (3)" and so on.
 */
export function resolveBranchName(requested: unknown, takenNames: Iterable<string>): string {
  if (typeof requested !== "string") return DEFAULT_BRANCH_NAME;
  const name = requested.replace(/\s+/g, " ").trim().slice(0, MAX_BRANCH_NAME_LENGTH).trim();
  if (!name) return DEFAULT_BRANCH_NAME;
  const taken = new Set([...takenNames].map((entry) => entry.trim().toLowerCase()));
  if (!taken.has(name.toLowerCase())) return name;
  for (let suffix = 2; ; suffix++) {
    const tail = ` (${suffix})`;
    const candidate = `${name.slice(0, MAX_BRANCH_NAME_LENGTH - tail.length).trimEnd()}${tail}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}
