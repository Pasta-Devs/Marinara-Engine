import type { CharacterBook, CharacterBookEntry, CharacterData, DepthPrompt } from "../types/character.js";
import { estimateTextTokens } from "./token-estimator.js";

type CharacterTokenData = Partial<Omit<CharacterData, "alternate_greetings" | "character_book" | "extensions">> & {
  alternate_greetings?: unknown;
  character_book?: unknown;
  extensions?: unknown;
};

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

/** One prompt field (or group of fields) of a card with its estimated tokens. */
export type CardTokenRow = {
  /** The field (or group of fields) the row counts. */
  id: string;
  /** The English label; the Inspector localizes it. */
  label: string;
  tokens: number;
  /** For greetings: how many there are (the first message plus the alternates). For the lorebook: its entries. */
  count?: number;
};

function tokenRow(id: string, label: string, value: unknown): CardTokenRow | null {
  const tokens = estimateTextTokens(asString(value));
  return tokens > 0 ? { id, label, tokens } : null;
}

/**
 * A character card's prompt fields with their tokens, empty ones left out, in the order the editor shows them.
 * Only what a chat sends counts: not the name, creator notes or lorebook keys (panel 4 #24).
 */
export function characterPromptTokenRows(data: CharacterTokenData | Record<string, unknown>): CardTokenRow[] {
  const card = data as Record<string, unknown>;
  const extensions = asRecord(card.extensions);
  const greetings = [
    asString(card.first_mes),
    ...(Array.isArray(card.alternate_greetings) ? card.alternate_greetings.map(asString) : []),
  ].filter(Boolean);
  const greetingTokens = greetings.reduce((sum, greeting) => sum + estimateTextTokens(greeting), 0);
  const book = asRecord(card.character_book) as Partial<CharacterBook>;
  const entries = Array.isArray(book.entries)
    ? book.entries.map((entry) => asRecord(entry) as Partial<CharacterBookEntry>)
    : [];
  const bookTokens = entries.reduce((sum, entry) => sum + estimateTextTokens(asString(entry.content)), 0);
  return [
    tokenRow("description", "Description", card.description),
    tokenRow("personality", "Personality", card.personality),
    tokenRow("scenario", "Scenario", card.scenario),
    tokenRow("appearance", "Appearance", extensions.appearance),
    tokenRow("backstory", "Backstory", extensions.backstory),
    tokenRow("world", "World", extensions.world),
    greetingTokens > 0
      ? { id: "greetings", label: "Greetings", tokens: greetingTokens, count: greetings.length }
      : null,
    tokenRow("mes_example", "Example dialogue", card.mes_example),
    tokenRow("system_prompt", "System prompt", card.system_prompt),
    tokenRow("post_history_instructions", "Post-history instructions", card.post_history_instructions),
    tokenRow("depth_prompt", "Depth prompt", (asRecord(extensions.depth_prompt) as Partial<DepthPrompt>).prompt),
    bookTokens > 0
      ? { id: "character_book", label: "Embedded lorebook", tokens: bookTokens, count: entries.length }
      : null,
  ].filter((entry): entry is CardTokenRow => entry !== null);
}

/** The tokens of the longest greeting, which is what a chat that starts with it pays. */
export function largestGreetingTokens(data: CharacterTokenData | Record<string, unknown>): number {
  const card = data as Record<string, unknown>;
  const greetings = [card.first_mes, ...(Array.isArray(card.alternate_greetings) ? card.alternate_greetings : [])];
  return greetings.reduce<number>((largest, greeting) => Math.max(largest, estimateTextTokens(asString(greeting))), 0);
}

/** All rows together. Greetings count once: a chat starts with one of them, so the largest is what a chat pays. */
export function cardTokenTotal(rows: CardTokenRow[], largestGreeting = 0): number {
  return rows.reduce((sum, entry) => sum + (entry.id === "greetings" ? largestGreeting : entry.tokens), 0);
}

/**
 * A character card's tokens: its prompt cost, every prompt field plus the longest greeting. The Library grid, the
 * detail header, the token sort and the editor Inspector all show this one number (panel 4 #24).
 */
export function estimateCharacterCardTokens(data: CharacterTokenData): number {
  return cardTokenTotal(characterPromptTokenRows(data), largestGreetingTokens(data));
}

type PersonaTokenFields = Partial<
  Record<"description" | "personality" | "scenario" | "backstory" | "appearance" | "mes_example", unknown>
>;

/** A persona's prompt fields with their tokens, empty ones left out. */
export function personaPromptTokenRows(data: PersonaTokenFields | Record<string, unknown>): CardTokenRow[] {
  const persona = data as Record<string, unknown>;
  return [
    tokenRow("description", "Description", persona.description),
    tokenRow("personality", "Personality", persona.personality),
    tokenRow("scenario", "Scenario", persona.scenario),
    tokenRow("appearance", "Appearance", persona.appearance),
    tokenRow("backstory", "Backstory", persona.backstory),
    tokenRow("mes_example", "Example dialogue", persona.mes_example),
  ].filter((entry): entry is CardTokenRow => entry !== null);
}

/** Estimate the prompt-bearing text of a persona: the one estimate the panel, library, server sorts and Inspector share. */
export function estimatePersonaTokens(persona: PersonaTokenFields): number {
  return cardTokenTotal(personaPromptTokenRows(persona));
}
