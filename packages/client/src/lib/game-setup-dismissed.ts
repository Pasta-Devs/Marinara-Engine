import { readStoredText, removeStoredValue, writeStoredText } from "./stored-settings";

/** Where a closed setup wizard is remembered for its chat, so a reload keeps it closed. */
const setupDismissedKey = (chatId: string) => `game-setup-dismissed:${chatId}`;

export function readSetupDismissed(chatId: string): boolean {
  return readStoredText(setupDismissedKey(chatId)) === "1";
}

export function writeSetupDismissed(chatId: string, dismissed: boolean) {
  if (dismissed) writeStoredText(setupDismissedKey(chatId), "1");
  else removeStoredValue(setupDismissedKey(chatId));
}
