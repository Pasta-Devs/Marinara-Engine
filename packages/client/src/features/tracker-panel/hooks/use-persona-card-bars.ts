import type { PersonaStatBar } from "@marinara-engine/shared";
import { usePersona } from "../../../hooks/use-characters";
import { useChat } from "../../../hooks/use-chats";
import { useChatStore } from "../../../stores/chat.store";

const NO_BARS: readonly PersonaStatBar[] = [];

/**
 * The status bars on the open chat's persona card, for the parts a tracker row doesn't carry. Empty while the card
 * has them off, and where it can't be read (a guest's screen): the rows then look as they are stored.
 */
export function usePersonaCardBars(): readonly PersonaStatBar[] {
  const { data: chat } = useChat(useChatStore((state) => state.activeChatId));
  const { data: persona } = usePersona(chat?.personaId?.trim() || null, { inChat: true });
  return persona?.personaStats?.enabled ? persona.personaStats.bars : NO_BARS;
}
