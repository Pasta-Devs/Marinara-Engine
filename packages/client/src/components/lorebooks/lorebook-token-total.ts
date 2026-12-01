import { estimateTextTokens } from "@marinara-engine/shared";

/**
 * The Lorebook header's token total. Unsaved entry text counts too, so it matches what each entry shows
 * (QC panel 3, p3-16).
 */
export function lorebookTokenTotal(
  entries: readonly { id: string; content: string }[],
  drafts: ReadonlyMap<string, { content?: string }>,
): number {
  return entries.reduce((sum, entry) => sum + estimateTextTokens(drafts.get(entry.id)?.content ?? entry.content), 0);
}
