import type { Chat } from "@marinara-engine/shared";
import { parseChatMetadata } from "./chat-display";

export type LinkedRoleplayChoice = "outOfCharacter" | "inStory";

/**
 * The Roleplay a private chat still belongs to, which opened it, or null: the chat has no link of its own, and only the
 * character it was opened for. The server's `storyLinkOf` decides the same for the prompt.
 */
export function privateStoryChatId(chat: Chat): string | null {
  const { dmOriginChatId, dmTargetCharacterId } = parseChatMetadata(chat.metadata);
  if (chat.mode !== "conversation" || chat.connectedChatId || typeof dmOriginChatId !== "string") return null;
  const target = typeof dmTargetCharacterId === "string" ? dmTargetCharacterId : "";
  return chat.characterIds.length === 1 && (!target || chat.characterIds[0] === target) ? dmOriginChatId || null : null;
}

/**
 * The choice on the link between a Roleplay and a Conversation (#11192). It is saved on the Conversation. Null when there
 * is none to make: a Game, a running scene, or two chats that aren't linked to each other.
 */
export function linkedRoleplayChoice(
  roleplay: Chat | null | undefined,
  conversation: Chat | null | undefined,
): LinkedRoleplayChoice | null {
  if (roleplay?.mode !== "roleplay" || conversation?.mode !== "conversation") return null;
  if (roleplay.connectedChatId !== conversation.id || conversation.connectedChatId !== roleplay.id) return null;
  if (parseChatMetadata(roleplay.metadata).sceneStatus === "active") return null;
  return parseChatMetadata(conversation.metadata).linkedRoleplayInStory === true ? "inStory" : "outOfCharacter";
}
