import { useEffect, useMemo } from "react";
import { normalizeAvatarCrop } from "@marinara-engine/shared";
import { useChats } from "./use-chats";
import { useCharacterSummaries } from "./use-characters";
import { normalizeChatCharacterIds, parseChatMetadata } from "../lib/chat-display";
import { useChatStore } from "../stores/chat.store";
import { translate } from "../localization/i18n";

/**
 * Unread counts and the notification bubbles from the server's chat list (#10065). They lived in the chat list
 * (ChatSidebar), which only works while it is mounted and running: on a phone that was only while its sheet was
 * open, and the list now pauses when hidden like the other panels. AppShell runs this once, always.
 *
 * The character summaries use the same ids as the chat list, so both read one cached query.
 */
export function useChatUnreadHydration() {
  const { data: chats } = useChats();
  const hydrateUnread = useChatStore((s) => s.hydrateUnread);
  const characterIds = useMemo(() => {
    const ids = new Set<string>();
    for (const chat of chats ?? []) {
      for (const id of normalizeChatCharacterIds((chat as { characterIds?: unknown }).characterIds)) ids.add(id);
    }
    return Array.from(ids);
  }, [chats]);
  const { data: characterSummaries } = useCharacterSummaries(characterIds);

  useEffect(() => {
    const allChats = chats ?? [];
    const characters = new Map((characterSummaries ?? []).map((character) => [character.id, character]));
    const unread = allChats
      .map((chat) => {
        const metadata = parseChatMetadata(chat.metadata);
        const count = typeof metadata.autonomousUnreadCount === "number" ? metadata.autonomousUnreadCount : 0;
        if (count <= 0) return null;
        const characterId =
          (Array.isArray(metadata.autonomousUnreadCharacterIds)
            ? metadata.autonomousUnreadCharacterIds.find((id): id is string => typeof id === "string")
            : null) ?? normalizeChatCharacterIds(chat.characterIds)[0];
        const character = characterId ? characters.get(characterId) : null;
        return {
          chatId: chat.id,
          count,
          characterName: character?.name ?? translate("chat.notifications.someone"),
          avatarUrl: character?.avatarUrl ?? null,
          avatarCrop: character ? normalizeAvatarCrop(character.avatarCrop) : null,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
    hydrateUnread(
      unread,
      allChats.map((chat) => chat.id),
    );
  }, [chats, characterSummaries, hydrateUnread]);
}
