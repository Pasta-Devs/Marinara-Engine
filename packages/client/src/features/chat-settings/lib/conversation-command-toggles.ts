import { CONVERSATION_COMMAND_AGENT_IDS, type ConversationCommandKey } from "@marinara-engine/shared";
import type { PackageTurnGameCommand } from "../../../hooks/use-capability-packages";

export { readConversationCommandToggles } from "@marinara-engine/shared";

export interface ConversationCommandToggleOption {
  /** The toggle key: a built-in command, or a package turn game's command type. */
  id: string;
  /** A package game's own texts; the built-in commands have catalog keys instead. */
  label?: string;
  description?: string;
  labelKey?: string;
  descriptionKey?: string;
  /** Values the description key is filled in with. */
  descriptionValues?: Record<string, string>;
}

const CONVERSATION_COMMAND_TOGGLE_OPTIONS: Array<ConversationCommandToggleOption & { id: ConversationCommandKey }> = [
  {
    id: "schedule_update",
    labelKey: "ui.chat.conversationcommands.scheduleUpdate",
    descriptionKey: "ui.chat.conversationcommands.scheduleUpdateDescription",
  },
  {
    id: "cross_post",
    labelKey: "ui.chat.conversationcommands.crossPost",
    descriptionKey: "ui.chat.conversationcommands.crossPostDescription",
  },
  {
    id: "selfie",
    labelKey: "ui.chat.conversationcommands.selfies",
    descriptionKey: "ui.chat.conversationcommands.selfiesDescription",
  },
  {
    id: "video",
    labelKey: "ui.chat.conversationcommands.videos",
    descriptionKey: "ui.chat.conversationcommands.videosDescription",
  },
  {
    id: "gallery",
    labelKey: "ui.chat.conversationcommands.gallery",
    descriptionKey: "ui.chat.conversationcommands.galleryDescription",
  },
  {
    id: "memory",
    labelKey: "ui.chat.conversationcommands.memories",
    descriptionKey: "ui.chat.conversationcommands.memoriesDescription",
  },
  {
    id: "scene",
    labelKey: "ui.chat.conversationcommands.scenes",
    descriptionKey: "ui.chat.conversationcommands.scenesDescription",
  },
  {
    id: "music",
    labelKey: "ui.chat.conversationcommands.music",
    descriptionKey: "ui.chat.conversationcommands.musicDescription",
  },
  {
    id: "haptic",
    labelKey: "ui.chat.conversationcommands.haptics",
    descriptionKey: "ui.chat.conversationcommands.hapticsDescription",
  },
  {
    id: "influence",
    labelKey: "ui.chat.conversationcommands.influence",
    descriptionKey: "ui.chat.conversationcommands.influenceDescription",
  },
  {
    id: "note",
    labelKey: "ui.chat.conversationcommands.notes",
    descriptionKey: "ui.chat.conversationcommands.notesDescription",
  },
  {
    id: "call",
    labelKey: "ui.chat.conversationcommands.calls",
    descriptionKey: "ui.chat.conversationcommands.callsDescription",
  },
  {
    id: "react",
    labelKey: "ui.chat.conversationcommands.reactions",
    descriptionKey: "ui.chat.conversationcommands.reactionsDescription",
  },
  {
    id: "uno",
    labelKey: "ui.chat.conversationcommands.lastCard",
    descriptionKey: "ui.chat.conversationcommands.lastCardDescription",
  },
  {
    id: "chess",
    labelKey: "ui.chat.conversationcommands.chess",
    descriptionKey: "ui.chat.conversationcommands.chessDescription",
  },
  {
    id: "poker",
    labelKey: "ui.chat.conversationcommands.poker",
    descriptionKey: "ui.chat.conversationcommands.pokerDescription",
  },
  {
    id: "eightball",
    labelKey: "ui.chat.conversationcommands.eightBallPool",
    descriptionKey: "ui.chat.conversationcommands.eightBallPoolDescription",
  },
  {
    id: "tic_tac_toe",
    labelKey: "ui.chat.conversationcommands.ticTacToe",
    descriptionKey: "ui.chat.conversationcommands.ticTacToeDescription",
  },
  {
    id: "rock_paper_scissors",
    labelKey: "ui.chat.conversationcommands.rockPaperScissors",
    descriptionKey: "ui.chat.conversationcommands.rockPaperScissorsDescription",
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
): ConversationCommandToggleOption[] {
  return [
    ...CONVERSATION_COMMAND_TOGGLE_OPTIONS.filter((command) => {
      const agentId = CONVERSATION_COMMAND_AGENT_IDS[command.id];
      return !agentId || installedAgentIds.has(agentId);
    }),
    ...packageTurnGames.map((game) => ({
      id: game.commandType,
      label: game.label,
      ...(game.description
        ? { description: game.description }
        : {
            descriptionKey: "ui.chat.conversationcommands.packageGameDescription",
            descriptionValues: { game: game.label },
          }),
    })),
  ];
}
