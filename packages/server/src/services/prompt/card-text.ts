import { stripMacroComments, type CharacterMacroProfile } from "@marinara-engine/shared";

export function cardPromptText(value: unknown): string {
  return typeof value === "string" ? stripMacroComments(value).trim() : "";
}

/**
 * #9427: with Impersonate's Public Faces switch on, an impersonated turn sees a character only as
 * its name and Public Face, in place of everything else its card sends. Returns "" when the switch
 * is off or the card has no Public Face, so the full card stays.
 */
export function impersonatePublicFaceText(
  data: { extensions?: { publicFace?: unknown } | null } | null | undefined,
  impersonatePublicFaces: boolean | undefined,
): string {
  return impersonatePublicFaces === true ? cardPromptText(data?.extensions?.publicFace) : "";
}

/**
 * #10252: a Roleplay chat with Send Public Face on sends the persona as its name and Public Face in place of its
 * card fields, when it has one. Never on a turn the model writes as the persona: pass `impersonate` for impersonated
 * turns and regenerated user messages alike.
 */
export function sendsPersonaPublicFace(
  chatMode: string,
  chatMeta: { personaPublicFaceEnabled?: unknown },
  options: { impersonate?: boolean },
): boolean {
  return chatMode === "roleplay" && chatMeta.personaPublicFaceEnabled === true && options.impersonate !== true;
}

/**
 * The text a prompt holds from each character's card, keyed by character ID, so an Individual group turn
 * leaves out exactly the other characters' cards and keeps lorebook entries, Author's Notes and preset
 * blocks that mention them (#9904).
 */
export type PromptCardTexts = {
  /** A character's own card blocks: its Character Info block and example dialogue. */
  cards: Map<string, string[]>;
  /** A character's depth prompt and post-history instructions, each injected as a message of its own. */
  injections: Map<string, string[]>;
  /**
   * Each `{{<ID>}}` card added to the prompt, by the referenced character's or persona's ID. A chat member's own
   * turn leaves out its referenced card (#9905), and so does every turn outside the card's readers.
   */
  references: Map<string, ReferencedCardText[]>;
  /** Each character depth prompt as injected, for Peek prompt to name it. Never sent. */
  depthPrompts: Array<{ characterId: string; content: string; depth: number }>;
};

/** The responders whose Individual group turns read a text, or null for every turn (#9905). */
export type PromptReaders = readonly string[] | null;

export type ReferencedCardText = {
  text: string;
  /** The turns whose own text references the card; the other turns leave it out. */
  readers: PromptReaders;
  /** The card's name and fields, which a turn that must leave the card out checks if it no longer finds it whole. */
  profile?: CharacterMacroProfile;
};

export function createPromptCardTexts(): PromptCardTexts {
  return { cards: new Map(), injections: new Map(), references: new Map(), depthPrompts: [] };
}

export function recordCardText(texts: Map<string, string[]> | undefined, characterId: string, text: string): void {
  if (!texts || !text.trim()) return;
  const recorded = texts.get(characterId);
  if (recorded) recorded.push(text);
  else texts.set(characterId, [text]);
}

export function joinReaders(a: PromptReaders, b: PromptReaders): PromptReaders {
  return a === null || b === null ? null : [...new Set([...a, ...b])];
}

/** The turns of `readers` that `covered` leaves out, with null standing for every one of `turnIds`. */
export function readersBeyond(
  readers: PromptReaders,
  covered: PromptReaders | undefined,
  turnIds: readonly string[],
): PromptReaders {
  if (covered === undefined || readers?.length === 0) return readers;
  return covered === null ? [] : (readers ?? turnIds).filter((id) => !covered.includes(id));
}

/** The turns the recorded `{{<ID>}}` cards of one character or persona reach, or undefined when none was added. */
export function referencedCardReaders(
  references: ReadonlyMap<string, readonly ReferencedCardText[]>,
  id: string,
): PromptReaders | undefined {
  return references.get(id)?.reduce<PromptReaders>((readers, card) => joinReaders(readers, card.readers), []);
}

/**
 * Records a `{{<ID>}}` card. A copy with the same text as one already recorded only reaches more turns, so it
 * returns false and the prompt keeps the one copy.
 */
export function recordReferencedCard(
  references: Map<string, ReferencedCardText[]>,
  id: string,
  text: string,
  readers: PromptReaders = null,
  profile?: CharacterMacroProfile,
): boolean {
  if (!text.trim()) return false;
  const recorded = references.get(id) ?? [];
  const same = recorded.find((card) => card.text === text);
  if (same) {
    same.readers = joinReaders(same.readers, readers);
    return false;
  }
  recorded.push({ text, readers, ...(profile ? { profile } : {}) });
  references.set(id, recorded);
  return true;
}
