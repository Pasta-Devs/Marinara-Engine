import type { ConversationCommandToggles } from "@marinara-engine/shared";

/**
 * Build the command toggles that setup persists for the Selfie command. Setup no longer copies an image model into
 * the chat: an empty Selfie model follows the default Images model when the selfie is drawn (#10823), so a later
 * change of that default reaches this chat too.
 */
export function resolveConversationSelfieSetup(input: {
  commandToggles: ConversationCommandToggles;
  selfieCommandAvailable: boolean;
  selfieCommandEnabled: boolean;
}): { conversationCommandToggles: ConversationCommandToggles } {
  return {
    conversationCommandToggles: {
      ...input.commandToggles,
      ...(input.selfieCommandAvailable ? { selfie: input.selfieCommandEnabled } : {}),
    },
  };
}
