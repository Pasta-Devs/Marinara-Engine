import { CONVERSATION_COMMAND_AGENT_IDS, type ConversationCommandKey } from "@marinara-engine/shared";
import type { PackageTurnGameCommand } from "../../../hooks/use-capability-packages";

export { readConversationCommandToggles } from "@marinara-engine/shared";

export interface ConversationCommandToggleOption {
  /** The toggle key: a built-in command, or a package turn game's command type. */
  id: string;
  label: string;
  description: string;
  /** Catalog keys for the label and description; entries without them still show their English text. */
  labelKey?: string;
  descriptionKey?: string;
  /** Values the description key is filled in with. */
  descriptionValues?: Record<string, string>;
}

export const CONVERSATION_COMMAND_TOGGLE_OPTIONS: Array<
  ConversationCommandToggleOption & { id: ConversationCommandKey }
> = [
  {
    id: "schedule_update",
    label: "Schedule Updates",
    description: "Let characters change their current status and activity.",
  },
  {
    id: "cross_post",
    label: "Cross-Post",
    description: "Let characters redirect a message into another shared chat.",
  },
  {
    id: "selfie",
    label: "Selfies",
    description: "Let characters request a generated selfie.",
  },
  {
    id: "video",
    label: "Videos",
    description: "Let characters send short video messages.",
    labelKey: "ui.chat.conversationcommands.videos",
    descriptionKey: "ui.chat.conversationcommands.videosDescription",
  },
  {
    id: "gallery",
    label: "Gallery Pictures",
    description: "Let characters send a picture from their own Gallery. Only pictures with a description are offered.",
    labelKey: "ui.chat.conversationcommands.gallery",
    descriptionKey: "ui.chat.conversationcommands.galleryDescription",
  },
  {
    id: "memory",
    label: "Memories",
    description: "Let characters create memories for other characters.",
  },
  {
    id: "scene",
    label: "Scenes",
    description: "Let characters start an immersive scene from the conversation.",
  },
  {
    id: "music",
    label: "Music",
    description: "Let characters play songs through the active Music Player.",
  },
  {
    id: "haptic",
    label: "Haptics",
    description: "Let characters control connected haptic devices.",
  },
  {
    id: "influence",
    label: "Influence",
    description: "Let characters send one-shot influence to a connected chat.",
  },
  {
    id: "note",
    label: "Notes",
    description: "Let characters save durable notes for a connected chat.",
  },
  {
    id: "call",
    label: "Calls",
    description: "Let characters ring you for a Conversation call.",
  },
  {
    id: "react",
    label: "Reactions",
    description: "Let characters react to messages with emoji badges.",
  },
  {
    id: "uno",
    label: "Last Card",
    description: "Let characters start a game of Last Card at the table when you agree to play.",
  },
  {
    id: "chess",
    label: "Chess",
    description: "Let characters accept a one-on-one chess challenge at the table.",
  },
  {
    id: "poker",
    label: "Poker",
    description: "Let characters sit down for a game of Texas Hold'em poker at the table.",
  },
  {
    id: "eightball",
    label: "8-Ball Pool",
    description: "Let characters rack up a game of 8-ball pool at the table.",
  },
  {
    id: "tic_tac_toe",
    label: "Tic-Tac-Toe",
    description: "Let characters accept a one-on-one tic-tac-toe challenge at the table.",
  },
  {
    id: "rock_paper_scissors",
    label: "Rock-Paper-Scissors",
    description: "Let characters accept a one-on-one rock-paper-scissors match at the table.",
  },
];

/**
 * The Commands toggles a chat offers: the built-in commands whose package is installed, then each installed
 * package turn game a character can start by tag (Blackjack, Wordle). The server lists only games without a
 * built-in toggle, so none appears twice.
 */
export function buildConversationCommandToggleOptions(
  installedAgentIds: ReadonlySet<string>,
  packageTurnGames: readonly PackageTurnGameCommand[],
  builtInOptions: ReadonlyArray<
    ConversationCommandToggleOption & { id: ConversationCommandKey }
  > = CONVERSATION_COMMAND_TOGGLE_OPTIONS,
): ConversationCommandToggleOption[] {
  return [
    ...builtInOptions.filter((command) => {
      const agentId = CONVERSATION_COMMAND_AGENT_IDS[command.id];
      return !agentId || installedAgentIds.has(agentId);
    }),
    ...packageTurnGames.map((game) => ({
      id: game.commandType,
      label: game.label,
      description: game.description ?? `Let characters start a game of ${game.label} when you agree to play.`,
      ...(game.description
        ? {}
        : {
            descriptionKey: "ui.chat.conversationcommands.packageGameDescription",
            descriptionValues: { game: game.label },
          }),
    })),
  ];
}
