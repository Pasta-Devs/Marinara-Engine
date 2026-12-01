// Stable numbers for unnamed branches ("<chat> · branch 3"). A branch nobody named is stored as "New Branch"; it
// used to show its place among the chat's branches, so deleting branch 2 turned branch 3 into "branch 2" (QC panel
// 5, p5-25; owner's call Dec 1: stable names). Each branch now keeps the number it was given in `branchNumber`.

/** What an unnamed branch is stored as (upstream's name for it). */
export const PLACEHOLDER_BRANCH_NAME = "New Branch";

/** A stored branch number, or null when it is missing or not a positive whole number. */
export function readBranchNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : null;
}

export type BranchNumberSource = { id: string; createdAt?: string | null; metadata: Record<string, unknown> };

/**
 * Numbers for every chat of one group. A chat with a stored number keeps it; one without (from before stable
 * numbers) gets its place by creation, the original being 1, skipping past stored numbers so two never meet.
 * `unsaved` lists the unnamed branches whose number is not stored yet (store them before a delete shifts the
 * places), and `next` is the number for a new branch: one past every number in the group.
 */
export function planBranchNumbers(chats: readonly BranchNumberSource[]): {
  numbers: Map<string, number>;
  unsaved: Array<{ id: string; branchNumber: number }>;
  next: number;
} {
  const ordered = [...chats].sort(
    (a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? "") || a.id.localeCompare(b.id),
  );
  const stored = new Set<number>();
  for (const chat of ordered) {
    const number = readBranchNumber(chat.metadata.branchNumber);
    if (number !== null) stored.add(number);
  }
  const numbers = new Map<string, number>();
  const unsaved: Array<{ id: string; branchNumber: number }> = [];
  let next = 1;
  for (const chat of ordered) {
    let number = readBranchNumber(chat.metadata.branchNumber);
    if (number === null) {
      while (stored.has(next)) next += 1;
      number = next;
      stored.add(number);
      const name = chat.metadata.branchName;
      if (typeof name === "string" && name.trim() === PLACEHOLDER_BRANCH_NAME) {
        unsaved.push({ id: chat.id, branchNumber: number });
      }
    }
    numbers.set(chat.id, number);
    next = Math.max(next, number + 1);
  }
  return { numbers, unsaved, next };
}
