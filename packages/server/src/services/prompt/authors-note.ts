// ──────────────────────────────────────────────
// Author's Note: frequency, role and placement
//
// The note goes into the chat at its depth. With the System role it is its own message there, as before (post-
// processing then sends it inside the message it lands after). With the User or Assistant role it is merged into a
// chat message of that role instead of being sent as a separate turn, as card depth prompts are: most models
// accept only one system message at the top and expect user and assistant turns to alternate.
// ──────────────────────────────────────────────
import type { LorebookRole } from "@marinara-engine/shared";
import { injectAtDepth, type PromptMessage } from "../lorebook/prompt-injector.js";

export type AuthorsNoteRole = LorebookRole;

export const DEFAULT_AUTHORS_NOTE_DEPTH = 4;

/** A whole number of 0 or more, else the fallback. */
function wholeNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : fallback;
}

export function normalizeAuthorsNoteDepth(value: unknown): number {
  return wholeNumber(value, DEFAULT_AUTHORS_NOTE_DEPTH);
}

/** Every N messages: 1 (the default) is every reply, 0 turns the note off. */
export function normalizeAuthorsNoteInterval(value: unknown): number {
  return wholeNumber(value, 1);
}

export function normalizeAuthorsNoteRole(value: unknown): AuthorsNoteRole {
  return value === "user" || value === "assistant" ? value : "system";
}

/**
 * Whether the note goes into this reply's prompt, as SillyTavern decides it: the number of the person's messages in
 * the chat must be a multiple of the interval. 1 always sends it, 0 never does, and before the person has written
 * the interval's number of messages it waits.
 */
export function isAuthorsNoteDue(interval: unknown, userMessageCount: number): boolean {
  const every = normalizeAuthorsNoteInterval(interval);
  if (every === 0) return false;
  if (every === 1) return true;
  return userMessageCount >= every && userMessageCount % every === 0;
}

/** The note's settings from a chat's metadata, or null when it has no text. */
export function readAuthorsNoteSettings(chatMeta: Record<string, unknown>) {
  const text = typeof chatMeta.authorNotes === "string" ? chatMeta.authorNotes.trim() : "";
  if (!text) return null;
  return {
    text,
    depth: normalizeAuthorsNoteDepth(chatMeta.authorNotesDepth),
    interval: normalizeAuthorsNoteInterval(chatMeta.authorNotesInterval),
    role: normalizeAuthorsNoteRole(chatMeta.authorNotesRole),
  };
}

type MergeTarget = PromptMessage & {
  historyPart?: "past" | "recent";
  hiddenFromAICharacterIds?: string[];
  conversationStartForCharacterIds?: string[];
  whisperSourceId?: string;
  providerMetadata?: Record<string, unknown>;
};

/** A chat message the note can be added to without changing who sees it, a cached part, or a reasoning signature. */
function canTake(message: MergeTarget, role: AuthorsNoteRole): boolean {
  return (
    message.role === role &&
    message.historyPart !== "past" &&
    !message.hiddenFromAICharacterIds?.length &&
    !message.conversationStartForCharacterIds?.length &&
    !message.whisperSourceId &&
    !message.providerMetadata
  );
}

/**
 * Adds the note to the prompt. Returns the messages and the depth it went in at (how many chat messages follow the
 * message holding it), for Peek prompt.
 *
 * System: its own message at its depth (unchanged behaviour). User or Assistant: added, after a blank line, to the
 * end of the chat message at its depth when that message has the role; otherwise to the nearest older message of
 * that role, else the nearest newer one. A chat with no message of that role gets it as a system message at its
 * depth, as before.
 */
export function injectAuthorsNote<T extends PromptMessage>(
  messages: T[],
  note: { content: string; depth: number; role: AuthorsNoteRole },
): { messages: T[]; depth: number } {
  const depth = normalizeAuthorsNoteDepth(note.depth);
  if (note.role !== "system") {
    const tagged = messages.flatMap((message, index) => (message.contextKind === "history" ? [index] : []));
    const chat =
      tagged.length > 0
        ? tagged
        : messages.flatMap((message, index) =>
            message.role === "user" || message.role === "assistant" ? [index] : [],
          );
    // The message at depth N is the one with N chat messages after it (a System note at depth N lands right after it).
    const start = Math.max(0, chat.length - 1 - depth);
    const order = [
      ...chat.slice(0, start + 1).reverse(), // at its depth, then older
      ...chat.slice(start + 1), // then newer
    ];
    const target = order.find((index) => canTake(messages[index] as MergeTarget, note.role));
    if (target !== undefined) {
      const result = [...messages];
      const holder = result[target]!;
      result[target] = { ...holder, content: holder.content ? `${holder.content}\n\n${note.content}` : note.content };
      return { messages: result, depth: chat.length - 1 - chat.indexOf(target) };
    }
  }
  return {
    messages: injectAtDepth(messages, [{ content: note.content, role: "system", depth }]) as T[],
    depth,
  };
}
