// Optional Decision model check for Conversation selfies.
//
// Off by default. When a chat turns it on, the Decision model reads a reply that mentions a photo but got no selfie
// command, neither written nor recovered by the word rules, and says whether it sends one now. Like Illustrator's
// Decision checks it only ever adds a reason to act.

import { logger } from "../../lib/logger.js";
import type { CharacterCommand, SelfieCommand } from "../conversation/character-commands.js";
import type { DecisionBackend } from "../decision/decision-default.js";
import { buildDecisionState } from "./agent-activation-questions.js";
import { filterEnabledConversationCommands, isConversationCommandEnabled } from "./conversation-command-runtime.js";
import { conversationSelfiesTurnedOn } from "./conversation-selfie-connection.js";

export const SELFIE_DECISION_STATEMENT = "In the latest message, the character sends a photo of themselves right now.";

/** Keeps the model out of replies that cannot mean a photo. Wider than the word rules: compounds and emoji count. */
const PHOTO_HINT_RE = /selfie|foto|photo|\b(?:pic|picture|bild)s?\b|📸|📷|写真|照片|사진/iu;

/** The selfie the Decision model reads in a reply, or null. Never throws: without an answer nothing is added. */
export async function recoverDecisionSelfieCommand(args: {
  response: string;
  latestUserMessage?: string | null;
  characterName: string;
  userName: string;
  chatMeta: Record<string, unknown>;
  existingCommands: CharacterCommand[];
  resolveBackend: () => Promise<DecisionBackend | null>;
}): Promise<SelfieCommand | null> {
  const { chatMeta } = args;
  if (chatMeta.selfieDecisionCheck !== true) return null;
  if (!isConversationCommandEnabled(chatMeta, "selfie") || !conversationSelfiesTurnedOn(chatMeta)) return null;
  if (args.existingCommands.some((command) => command.type === "selfie")) return null;
  if (!PHOTO_HINT_RE.test(args.response)) return null;

  const command: SelfieCommand = { type: "selfie" };
  if (filterEnabledConversationCommands([command], chatMeta).length === 0) return null;
  try {
    const backend = await args.resolveBackend();
    if (!backend) return null;
    const messages = [
      ...(args.latestUserMessage
        ? [{ role: "user" as const, content: args.latestUserMessage, name: args.userName }]
        : []),
      { role: "assistant" as const, content: args.response, name: args.characterName },
    ];
    const state = buildDecisionState(messages, messages.length, backend.maxStateTokens);
    const answers = await backend.ask(state, [{ id: "selfie", instructions: SELFIE_DECISION_STATEMENT }]);
    const probability = answers?.get("selfie");
    return probability !== undefined && probability >= backend.calibration.defaultThreshold ? command : null;
  } catch (error) {
    logger.warn(error, "[generate] Decision model selfie check failed");
    return null;
  }
}
