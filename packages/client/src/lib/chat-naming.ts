/**
 * One naming rule for a new chat, whichever button starts it (QC panel 3 #12): it is named after its characters
 * ("Luna", "Luna, Sam"), and a name another chat already has gets the next free number, "Luna (2)", "Luna (3)", the
 * way a second connection to the same service is numbered. The chat's mode shows beside its name everywhere, so the
 * name leaves it out. Branches of one chat share its name, so they count once. Numbers count within one mode (QC
 * panel 4 #33, owner's call): the chat list shows one mode at a time, so a Roleplay "Luna" never makes the first
 * Conversation with Luna "Luna (2)".
 */
export interface NamedChat {
  id: string;
  name: string;
  groupId?: string | null;
  mode?: string | null;
}

export type ChatBeingNamed = { id?: string | null; groupId?: string | null; mode?: string | null };

/** The characters' names joined, or `fallback` when none is known yet. */
export function chatNameForCharacters(names: ReadonlyArray<string | null | undefined>, fallback: string): string {
  const known = names.map((name) => name?.trim()).filter((name): name is string => !!name);
  return known.length > 0 ? known.join(", ") : fallback;
}

/**
 * `base`, or `base (n)` with the lowest n from 2 that no other chat is named. `own` is the chat being named: chats in
 * its branch group, which share its name, don't count, and with a mode only chats of that mode count.
 */
export function numberedChatName(
  base: string,
  chats: ReadonlyArray<NamedChat> | null | undefined,
  own?: ChatBeingNamed,
): string {
  const trimmed = base.trim();
  if (!trimmed || !chats?.length) return trimmed;
  const taken = new Set(
    chats
      .filter((chat) => chat.id !== own?.id && !(own?.groupId && chat.groupId === own.groupId))
      .filter((chat) => !own?.mode || !chat.mode || chat.mode === own.mode)
      .map((chat) => chat.name.trim().toLocaleLowerCase()),
  );
  if (!taken.has(trimmed.toLocaleLowerCase())) return trimmed;
  let n = 2;
  while (taken.has(`${trimmed} (${n})`.toLocaleLowerCase())) n += 1;
  return `${trimmed} (${n})`;
}

/**
 * The name a new chat gets wherever it starts, Home's setup or a character's page: its characters' names, numbered
 * when another chat has it, else `fallback` ("New Roleplay") while no character is known.
 */
export function newChatName(
  names: ReadonlyArray<string | null | undefined>,
  fallback: string,
  chats: ReadonlyArray<NamedChat> | null | undefined,
  own?: ChatBeingNamed,
): string {
  const base = chatNameForCharacters(names, "");
  return base ? numberedChatName(base, chats, own) : fallback;
}

/**
 * Whether a chat still has the name it was made with before any character joined ("New Roleplay", "New Conversation"
 * or a numbered one of them), so the first character to join may name it as the setup would (QC panel 6, p1-06). A
 * name the user typed is never one of these.
 */
export function isPlaceholderChatName(name: string | null | undefined, placeholders: ReadonlyArray<string>): boolean {
  const trimmed = name?.trim().replace(/\s+\(\d+\)$/u, "");
  if (!trimmed) return true;
  return placeholders.some((placeholder) => placeholder.trim().toLocaleLowerCase() === trimmed.toLocaleLowerCase());
}
