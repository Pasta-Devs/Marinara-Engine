import {
  setAgentCardContextMode,
  type AgentContext,
  type ChatSummaryContextSources,
  type CustomAgentContextSources,
} from "@marinara-engine/shared";
import { buildLoreBlock } from "../agents/agent-executor.js";
import type { CharacterPromptInfo } from "./character-prompt-context.js";

/** The persona fields a summary request can carry, already macro-resolved. */
export interface SummaryPersonaContext {
  name: string;
  description: string;
  personality?: string;
  backstory?: string;
  appearance?: string;
  scenario?: string;
  publicFace?: string;
}

/**
 * The context block a Roleplay Chat Summary request carries before the previous summaries and the chat log
 * (#10946): every character in the chat by name, then the cards and persona its Context Sources choose, in the
 * agents' own `<lore>` format.
 */
export function buildSummaryContextBlock(args: {
  sources: ChatSummaryContextSources;
  /** Every character in the chat, disabled ones included, in chat order. */
  characters: readonly Pick<CharacterPromptInfo, "id" | "name">[];
  /** Their cards, loaded only when the Characters source is on. */
  characterCards: readonly CharacterPromptInfo[];
  persona: SummaryPersonaContext | null;
}): string {
  const blocks: string[] = [];
  const names = args.characters.map((character) => character.name.trim()).filter(Boolean);
  if (names.length > 0) {
    blocks.push(
      [
        "<characters_in_chat>",
        "Every character in this chat, including ones who are not in the current scene:",
        ...names.map((name) => `- ${name}`),
        "</characters_in_chat>",
      ].join("\n"),
    );
  }

  let cardSources = {} as CustomAgentContextSources;
  cardSources = setAgentCardContextMode(cardSources, "characters", args.sources.characters);
  cardSources = setAgentCardContextMode(cardSources, "persona", args.sources.persona);
  const wantsCards = args.sources.characters !== "off" && args.characterCards.length > 0;
  const wantsPersona = args.sources.persona !== "off" && !!args.persona;
  if (wantsCards || wantsPersona) {
    // buildLoreBlock reads only the cards and the persona from the context.
    const context = {
      characters: args.characterCards,
      persona: args.persona,
      gameState: null,
    } as unknown as AgentContext;
    blocks.push(buildLoreBlock(context, cardSources));
  }
  return blocks.join("\n\n");
}

/** The user message of a summary request: the context block, the previous summaries, then the chat log. */
export function formatRoleplaySummaryRequestContent(args: {
  contextBlock?: string;
  previousSummaryText: string;
  previousSummaryCount: number;
  chatLog: string;
}): string {
  const previousLabel = args.previousSummaryCount === 1 ? "Previous summary" : "Previous summaries";
  return (
    (args.contextBlock ? `${args.contextBlock}\n\n` : "") +
    (args.previousSummaryText ? `${previousLabel}:\n${args.previousSummaryText}\n\n` : "") +
    `Recent conversation:\n${args.chatLog}`
  );
}
