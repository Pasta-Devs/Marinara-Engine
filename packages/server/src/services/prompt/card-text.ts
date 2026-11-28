import { stripMacroComments } from "@marinara-engine/shared";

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
   * turn leaves out its referenced card (#9905); every other turn keeps these whole.
   */
  references: Map<string, string[]>;
};

export function createPromptCardTexts(): PromptCardTexts {
  return { cards: new Map(), injections: new Map(), references: new Map() };
}

export function recordCardText(texts: Map<string, string[]> | undefined, characterId: string, text: string): void {
  if (!texts || !text.trim()) return;
  const recorded = texts.get(characterId);
  if (recorded) recorded.push(text);
  else texts.set(characterId, [text]);
}
