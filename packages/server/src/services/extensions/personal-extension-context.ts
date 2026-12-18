import type { DB } from "../../db/connection.js";
import {
  normalizePersonalExtensionCapabilities,
  type CharacterData,
  type PersonalExtension,
  type PersonalExtensionCapability,
  type PersonalExtensionCharacterSnapshot,
  type PersonalExtensionPersonaSnapshot,
} from "@marinara-engine/shared";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { resolveChatUserIdentity } from "../chat-user-identity.js";
import { createChatsStorage } from "../storage/chats.storage.js";

export const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
export const CONTEXT_MAX_ID_LENGTH = 256;
export const CONTEXT_MAX_CHARACTER_IDS = 256;
export const CONTEXT_TEXT_BUDGET = 256_000;
export const CONTEXT_FIELD_LENGTH = 32_000;
export const CONTEXT_TAG_COUNT = 100;
export const CONTEXT_TAG_LENGTH = 256;

type ContextTextBudget = { remaining: number };
type ContextCharacterSource = { id: string; data: CharacterData };
type ContextPersonaSource = {
  id: string;
  source?: "persona" | "character";
  name: unknown;
  description: unknown;
  personality: unknown;
  scenario: unknown;
  backstory: unknown;
  appearance: unknown;
  tags: unknown;
  aboutMe: unknown;
  convoDisplayName: unknown;
};

function boundedContextText(value: unknown, budget: ContextTextBudget, max = CONTEXT_FIELD_LENGTH) {
  if (typeof value !== "string" || budget.remaining <= 0) return "";
  const text = value.slice(0, Math.min(max, budget.remaining));
  budget.remaining -= text.length;
  return text;
}

function boundedContextTags(value: unknown, budget: ContextTextBudget) {
  if (!Array.isArray(value)) return [];
  const tags: string[] = [];
  for (const candidate of value) {
    const tag = boundedContextText(candidate, budget, CONTEXT_TAG_LENGTH);
    if (!tag || tags.includes(tag)) continue;
    tags.push(tag);
    if (tags.length >= CONTEXT_TAG_COUNT) break;
  }
  return tags;
}

function characterContextSnapshot(
  character: ContextCharacterSource,
  budget: ContextTextBudget,
): PersonalExtensionCharacterSnapshot {
  const data = character.data;
  const extensions =
    data.extensions && typeof data.extensions === "object" ? (data.extensions as Record<string, unknown>) : {};
  return {
    id: character.id,
    name: boundedContextText(data.name, budget),
    description: boundedContextText(data.description, budget),
    personality: boundedContextText(data.personality, budget),
    scenario: boundedContextText(data.scenario, budget),
    firstMessage: boundedContextText(data.first_mes, budget),
    exampleDialogue: boundedContextText(data.mes_example, budget),
    creator: boundedContextText(data.creator, budget),
    characterVersion: boundedContextText(data.character_version, budget),
    tags: boundedContextTags(data.tags, budget),
    backstory: boundedContextText(extensions.backstory, budget),
    appearance: boundedContextText(extensions.appearance, budget),
    aboutMe: boundedContextText(extensions.aboutMe, budget),
    conversationDisplayName: boundedContextText(extensions.convoDisplayName, budget),
  };
}

function personaContextSnapshot(
  persona: ContextPersonaSource,
  budget: ContextTextBudget,
): PersonalExtensionPersonaSnapshot {
  return {
    id: persona.id,
    ...(persona.source ? { source: persona.source } : {}),
    name: boundedContextText(persona.name, budget),
    description: boundedContextText(persona.description, budget),
    personality: boundedContextText(persona.personality, budget),
    scenario: boundedContextText(persona.scenario, budget),
    backstory: boundedContextText(persona.backstory, budget),
    appearance: boundedContextText(persona.appearance, budget),
    tags: boundedContextTags(persona.tags, budget),
    aboutMe: boundedContextText(persona.aboutMe, budget),
    conversationDisplayName: boundedContextText(persona.convoDisplayName, budget),
  };
}

export function createPersonalExtensionRecordContext(options: {
  capabilities: readonly PersonalExtensionCapability[];
  characters: ContextCharacterSource[];
  persona: ContextPersonaSource | null;
}) {
  const capabilities = new Set(normalizePersonalExtensionCapabilities(options.capabilities));
  const budget = { remaining: CONTEXT_TEXT_BUDGET };
  return {
    characters: capabilities.has("read_active_characters")
      ? options.characters
          .slice(0, CONTEXT_MAX_CHARACTER_IDS)
          .map((character) => characterContextSnapshot(character, budget))
      : [],
    persona:
      capabilities.has("read_active_persona") && options.persona
        ? personaContextSnapshot(options.persona, budget)
        : null,
  };
}

function parseContextCharacterIds(value: unknown) {
  let candidates: unknown = value;
  if (typeof value === "string") {
    try {
      candidates = JSON.parse(value);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(candidates)) return [];
  return Array.from(
    new Set(
      candidates.filter(
        (candidate): candidate is string => typeof candidate === "string" && ID_PATTERN.test(candidate),
      ),
    ),
  ).slice(0, CONTEXT_MAX_CHARACTER_IDS);
}

function parseContextCharacter(row: { id: string; data: string } | null): ContextCharacterSource | null {
  if (!row) return null;
  try {
    const data = JSON.parse(row.data) as CharacterData;
    return data && typeof data === "object" ? { id: row.id, data } : null;
  } catch {
    return null;
  }
}

/** The active characters and persona of a chat, as far as the extension's capabilities let it read them. */
export async function readPersonalExtensionContext(
  db: DB,
  extension: Pick<PersonalExtension, "capabilities">,
  chatId: string,
) {
  const chatsStorage = createChatsStorage(db);
  const charactersStorage = createCharactersStorage(db);
  const chat = await chatsStorage.getById(chatId);
  if (!chat) return { characters: [], persona: null };

  const capabilities = new Set(extension.capabilities);
  const characterIds = parseContextCharacterIds(chat.characterIds);
  const characters = capabilities.has("read_active_characters")
    ? (await charactersStorage.getByIds(characterIds))
        .map((row) => parseContextCharacter(row))
        .filter((character): character is ContextCharacterSource => Boolean(character))
    : [];
  const identity = capabilities.has("read_active_persona")
    ? await resolveChatUserIdentity(charactersStorage, chat)
    : null;
  const persona = identity
    ? {
        id: identity.id,
        name: identity.name,
        description: identity.description,
        personality: identity.personality,
        scenario: identity.scenario,
        backstory: identity.backstory,
        appearance: identity.appearance,
        tags: identity.tags,
        aboutMe: identity.aboutMe,
        convoDisplayName: identity.convoDisplayName,
        source: identity.source,
      }
    : null;
  return createPersonalExtensionRecordContext({
    capabilities: extension.capabilities,
    characters,
    persona,
  });
}
