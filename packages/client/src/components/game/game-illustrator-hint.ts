import { requestChatSettingsSectionOpen } from "../../lib/chat-floating-ui-events";

/**
 * Whether a game draws its pictures (backgrounds, portraits, illustrations): Game Illustrator is on and an image model
 * is set, the game's own or the Illustrator agent's.
 */
export function gameImageGenerationOn(
  chatMeta: Record<string, unknown>,
  illustratorImageConnectionId: string,
): boolean {
  return (
    chatMeta.enableSpriteGeneration === true &&
    ((typeof chatMeta.gameImageConnectionId === "string" && chatMeta.gameImageConnectionId.trim().length > 0) ||
      illustratorImageConnectionId.length > 0)
  );
}

/**
 * Why Game Assets' Generate background is greyed out, as the text key of the hint above it, or null when the game
 * draws pictures. A greyed-out button alone gives no reason.
 */
export function gameAssetsIllustratorHintKey(
  chatMeta: Record<string, unknown>,
  illustratorImageConnectionId: string,
): string | null {
  if (gameImageGenerationOn(chatMeta, illustratorImageConnectionId)) return null;
  return chatMeta.enableSpriteGeneration === true
    ? "ui.game.gamesurfacecomponent.backgroundsNeedAnImageModel"
    : "ui.game.gamesurfacecomponent.backgroundsNeedGameIllustrator";
}

/** The hint's link: Chat settings opens at the game's Illustrator card. */
export function openGameIllustratorSettings(chatId: string): void {
  requestChatSettingsSectionOpen(chatId, "agent:illustrator");
}
