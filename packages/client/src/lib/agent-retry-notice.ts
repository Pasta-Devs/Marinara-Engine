/**
 * The notice an agent retry ends with when it raised no error. A retry that generated a chat background (Gallery →
 * Background) says "Background generated." once the picture shows, not "Agent retry completed" (QC Dec 2026, m-04).
 * `key`: the message is a localization key.
 */
export type AgentRetryNotice =
  { tone: "success" | "warning"; message: string; key?: true } | { tone: "background"; chosen: string } | null;

export function agentRetryNotice({
  customLorebookBackfillEmpty,
  lorebookKeeperBackfill,
  customLorebookBackfill,
  agentResultCount,
  trackerBackfill = false,
  isTrackerRetry,
  trackerPatchCount,
  wardrobeChangeReceived,
  generatedBackground,
}: {
  customLorebookBackfillEmpty: boolean;
  lorebookKeeperBackfill: boolean;
  customLorebookBackfill: boolean;
  agentResultCount: number;
  /** Trackers read over older messages; it says so itself when it stopped early. */
  trackerBackfill?: boolean;
  isTrackerRetry: boolean;
  trackerPatchCount: number;
  wardrobeChangeReceived: boolean;
  /** The background the retry generated and chose, if it made one. */
  generatedBackground: string | null;
}): AgentRetryNotice {
  // The status event already explained that there was no work to do.
  if (customLorebookBackfillEmpty) return null;
  if (lorebookKeeperBackfill) return { tone: "success", message: "Lorebook Keeper backfill completed" };
  if (customLorebookBackfill) return { tone: "success", message: "ui.chat.customAgentBackfill.completed", key: true };
  if (agentResultCount === 0) {
    return {
      tone: "warning",
      message: "No agents ran. Add tracker agents to this chat or check their connection settings.",
    };
  }
  if (trackerBackfill) return { tone: "success", message: "chat.trackers.backfill.completed", key: true };
  if (isTrackerRetry && trackerPatchCount === 0 && !wardrobeChangeReceived) {
    return { tone: "warning", message: "Agent run finished, but no tracker changes were returned." };
  }
  if (generatedBackground) return { tone: "background", chosen: generatedBackground };
  return { tone: "success", message: "Agent retry completed" };
}
