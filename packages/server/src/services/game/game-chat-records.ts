// Game: reading a game chat's stored records (#10605): its metadata, card ids and transcript, the latest game state
// with tracker locks, and the Discord mirror of its messages.
import { logger } from "../../lib/logger.js";
import { readChatMetadataSecret } from "../../utils/stored-secrets.js";
import { postToDiscordWebhook } from "../discord-webhook.js";
import { createChatsStorage } from "../storage/chats.storage.js";
import { createGameStateStorage } from "../storage/game-state.storage.js";
import {
  applyTrackerFieldLocksToGameStatePatch,
  hasGameDmTag,
  readGameDmTurn,
  splitGameDmAsides,
} from "@marinara-engine/shared";
import { parseGameStateRow } from "../../routes/generate/generate-route-utils.js";
import { parseGameJsonish } from "./jsonish.js";
import { applyAllSegmentEdits } from "./segment-edits.js";

/** Parse chat.metadata which may be a JSON string from the DB. */
export function parseMeta(raw: unknown): Record<string, unknown> {
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw);
    } catch (err) {
      logger.warn(err, "[game.routes] Failed to parse chat metadata, returning empty object");
      return {};
    }
  }
  return (raw as Record<string, unknown>) ?? {};
}

function getDiscordWebhookUrl(meta: Record<string, unknown>): string {
  return readChatMetadataSecret(meta, "discordWebhookUrl");
}

export function mirrorGameMessageToDiscord(meta: Record<string, unknown>, content: string, username: string): void {
  const webhookUrl = getDiscordWebhookUrl(meta);
  if (!webhookUrl || !content.trim()) return;
  postToDiscordWebhook(webhookUrl, { content, username });
}

export type StoredChatRecord = Awaited<ReturnType<ReturnType<typeof createChatsStorage>["getById"]>>;

export async function updateLatestGameStateWithTrackerLocks(
  gameStateStore: ReturnType<typeof createGameStateStorage>,
  chatId: string,
  patch: Record<string, unknown>,
) {
  const latest = await gameStateStore.getLatest(chatId);
  if (!latest) return null;
  const lockedPatch = applyTrackerFieldLocksToGameStatePatch(
    patch,
    parseGameStateRow(latest as Record<string, unknown>),
  );
  return gameStateStore.updateLatest(chatId, lockedPatch as any);
}

export type GameTranscriptMessage = { id: string; role: string; content: string | null | undefined };

export function parseJSON(raw: string): unknown {
  return parseGameJsonish(raw);
}

/** A Game chat's own cards: its cast and its stored party, which may hold cards from either library. */
export function gameChatCardIds(chat: { characterIds?: unknown }, meta: Record<string, unknown>): string[] {
  const party = Array.isArray(meta.gamePartyCharacterIds)
    ? (meta.gamePartyCharacterIds as unknown[]).filter(
        (id): id is string => typeof id === "string" && id.trim().length > 0,
      )
    : [];
  return Array.from(new Set([...parseChatCharacterIds(chat.characterIds), ...party]));
}

export function parseChatCharacterIds(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((id): id is string => typeof id === "string" && id.trim().length > 0);
  if (typeof value !== "string" || !value.trim()) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
      : [];
  } catch {
    return [];
  }
}

export function applyGameSegmentEditsForPrompt(
  messages: GameTranscriptMessage[],
  meta: Record<string, unknown>,
): Array<{ role: string; content: string }> {
  const mappedMessages = messages.map((message) => ({
    role: message.role,
    content: message.content ?? "",
  }));
  applyAllSegmentEdits(mappedMessages, meta, messages);
  return mappedMessages;
}

export function isSessionConclusionMessage(content: string): boolean {
  const trimmed = content.trim();
  return trimmed.startsWith("**Session ") && trimmed.includes(" Concluded**");
}

export function formatGameTranscript(
  messages: Array<{ role: string; content: string }>,
  options: { dmNotes?: "keep" | "drop" } = {},
): string {
  return messages
    .flatMap((message) => {
      // A human DM's directions are their secret notes to the Game Master, not events: a reader that writes what
      // happened (progression, lorebook entries, portraits) never sees them, only the action and the DM's scene.
      if (options.dmNotes !== "drop" || message.role !== "user" || !hasGameDmTag(message.content))
        return [`[${message.role}] ${message.content}`];
      const { action, narration } = readGameDmTurn(message.content);
      // A ((note)) left inside them (an edited message) is the DM's too.
      const told = [action, narration]
        .map((part) => (part ? splitGameDmAsides(part).text : ""))
        .filter(Boolean)
        .join("\n\n");
      return told ? [`[${message.role}] ${told}`] : [];
    })
    .join("\n\n");
}
