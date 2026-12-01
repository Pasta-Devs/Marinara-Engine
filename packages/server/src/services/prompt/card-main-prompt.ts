import type { DB } from "../../db/connection.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { cardPromptText } from "./card-text.js";

const ORIGINAL_MACRO = /\{\{\s*original\s*\}\}/gi;

type MainPromptSection = {
  identifier: string;
  content: string;
  enabled: string;
  isMarker: string;
  forbidOverrides: string;
};

/**
 * SillyTavern's card system prompt override, for a card written for it: a card's system prompt that holds
 * `{{original}}` replaces the preset's Main prompt (the section an imported SillyTavern preset keeps as "main"),
 * with `{{original}}` standing for that Main text, so Main is not sent twice. Only one card answers at a time: a
 * prompt for several cards keeps the preset as it is. A Main prompt with "forbid overrides" is never replaced, and a
 * card system prompt without `{{original}}` keeps its place in the card. Returns the sections to assemble and the
 * card whose system prompt the Character marker must leave out.
 */
export async function applyCardMainPromptOverride<T extends MainPromptSection>(args: {
  db: DB;
  chatId: string;
  characterIds: readonly string[];
  sections: T[];
  impersonate?: boolean;
}): Promise<{ sections: T[]; cardSystemPromptAsMain: string | null }> {
  const unchanged = { sections: args.sections, cardSystemPromptAsMain: null };
  if (args.impersonate === true || args.characterIds.length !== 1) return unchanged;
  const main = args.sections.find(
    (section) => section.identifier === "main" && section.isMarker !== "true" && section.enabled === "true",
  );
  if (!main || main.forbidOverrides === "true") return unchanged;
  const characterId = args.characterIds[0]!;
  const row = await createCharactersStorage(args.db).getById(characterId, args.chatId);
  let systemPrompt = "";
  try {
    const data = row ? (JSON.parse(row.data) as { system_prompt?: unknown }) : null;
    systemPrompt = cardPromptText(data?.system_prompt);
  } catch {
    return unchanged;
  }
  ORIGINAL_MACRO.lastIndex = 0;
  if (!systemPrompt || !ORIGINAL_MACRO.test(systemPrompt)) return unchanged;
  ORIGINAL_MACRO.lastIndex = 0;
  const content = systemPrompt.replace(ORIGINAL_MACRO, () => main.content);
  return {
    sections: args.sections.map((section) => (section === main ? { ...section, content } : section)),
    cardSystemPromptAsMain: characterId,
  };
}
