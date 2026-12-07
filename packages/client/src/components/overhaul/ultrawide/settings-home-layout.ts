// ──────────────────────────────────────────────
// Ultrawide Settings and Home: which tabs get the live preview, which chat it shows, and which chat
// Home's Continue panel picks up. Kept apart from the components so the rules can be tested alone.
// ──────────────────────────────────────────────
import type { ChatMode } from "@marinara-engine/shared";
import type { OverhaulSettingsTab } from "../../../stores/overhaul.store";

/** Settings tabs that change how chats look: these get the live preview at wide and up; the rest only columns. */
export const SETTINGS_PREVIEW_TABS: ReadonlySet<OverhaulSettingsTab> = new Set<OverhaulSettingsTab>([
  "appearance",
  "chatting",
  "conversation",
  "roleplay",
]);

/** The page keys the panels' "Hide panel" choice is remembered under (one per page type). */
export const SETTINGS_PREVIEW_PAGE_KEY = "settings";
export const HOME_CONTINUE_PAGE_KEY = "home";

/**
 * Which kind of chat the preview draws first: the Conversation and Roleplay tabs show their own mode;
 * Appearance and Chatting show the mode of your last chat (Roleplay when you have none, or it was a Game).
 */
export function settingsPreviewMode(
  tab: OverhaulSettingsTab,
  lastChatMode: ChatMode | null | undefined,
): "roleplay" | "conversation" {
  if (tab === "conversation") return "conversation";
  if (tab === "roleplay") return "roleplay";
  return lastChatMode === "conversation" ? "conversation" : "roleplay";
}

type RecentChat = { chat: { id: string; mode: ChatMode } };

/** The most recent chat of a mode, or null. */
export function latestChatOfMode<T extends RecentChat>(recent: readonly T[] | undefined, mode: ChatMode): T | null {
  return (Array.isArray(recent) ? recent : []).find((entry) => entry?.chat?.mode === mode) ?? null;
}

/**
 * Home's Continue panel: the most recent Conversation or Roleplay chat (a Game is played from its own page, so it
 * isn't offered a reply box here), and up to `waitingLimit` other recent chats under it.
 */
export function pickContinueChats<T extends RecentChat>(
  recent: readonly T[] | undefined,
  waitingLimit = 4,
): { current: T | null; waiting: T[] } {
  // A feed still loading, or one of another shape (an older server), counts as no recent chats.
  const list = (Array.isArray(recent) ? recent : []).filter((entry) => entry?.chat);
  const current = list.find((entry) => entry.chat.mode === "conversation" || entry.chat.mode === "roleplay") ?? null;
  const waiting = list.filter((entry) => entry !== current).slice(0, waitingLimit);
  return { current, waiting };
}
