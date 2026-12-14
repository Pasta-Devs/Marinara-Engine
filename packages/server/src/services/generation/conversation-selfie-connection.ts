type DefaultImageConnectionStore = {
  getDefaultForImageGeneration(): Promise<{ id?: unknown } | null>;
};

/**
 * The image connection a Conversation's selfies use: the chat's Selfie model, else the default Images model
 * (Connections → Jobs → Images), as the gallery and Illustrator images do. Null when neither is set: the chat then
 * takes no selfies, and the character is not told about `[selfie]`.
 */
export async function resolveConversationSelfieConnectionId(
  chatMeta: Record<string, unknown>,
  connections: DefaultImageConnectionStore,
): Promise<string | null> {
  const own = typeof chatMeta.imageGenConnectionId === "string" ? chatMeta.imageGenConnectionId.trim() : "";
  if (own) return own;
  const fallback = await connections.getDefaultForImageGeneration().catch(() => null);
  return typeof fallback?.id === "string" && fallback.id.trim() ? fallback.id : null;
}

/** Shown when a selfie is asked for and neither the chat nor the Images job has an image model. */
export const NO_SELFIE_CONNECTION_ERROR =
  "No image model for selfies. Pick a Selfie model in Chat Settings, or a default Images model in Connections → Jobs.";
