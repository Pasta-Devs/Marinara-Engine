import {
  includesTextForMatch,
  matchesAllCardSearchTags,
  normalizeTextForMatch,
  parseCardTagSearchTerms,
  trimmedStringOrEmpty,
} from "@marinara-engine/shared";
import { translate } from "../localization/i18n";

export type CardLibrarySearchQuery = {
  text: string;
  excludedTags: string[];
};

export type CardLibrarySearchDocument = {
  name?: unknown;
  /** Other names (`nameAliases`), matched like the name. */
  aliases?: readonly string[];
  title?: unknown;
  meta?: unknown;
  summary?: unknown;
  creatorNotes?: unknown;
  tags?: readonly string[];
  sections?: readonly { content?: unknown }[];
};

export function parseCardLibrarySearchQuery(value: string): CardLibrarySearchQuery {
  const excludedTags: string[] = [];
  const text = value
    .replace(/(?:^|\s)(?:-|!)(?:tag:|#)?(?:"([^"]+)"|(\S+))/gi, (_match, quoted: string, bare: string) => {
      const tag = (quoted ?? bare ?? "").trim();
      if (tag) excludedTags.push(normalizeTextForMatch(tag));
      return " ";
    })
    .replace(/\s+/gu, " ")
    .trim();

  return {
    text: normalizeTextForMatch(text),
    excludedTags,
  };
}

export function formatCardLibraryMeta(creator: unknown, version: unknown): string | null {
  const parts: string[] = [];
  const creatorText = trimmedStringOrEmpty(creator);
  const versionText = trimmedStringOrEmpty(version);
  if (creatorText) parts.push(creatorText);
  if (versionText) parts.push(`v${versionText}`);
  return parts.join(" · ") || null;
}

export function getCardLibrarySummary(values: readonly unknown[]): string {
  return values.map(trimmedStringOrEmpty).find(Boolean) ?? translate("ui.characters.cardLibrary.noCreatorNotes");
}

export function matchesCardLibrarySearch(document: CardLibrarySearchDocument, query: CardLibrarySearchQuery): boolean {
  const tags = document.tags ?? [];
  const tagSet = new Set(tags.map((tag) => normalizeTextForMatch(tag)));
  if (query.excludedTags.some((tag) => tagSet.has(tag))) return false;
  if (!query.text) return true;
  if (matchesAllCardSearchTags(tags, parseCardTagSearchTerms(query.text))) return true;

  return [
    document.name,
    ...(document.aliases ?? []),
    document.title,
    document.meta,
    document.summary,
    document.creatorNotes,
    ...tags,
    ...(document.sections ?? []).map((section) => section.content),
  ]
    .filter((value): value is string => typeof value === "string")
    .some((value) => includesTextForMatch(value, query.text));
}
