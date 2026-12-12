// ──────────────────────────────────────────────
// Chat: Conversation's `/` list (ConversationInput): the commands, `/status`'s statuses and names
// ──────────────────────────────────────────────
import type { TFunction } from "i18next";
import { includesTextForMatch, normalizeTextForMatch, startsWithTextForMatch } from "@marinara-engine/shared";
import {
  getSlashCommandDescription,
  getSlashCompletions,
  type ConversationGameSlashContribution,
  type SlashCommand,
} from "../../../lib/slash-commands";

// Impersonate works in Conversation too (QC panel 7 owner call), so no slash command is hidden here any more.
const CONVERSATION_HIDDEN_SLASH_COMMANDS = new Set<string>();

export type ConversationSlashCompletion = {
  key: string;
  label: string;
  command?: SlashCommand;
  description?: string;
  insertValue: string;
  cursor: number;
  kind: "command" | "status" | "character";
};

export const CONVERSATION_STATUS_COMPLETIONS = [
  { value: "online", descriptionKey: "ui.chat.slash.statusCompletion.online" },
  { value: "idle", descriptionKey: "ui.chat.slash.statusCompletion.idle" },
  { value: "dnd", descriptionKey: "ui.chat.slash.statusCompletion.dnd" },
  { value: "offline", descriptionKey: "ui.chat.slash.statusCompletion.offline" },
  { value: "clear", descriptionKey: "ui.chat.slash.statusCompletion.clear" },
] as const;

/** A status `/status` sets (or `clear`). */
export type ConversationStatusChoice = (typeof CONVERSATION_STATUS_COMPLETIONS)[number]["value"];

export function isConversationHiddenSlashCommand(command: SlashCommand): boolean {
  return CONVERSATION_HIDDEN_SLASH_COMMANDS.has(command.name);
}

export function quoteSlashArgument(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  // Any quote mark: the command's tokens would read a bare 'Ghost' as Ghost.
  if (!/[\s"'\\\u2018\u201c]/u.test(trimmed)) return trimmed;
  return `"${trimmed.replace(/["\\]/g, "\\$&")}"`;
}

function buildSlashCommandPrefill(
  command: SlashCommand,
  characters?: Array<{ id: string; name: string }>,
): { value: string; cursor: number } {
  if (command.name === "status") {
    const firstCharacter = characters?.[0]?.name;
    const value = firstCharacter ? `/status online ${quoteSlashArgument(firstCharacter)}` : "/status online ";
    const cursor = value.length;
    return { value, cursor };
  }

  const value = `/${command.name} `;
  return { value, cursor: value.length };
}

function stripLeadingQuote(value: string): string {
  if (value.startsWith('"') || value.startsWith("'") || value.startsWith("\u201c") || value.startsWith("\u2018")) {
    return value.slice(1);
  }
  return value;
}

export function buildConversationSlashCompletions(
  input: string,
  characters: Array<{ id: string; name: string }> | undefined,
  availableCapabilityIds: ReadonlySet<string>,
  conversationGames: readonly ConversationGameSlashContribution[],
  translate: TFunction,
): ConversationSlashCompletion[] {
  if (!input.startsWith("/")) return [];

  const lowerInput = normalizeTextForMatch(input);
  if (lowerInput.startsWith("/status")) {
    const rest = input.slice("/status".length);
    if (rest.length === 0 || /^\s+$/.test(rest)) {
      return CONVERSATION_STATUS_COMPLETIONS.map((status) => ({
        key: `status:${status.value}`,
        label: status.value,
        description: translate(status.descriptionKey),
        insertValue: `/status ${status.value} `,
        cursor: `/status ${status.value} `.length,
        kind: "status",
      }));
    }

    if (!/^\s/.test(rest)) return [];

    const trimmedRest = rest.trimStart();
    const firstSpace = trimmedRest.indexOf(" ");
    const action = normalizeTextForMatch(firstSpace === -1 ? trimmedRest : trimmedRest.slice(0, firstSpace));

    if (firstSpace === -1) {
      return CONVERSATION_STATUS_COMPLETIONS.filter((status) => status.value.startsWith(action)).map((status) => ({
        key: `status:${status.value}`,
        label: status.value,
        description: translate(status.descriptionKey),
        insertValue: `/status ${status.value} `,
        cursor: `/status ${status.value} `.length,
        kind: "status",
      }));
    }

    if (!CONVERSATION_STATUS_COMPLETIONS.some((status) => status.value === action)) return [];

    const rawNameQuery = trimmedRest.slice(firstSpace + 1);
    const nameQuery = normalizeTextForMatch(stripLeadingQuote(rawNameQuery));
    return (characters ?? [])
      .filter((character) => {
        if (!nameQuery) return true;
        return startsWithTextForMatch(character.name, nameQuery) || includesTextForMatch(character.name, nameQuery);
      })
      .map((character) => {
        const insertValue = `/status ${action} ${quoteSlashArgument(character.name)}`;
        return {
          key: `character:${action}:${character.id}`,
          label: character.name,
          description: translate("ui.chat.slash.statusCompletionCharacter", { name: character.name, status: action }),
          insertValue,
          cursor: insertValue.length,
          kind: "character" as const,
        };
      });
  }

  // A command followed by a space keeps its card, as in roleplay; details after it close the list.
  return getSlashCompletions(input.trim(), { mode: "conversation", availableCapabilityIds, conversationGames })
    .filter((command) => !isConversationHiddenSlashCommand(command))
    .map((command) => {
      const { value, cursor } = buildSlashCommandPrefill(command, characters);
      return {
        key: `command:${command.name}`,
        label: `/${command.name}`,
        command,
        description:
          command.name === "status"
            ? [getSlashCommandDescription(command, translate), translate("ui.chat.slash.statusCommandHint")].join(". ")
            : getSlashCommandDescription(command, translate),
        insertValue: value,
        cursor,
        kind: "command" as const,
      };
    });
}
