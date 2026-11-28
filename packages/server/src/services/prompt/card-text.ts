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
  /** A character's own card: its Character Info block, example dialogue, depth prompt and post-history instructions. */
  cards: Map<string, string[]>;
  /** A chat member's `{{<ID>}}` card, added for the other members (#9905); the member's own turn leaves it out. */
  references: Map<string, string[]>;
};

export function createPromptCardTexts(): PromptCardTexts {
  return { cards: new Map(), references: new Map() };
}

export function recordCardText(texts: Map<string, string[]> | undefined, characterId: string, text: string): void {
  if (!texts || !text.trim()) return;
  const recorded = texts.get(characterId);
  if (recorded) recorded.push(text);
  else texts.set(characterId, [text]);
}
