import { parseExtra } from "./prompt-attachments.js";

type ChatMessagesStore = {
  listMessages(chatId: string): Promise<Array<{ id?: string | null; role?: string | null }>>;
};

export async function findLastUserMessageIdBefore(
  chats: ChatMessagesStore,
  chatId: string,
  beforeMessageId?: string | null,
): Promise<string | null> {
  const rows = await chats.listMessages(chatId);
  const beforeIndex = beforeMessageId ? rows.findIndex((message) => message.id === beforeMessageId) : -1;
  if (beforeMessageId && beforeIndex < 0) return null;
  const startIndex = beforeIndex >= 0 ? beforeIndex - 1 : rows.length - 1;
  for (let index = startIndex; index >= 0; index -= 1) {
    const message = rows[index];
    if (message?.role === "user" && typeof message.id === "string") return message.id;
  }
  return null;
}

export function isMessageHiddenFromAI(message: { extra?: unknown }): boolean {
  return parseExtra(message.extra).hiddenFromAI === true;
}

export function getMessageHiddenFromAICharacterIds(message: { extra?: unknown }): string[] {
  const value = parseExtra(message.extra).hiddenFromAICharacterIds;
  if (!Array.isArray(value)) return [];
  return Array.from(
    new Set(
      value
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  );
}

export function getMessageConversationStartCharacterIds(message: { extra?: unknown }): string[] {
  const value = parseExtra(message.extra).conversationStartForCharacterIds;
  if (!Array.isArray(value)) return [];
  return Array.from(
    new Set(
      value
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  );
}

export function isMessageHiddenFromAIForCharacter(
  message: { extra?: unknown },
  characterId: string | null | undefined,
): boolean {
  if (isMessageHiddenFromAI(message)) return true;
  return typeof characterId === "string" && getMessageHiddenFromAICharacterIds(message).includes(characterId);
}
