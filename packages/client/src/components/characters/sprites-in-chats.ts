import { openChatAtMessage } from "../../lib/chat-insights";
import { requestChatAgentSetup } from "../../lib/chat-resource-drag";
import { useChatStore } from "../../stores/chat.store";
import { useUIStore } from "../../stores/ui.store";

export const EXPRESSION_AGENT_ID = "expression";

/** True when this chat shows the character's sprites: Engine added and on, character ticked as a sprite owner. */
export function chatShowsCharacterSprites(metadata: Record<string, unknown>, characterId: string): boolean {
  const activeAgentIds = Array.isArray(metadata.activeAgentIds) ? metadata.activeAgentIds : [];
  const owners = Array.isArray(metadata.spriteCharacterIds) ? metadata.spriteCharacterIds : [];
  return metadata.enableAgents === true && activeAgentIds.includes(EXPRESSION_AGENT_ID) && owners.includes(characterId);
}

/** Runs once the chat is on screen: leaving an editor with unsaved edits asks first, and may be cancelled. */
export function whenChatOnScreen(chatId: string, run: () => void) {
  const ready = () => useChatStore.getState().activeChatId === chatId && !useUIStore.getState().hasAnyDetailOpen();
  if (ready()) {
    run();
    return;
  }
  const check = () => {
    if (!ready()) return;
    stop();
    run();
  };
  const unsubscribeChat = useChatStore.subscribe(check);
  const unsubscribeUi = useUIStore.subscribe(check);
  const timer = window.setTimeout(() => stop(), 60_000);
  function stop() {
    window.clearTimeout(timer);
    unsubscribeChat();
    unsubscribeUi();
  }
}

/**
 * "Show in this chat" on the sprite page: opens the chat and, once it is on screen, its own Add Expression Engine
 * setup. Nothing is saved to the chat until that setup is confirmed (QC panel 3, p3-01).
 */
export function showSpritesInChat(chatId: string) {
  openChatAtMessage(chatId);
  whenChatOnScreen(chatId, () => requestChatAgentSetup(chatId, [EXPRESSION_AGENT_ID]));
}
