import { useSyncExternalStore, type SetStateAction } from "react";
import type { ProfessorMariAttachment } from "./mari-chat-helpers";

/**
 * #10545: the files attached in her composer and not sent yet. They live outside her chat, which unmounts with her
 * window, so closing and opening her again keeps them, as her typed text is kept. One set for her composer, like
 * her one draft: switching her threads keeps them, a send or a new chat clears them. Memory only, like the chat
 * composers' files: pictures as data URLs would overflow localStorage, so a reload clears them (her text survives).
 *
 * Every write lands here, also one that comes after she closed (a file still reading, a send that failed), and an
 * open window shows it at once.
 */
let unsentFiles: ProfessorMariAttachment[] = [];
const listeners = new Set<() => void>();

function setUnsentFiles(next: SetStateAction<ProfessorMariAttachment[]>) {
  const value = typeof next === "function" ? next(unsentFiles) : next;
  if (value === unsentFiles) return;
  unsentFiles = value;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const readUnsentFiles = () => unsentFiles;

/** Her composer's files and their setter, shaped like the `useState` pair they replace. */
export function useMariComposerFiles() {
  return [useSyncExternalStore(subscribe, readUnsentFiles), setUnsentFiles] as const;
}
