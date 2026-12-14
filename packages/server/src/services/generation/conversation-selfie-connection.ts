import { readConversationCommandToggles } from "@marinara-engine/shared";

type DefaultImageConnectionStore = {
  getDefaultForImageGeneration(): Promise<{ id?: unknown } | null>;
};

const ownSelfieConnectionId = (chatMeta: Record<string, unknown>) =>
  typeof chatMeta.imageGenConnectionId === "string" ? chatMeta.imageGenConnectionId.trim() : "";

/**
 * Whether the chat asked for selfies: the Selfies command turned on, or (older chats, never toggled) a Selfie model
 * picked. Chat Settings shows the switch on for the same two cases.
 */
export function conversationSelfiesTurnedOn(chatMeta: Record<string, unknown>): boolean {
  const toggle = readConversationCommandToggles(chatMeta.conversationCommandToggles).selfie;
  if (toggle === false) return false;
  return toggle === true || ownSelfieConnectionId(chatMeta).length > 0;
}

/**
 * The image connection a Conversation's selfies use: the chat's Selfie model, else (once the Selfies command was
 * turned on) the default Images model, as the gallery and Illustrator images do. Null when neither applies: the chat
 * then takes no selfies, and the character is not told about `[selfie]`. A chat that never turned Selfies on keeps
 * them off, so a default Images model does not start selfies, and image requests, in older chats.
 */
export async function resolveConversationSelfieConnectionId(
  chatMeta: Record<string, unknown>,
  connections: DefaultImageConnectionStore,
): Promise<string | null> {
  const own = ownSelfieConnectionId(chatMeta);
  if (own) return own;
  if (!conversationSelfiesTurnedOn(chatMeta)) return null;
  const fallback = await connections.getDefaultForImageGeneration().catch(() => null);
  return typeof fallback?.id === "string" && fallback.id.trim() ? fallback.id : null;
}

/** Shown when a selfie is asked for and neither the chat nor the Images job has an image model. */
export const NO_SELFIE_CONNECTION_ERROR =
  "No image model for selfies. Pick a Selfie model in Chat Settings, or a default Images model in Connections → Jobs.";
