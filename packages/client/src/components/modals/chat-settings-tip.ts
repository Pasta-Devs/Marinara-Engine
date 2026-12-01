/**
 * How long nothing is typed, tapped or scrolled before the Chat settings tip shows: it waits for a quiet moment
 * instead of covering the first exchange you are reading or the next message you are writing (QC panel 3, p8-08).
 */
export const TIP_IDLE_MS = 8_000;

/** Whether the tip may show now: you have been idle long enough, and the message box (or any field) is not in use. */
export function chatSettingsTipMayShow(
  now: number,
  lastActivity: number,
  activeElement: { matches(selector: string): boolean } | null | undefined,
): boolean {
  if (now - lastActivity < TIP_IDLE_MS) return false;
  return !activeElement?.matches("textarea, input, [contenteditable='true']");
}

/**
 * Opening Chat settings is what the tip teaches, so having done it answers the tip for good: it never shows
 * afterwards pointing at a button you already used (QC panel 3, p3-20c).
 */
export function chatSettingsAnswersTip(chatSettingsOpen: boolean, settingsSyncReady: boolean, dismissed: boolean) {
  return chatSettingsOpen && settingsSyncReady && !dismissed;
}
