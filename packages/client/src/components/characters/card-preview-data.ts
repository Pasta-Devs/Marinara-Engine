// The card shape the preview window shows, built from a character, persona or lorebook.
import {
  estimatePersonaTokens,
  normalizeAvatarCrop,
  normalizeNameAliases,
  type AvatarCrop,
  type CharacterData,
  type Persona,
  trimmedStringOrEmpty,
} from "@marinara-engine/shared";
import type { LorebookListItem } from "../../hooks/use-lorebooks";
import { getCharacterTitle } from "../../lib/character-display";
import { formatCardLibraryMeta, getCardLibrarySummary } from "../../lib/card-library-search";
import { estimateCharacterCardTokens } from "../../lib/character-token-count";
import { resolveSelfCardAssets } from "../../lib/card-asset-links";

export type LibrarySection = { title: string; content: string };

export type LibraryCard = {
  id: string;
  name: string;
  aliases: string[];
  title: string | null;
  meta: string | null;
  summary: string;
  avatarPath: string | null;
  avatarCrop?: AvatarCrop;
  createdAt: string;
  updatedAt: string;
  tags: string[];
  /** Absent for kinds without a card-text estimate (lorebooks show their entry count instead). */
  tokenEstimate?: number;
  /** Lorebooks: number of entries, shown in place of the token estimate. */
  entryCount?: number;
  favorite: boolean;
  /** Lorebooks: globally enabled. */
  active?: boolean;
  creatorNotes: string;
  hasExplicitSummary: boolean;
  sections: LibrarySection[];
};

// Characters

type ParsedCharacterRow = {
  id: string;
  comment?: string | null;
  avatarPath: string | null;
  createdAt: string;
  updatedAt: string;
  parsed: Partial<CharacterData> & {
    extensions?: Record<string, unknown>;
  };
};

function getCharacterSections(char: ParsedCharacterRow): LibrarySection[] {
  // card://self gallery images, such as greeting images saved locally (#7221), show from this character's gallery.
  return [
    { title: "chat.settings.inlineEditor.fields.description", content: trimmedStringOrEmpty(char.parsed.description) },
    { title: "chat.settings.inlineEditor.fields.personality", content: trimmedStringOrEmpty(char.parsed.personality) },
    { title: "chat.settings.inlineEditor.fields.scenario", content: trimmedStringOrEmpty(char.parsed.scenario) },
    { title: "ui.cardLibrary.sections.openingMessage", content: trimmedStringOrEmpty(char.parsed.first_mes) },
  ]
    .map((section) => ({ ...section, content: resolveSelfCardAssets(section.content, char.id) }))
    .filter((section) => section.content);
}

export function toCharacterLibraryCard(char: ParsedCharacterRow): LibraryCard {
  const name = trimmedStringOrEmpty(char.parsed.name) || "Unnamed";
  return {
    id: char.id,
    name,
    aliases: normalizeNameAliases(char.parsed.extensions?.nameAliases),
    title: getCharacterTitle({ name, comment: char.comment }),
    meta: formatCardLibraryMeta(char.parsed.creator, char.parsed.character_version),
    summary: getCardLibrarySummary([
      char.parsed.summary,
      char.parsed.creator_notes,
      char.parsed.description,
      char.parsed.personality,
    ]),
    avatarPath: char.avatarPath,
    avatarCrop: normalizeAvatarCrop(char.parsed.extensions?.avatarCrop) ?? undefined,
    createdAt: char.createdAt,
    updatedAt: char.updatedAt,
    tags: (Array.isArray(char.parsed.tags) ? char.parsed.tags : []).filter(
      (tag): tag is string => typeof tag === "string" && tag.trim().length > 0,
    ),
    tokenEstimate: estimateCharacterCardTokens(char.parsed),
    favorite: !!char.parsed.extensions?.fav,
    creatorNotes: trimmedStringOrEmpty(char.parsed.creator_notes),
    hasExplicitSummary: Boolean(trimmedStringOrEmpty(char.parsed.summary)),
    sections: getCharacterSections(char),
  };
}

// Personas

export function toPersonaLibraryCard(persona: Persona): LibraryCard {
  return {
    id: persona.id,
    name: trimmedStringOrEmpty(persona.name) || "Unnamed",
    aliases: persona.nameAliases,
    title: trimmedStringOrEmpty(persona.comment) || null,
    meta: formatCardLibraryMeta(persona.creator, persona.personaVersion),
    summary: getCardLibrarySummary([
      persona.summary,
      persona.creatorNotes,
      persona.description,
      persona.personality,
      persona.backstory,
    ]),
    avatarPath: persona.avatarPath,
    avatarCrop: persona.avatarCrop ?? undefined,
    createdAt: persona.createdAt,
    updatedAt: persona.updatedAt,
    tags: persona.tags.filter((tag) => tag.trim().length > 0),
    tokenEstimate: estimatePersonaTokens(persona),
    favorite: false,
    creatorNotes: trimmedStringOrEmpty(persona.creatorNotes),
    hasExplicitSummary: Boolean(trimmedStringOrEmpty(persona.summary)),
    sections: [
      { title: "chat.settings.inlineEditor.fields.description", content: trimmedStringOrEmpty(persona.description) },
      { title: "chat.settings.inlineEditor.fields.personality", content: trimmedStringOrEmpty(persona.personality) },
      { title: "chat.settings.inlineEditor.fields.scenario", content: trimmedStringOrEmpty(persona.scenario) },
      { title: "chat.settings.inlineEditor.fields.backstory", content: trimmedStringOrEmpty(persona.backstory) },
      { title: "chat.settings.inlineEditor.fields.appearance", content: trimmedStringOrEmpty(persona.appearance) },
      {
        title: "chat.settings.inlineEditor.fields.exampleDialogue",
        content: trimmedStringOrEmpty(persona.mes_example),
      },
    ].filter((section) => section.content),
  };
}

// Lorebooks

export function toLorebookLibraryCard(lorebook: LorebookListItem): LibraryCard {
  const description = trimmedStringOrEmpty(lorebook.description);
  const owners = [...(lorebook.characterNames ?? []), ...(lorebook.personaNames ?? [])].filter(Boolean);
  return {
    id: lorebook.id,
    name: trimmedStringOrEmpty(lorebook.name) || "Unnamed",
    aliases: [],
    // The character/persona a lorebook belongs to, as the Lorebooks panel shows under its name.
    title: owners.length > 0 ? owners.join(", ") : null,
    meta: null,
    summary: getCardLibrarySummary([description]),
    avatarPath: lorebook.imagePath,
    avatarCrop: normalizeAvatarCrop(lorebook.imageCrop) ?? undefined,
    createdAt: lorebook.createdAt,
    updatedAt: lorebook.updatedAt,
    tags: lorebook.tags.filter((tag) => tag.trim().length > 0),
    entryCount: lorebook.entryCount ?? 0,
    tokenEstimate: lorebook.tokenEstimate,
    favorite: false,
    active: lorebook.enabled,
    creatorNotes: "",
    hasExplicitSummary: false,
    sections: description ? [{ title: "chat.settings.inlineEditor.fields.description", content: description }] : [],
  };
}
