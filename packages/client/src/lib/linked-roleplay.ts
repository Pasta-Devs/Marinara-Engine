import type { Chat } from "@marinara-engine/shared";
import { parseChatMetadata } from "./chat-display";

export type LinkedRoleplayChoice = "outOfCharacter" | "inStory";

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
