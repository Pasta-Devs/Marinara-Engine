// ──────────────────────────────────────────────
// The "Trying <model>" note over the composer, per device (owner call O-03, QC panel 8)
// ──────────────────────────────────────────────
// Picking a catalog model a chat only tries showed two notices: a toast, then this note, which every device showed
// because it was read from the chat. Now the note alone says it, only on the device that picked the model, and it
// goes away once the chat's next reply is done.
import { isChatProvider } from "@marinara-engine/shared";
import { useChatStore } from "../stores/chat.store";

const STORAGE_KEY = "marinara-trying-model-notes";

type Notes = Record<string, string>;

function read(): Notes {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Notes) : {};
  } catch {
    return {};
  }
}

function write(notes: Notes): void {
  try {
    if (Object.keys(notes).length === 0) globalThis.localStorage?.removeItem(STORAGE_KEY);
    else globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(notes));
  } catch {
    /* storage full or blocked: the note just won't show */
  }
  for (const listener of listeners) listener();
}

const listeners = new Set<() => void>();

/** Calls `listener` whenever a note starts or ends. Returns the unsubscribe. */
export function subscribeTryingModelNotes(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** This device just picked `model` for the chat to try: show its note here. */
export function noteTryStarted(chatId: string, model: string): void {
  write({ ...read(), [chatId]: model });
}

/** Whether this device shows the note for the chat trying `model`. */
export function isTryNoteShown(chatId: string, model: string): boolean {
  return read()[chatId] === model;
}

/** Closed with ×, or the chat's next reply is done. */
export function endTryNote(chatId: string): void {
  const notes = read();
  if (!(chatId in notes)) return;
  delete notes[chatId];
  write(notes);
}

let watching = false;
/** Ends a chat's note when a reply in it finishes streaming. Installed once. */
export function watchRepliesForTryNotes(): void {
  if (watching) return;
  watching = true;
  useChatStore.subscribe((state, previous) => {
    if (previous.isStreaming && !state.isStreaming && previous.streamingChatId) endTryNote(previous.streamingChatId);
  });
}

/**
 * A chat's pick is a try when it names a catalog model that no saved Model of its account has (the same test the
 * note itself uses).
 */
export function isTryPick(
  choice: { connectionId: string; model?: string | null },
  rows: ReadonlyArray<{ id: string; accountId?: string | null; model?: string | null; provider?: string | null }>,
): boolean {
  if (!choice.model) return false;
  const carrier = rows.find((row) => row.id === choice.connectionId);
  if (!carrier?.accountId) return false;
  return !rows.some(
    (row) => row.accountId === carrier.accountId && row.model === choice.model && isChatProvider(row.provider),
  );
}
