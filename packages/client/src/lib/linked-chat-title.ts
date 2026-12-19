import type { Chat } from "@marinara-engine/shared";
import type { TFunction } from "i18next";

import { normalizeChatCharacterIds } from "./chat-display";
import { readChatMetadata } from "./chat-wizard-defaults";

/**
 * "Text from Raven", with the chat it was sent in: a group by name, a private chat a Roleplay opened as private (#11157).
 * A linked one-to-one chat, or one that is gone, needs no more than the name.
 */
export function textFromTitle(t: TFunction, name: string, chat: Chat | null | undefined): string {
  const chatName = chat?.name?.trim();
  if (chat && chatName && normalizeChatCharacterIds(chat.characterIds).length > 1)
    return t("roleplay.linkedChat.textFromIn", { name, chat: chatName });
  if (chat && !chat.connectedChatId && typeof readChatMetadata(chat).dmOriginChatId === "string")
    return t("roleplay.linkedChat.textFromPrivate", { name });
  return t("roleplay.linkedChat.textFrom", { name });
}
