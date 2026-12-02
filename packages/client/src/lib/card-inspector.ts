// ──────────────────────────────────────────────
// Editor Inspector: what a character or persona card costs, field by field
//
// The Inspector beside the character and persona editors on an ultrawide window lists each prompt field with its
// estimated tokens. The estimate is the same one the field footers and the Library use (estimateTextTokens).
// ──────────────────────────────────────────────
import { estimateTextTokens } from "@marinara-engine/shared";

export type CardTokenRow = {
  /** The field (or group of fields) the row counts. */
  id: string;
  /** The English label; the Inspector localizes it. */
  label: string;
  tokens: number;
  /** For greetings: how many there are (the first message plus the alternates). */
  count?: number;
};

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function row(id: string, label: string, value: unknown): CardTokenRow | null {
  const tokens = estimateTextTokens(text(value));
  return tokens > 0 ? { id, label, tokens } : null;
}

/** A character card's prompt fields with their tokens, empty ones left out, in the order the editor shows them. */
export function characterTokenRows(data: Record<string, unknown>): CardTokenRow[] {
  const extensions = record(data.extensions);
  const greetings = [
    text(data.first_mes),
    ...(Array.isArray(data.alternate_greetings) ? data.alternate_greetings.map(text) : []),
  ].filter(Boolean);
  const greetingTokens = greetings.reduce((sum, greeting) => sum + estimateTextTokens(greeting), 0);
  const book = record(data.character_book);
  const entries = Array.isArray(book.entries) ? book.entries.map(record) : [];
  const bookTokens = entries.reduce((sum, entry) => sum + estimateTextTokens(text(entry.content)), 0);
  return [
    row("description", "Description", data.description),
    row("personality", "Personality", data.personality),
    row("scenario", "Scenario", data.scenario),
    row("appearance", "Appearance", extensions.appearance),
    row("backstory", "Backstory", extensions.backstory),
    greetingTokens > 0
      ? { id: "greetings", label: "Greetings", tokens: greetingTokens, count: greetings.length }
      : null,
    row("mes_example", "Example dialogue", data.mes_example),
    row("system_prompt", "System prompt", data.system_prompt),
    row("post_history_instructions", "Post-history instructions", data.post_history_instructions),
    row("depth_prompt", "Depth prompt", record(extensions.depth_prompt).prompt),
    bookTokens > 0
      ? { id: "character_book", label: "Embedded lorebook", tokens: bookTokens, count: entries.length }
      : null,
  ].filter((entry): entry is CardTokenRow => entry !== null);
}

/** A persona's prompt fields with their tokens, empty ones left out. */
export function personaTokenRows(data: Record<string, unknown>): CardTokenRow[] {
  return [
    row("description", "Description", data.description),
    row("personality", "Personality", data.personality),
    row("scenario", "Scenario", data.scenario),
    row("appearance", "Appearance", data.appearance),
    row("backstory", "Backstory", data.backstory),
    row("mes_example", "Example dialogue", data.mes_example),
  ].filter((entry): entry is CardTokenRow => entry !== null);
}

/** All rows together. Greetings count once: a chat starts with one of them, so the largest is what a chat pays. */
export function cardTokenTotal(rows: CardTokenRow[], largestGreeting = 0): number {
  return rows.reduce((sum, entry) => sum + (entry.id === "greetings" ? largestGreeting : entry.tokens), 0);
}

/** The tokens of the longest greeting, which is what a chat that starts with it pays. */
export function largestGreetingTokens(data: Record<string, unknown>): number {
  const greetings = [data.first_mes, ...(Array.isArray(data.alternate_greetings) ? data.alternate_greetings : [])];
  return greetings.reduce<number>((largest, greeting) => Math.max(largest, estimateTextTokens(text(greeting))), 0);
}
