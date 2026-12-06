import type { CharacterData } from "@marinara-engine/shared";

/**
 * The prose fields whose quotes the editor formats as the user types, the same for characters and personas
 * (#10015 D4d-2b, decision 8: the character's list, which also covers dialogue examples and creator notes).
 */
export const CARD_QUOTE_FIELD_KEYS = new Set<string>([
  "description",
  "personality",
  "scenario",
  "first_mes",
  "mes_example",
  "system_prompt",
  "post_history_instructions",
  "creator_notes",
]);

export const CARD_QUOTE_EXTENSION_KEYS = new Set(["appearance", "backstory", "publicFace"]);

export function formatCardFieldValue<K extends keyof CharacterData>(
  key: K,
  value: CharacterData[K],
  formatQuotes: (value: string) => string,
): CharacterData[K] {
  if (CARD_QUOTE_FIELD_KEYS.has(String(key)) && typeof value === "string") {
    return formatQuotes(value) as CharacterData[K];
  }
  if (key === "alternate_greetings" && Array.isArray(value)) {
    return value.map((entry) => (typeof entry === "string" ? formatQuotes(entry) : entry)) as CharacterData[K];
  }
  return value;
}

export function formatCardExtensionValue(
  key: string,
  value: unknown,
  formatQuotes: (value: string) => string,
): unknown {
  if (CARD_QUOTE_EXTENSION_KEYS.has(key) && typeof value === "string") return formatQuotes(value);
  if (key === "depth_prompt" && value && typeof value === "object" && "prompt" in value) {
    const depthPrompt = value as { prompt?: unknown };
    if (typeof depthPrompt.prompt === "string") return { ...value, prompt: formatQuotes(depthPrompt.prompt) };
  }
  return value;
}
