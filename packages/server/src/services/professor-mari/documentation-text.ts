// Professor Mari's documentation tools without the file reads: which docs count, Markdown sections and headings,
// search ranking, and the text the tools return. platform/mari-documentation-files.ts finds and reads the files, and
// documentation-tools.ts re-exports these.

// docs/contrib maps contributor PR series; quick answers cited its headings ("A4c. Shutdown") to users.
export const EXCLUDED_DOC_DIRS = new Set(["evidence", "pr-evidence", "screenshots", "examples", "i18n", "contrib"]);
/** The only docs/development files that are user docs; the docs viewer lists the same set, in this order. */
export const USER_DEVELOPMENT_DOCS = [
  "architecture-map.md",
  "frontend.md",
  "file-storage.md",
  "noodle-internals.md",
  "ios-pwa-safe-area.md",
  "localization.md",
];

/**
 * Guides that moved, old path -> new path, both relative to docs/. Package manifests, saved links and older
 * clients still name the old paths, so the docs viewer and Professor Mari's reader follow these instead of failing.
 */
export const MOVED_DOCS: Readonly<Record<string, string>> = {
  "configuration/features.md": "settings/features.md",
  "prompts/prompt-overrides.md": "media/prompt-overrides.md",
  "game/ltx-2-3-storyboards.md": "media/ltx-2-3-storyboards.md",
  "development/ruleset-creators-guide.md": "extending/ruleset-design-guide.md",
};

/** The current path for a docs/-relative guide path, following MOVED_DOCS (matched without regard to case). */
export function currentDocPath(relativePath: string): string {
  const key = relativePath.toLowerCase();
  for (const [from, to] of Object.entries(MOVED_DOCS)) {
    if (from === key) return to;
  }
  return relativePath;
}

/**
 * docs/development is developer reference: only USER_DEVELOPMENT_DOCS at its top level are user docs.
 * Internal plans, value tables and mockup notes there (omnibar-*.md) are never searched, read or served.
 * `relativeDir` is relative to docs/, forward slashes.
 */
export function isExcludedDevelopmentDoc(relativeDir: string, fileName: string): boolean {
  const isDevelopmentDoc = relativeDir === "development" || relativeDir.startsWith("development/");
  return isDevelopmentDoc && !(relativeDir === "development" && USER_DEVELOPMENT_DOCS.includes(fileName));
}
const MAX_EXCERPT_CHARS = 700;

interface DocumentationSection {
  path: string;
  heading: string;
  content: string;
  startLine: number;
}

export interface DocumentationSearchResult {
  path: string;
  heading: string;
  excerpt: string;
  startLine: number;
  score: number;
}

export interface DocumentationSearchResponse {
  results: DocumentationSearchResult[];
  truncated: boolean;
}

export function markdownSections(
  path: string,
  content: string,
  maxSections: number,
): { sections: DocumentationSection[]; truncated: boolean } {
  const lines = content.split(/\r?\n/);
  const headings: Array<{ index: number; heading: string }> = [];
  let overflowIndex: number | null = null;
  for (const [index, line] of lines.entries()) {
    const match = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/u);
    if (!match) continue;
    if (headings.length >= Math.max(1, maxSections)) {
      overflowIndex = index;
      break;
    }
    headings.push({ index, heading: match[2]!.trim() });
  }
  if (headings.length === 0) {
    return {
      sections: [{ path, heading: "Document overview", content, startLine: 1 }],
      truncated: false,
    };
  }

  const sections: DocumentationSection[] = [];
  if (headings[0]!.index > 0) {
    sections.push({
      path,
      heading: "Document overview",
      content: lines.slice(0, headings[0]!.index).join("\n"),
      startLine: 1,
    });
  }
  headings.forEach((heading, index) => {
    const end = headings[index + 1]?.index ?? overflowIndex ?? lines.length;
    sections.push({
      path,
      heading: heading.heading,
      content: lines.slice(heading.index + 1, end).join("\n"),
      startLine: heading.index + 1,
    });
  });
  return {
    sections: sections.slice(0, maxSections),
    truncated: overflowIndex !== null || sections.length > maxSections,
  };
}

export function firstMarkdownHeading(content: string) {
  return iterateMarkdownHeadings(content.split(/\r?\n/)).next().value?.heading ?? "Document overview";
}

/**
 * Iterate ATX headings, skipping fenced code blocks and preserving terminal '#'
 * characters that belong to the heading text (e.g. "C#"). Shared by heading
 * listing and lookup so the two always agree on what counts as a heading.
 */
export function* iterateMarkdownHeadings(
  lines: string[],
): Generator<{ index: number; level: number; heading: string }> {
  let fence: { char: string; length: number } | null = null;
  for (const [index, line] of lines.entries()) {
    const fenceMatch = line.match(/^ {0,3}(`{3,}|~{3,})[ \t]*(.*)$/u);
    // A backtick run with a backtick after it on the line is inline code, not a fence.
    if (fenceMatch && !(fenceMatch[1]![0] === "`" && fenceMatch[2]!.includes("`"))) {
      const run = fenceMatch[1]!;
      const marker = run[0]!;
      // Close only on the same marker, an equal-or-longer run, and no trailing text.
      if (fence === null) fence = { char: marker, length: run.length };
      else if (marker === fence.char && run.length >= fence.length && fenceMatch[2]!.trim() === "") fence = null;
      continue;
    }
    if (fence !== null) continue;
    // Closing '#' run is stripped only when whitespace-separated, so "C#" survives.
    const match = line.match(/^(#{1,6})[ \t]+(.+?)(?:[ \t]+#+)?[ \t]*$/u);
    if (match) yield { index, level: match[1]!.length, heading: match[2]!.trim() };
  }
}

export function listMarkdownHeadings(content: string): string[] {
  return [...iterateMarkdownHeadings(content.split(/\r?\n/))].map((entry) => entry.heading);
}

export function readMarkdownHeading(
  path: string,
  content: string,
  requestedHeading: string,
  /** Which of several headings with this text, counted from 0. */
  occurrence = 0,
): DocumentationSection | null {
  const lines = content.split(/\r?\n/);
  const normalizedHeading = requestedHeading.toLocaleLowerCase();
  const headings = [...iterateMarkdownHeadings(lines)];
  let skip = occurrence;
  for (const [position, entry] of headings.entries()) {
    if (entry.heading.toLocaleLowerCase() !== normalizedHeading || skip-- > 0) continue;
    let end = lines.length;
    for (let next = position + 1; next < headings.length; next += 1) {
      if (headings[next]!.level <= entry.level) {
        end = headings[next]!.index;
        break;
      }
    }
    return {
      path,
      heading: entry.heading,
      content: lines.slice(entry.index + 1, end).join("\n"),
      startLine: entry.index + 1,
    };
  }
  return null;
}

// Question words match nearly every page, so they never rank a guide on their own.
const QUERY_STOP_WORDS = new Set([
  "a",
  "an",
  "and",
  "are",
  "be",
  "can",
  "do",
  "does",
  "for",
  "how",
  "i",
  "in",
  "is",
  "it",
  "me",
  "my",
  "of",
  "on",
  "or",
  "so",
  "the",
  "this",
  "to",
  "what",
  "why",
  "with",
]);

export function queryTerms(query: string) {
  return [...new Set(query.toLocaleLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}_-]*/gu) ?? [])].filter(
    (term) => term.length > 1 && !QUERY_STOP_WORDS.has(term),
  );
}

function countOccurrences(text: string, needle: string) {
  if (!needle) return 0;
  let count = 0;
  let offset = 0;
  while ((offset = text.indexOf(needle, offset)) !== -1) {
    count += 1;
    offset += Math.max(needle.length, 1);
  }
  return count;
}

export function sectionScore(section: DocumentationSection, phrase: string, terms: string[]) {
  const path = section.path.toLocaleLowerCase();
  const heading = section.heading.toLocaleLowerCase();
  const content = section.content.toLocaleLowerCase();
  let score = countOccurrences(content, phrase) * 12;
  if (heading.includes(phrase)) score += 30;
  if (path.includes(phrase)) score += 18;
  for (const term of terms) {
    score += Math.min(countOccurrences(content, term), 12);
    if (heading.includes(term)) score += 8;
    if (path.includes(term)) score += 5;
  }
  return score;
}

export function excerptForMatch(content: string, phrase: string, terms: string[]) {
  const lines = content.split(/\r?\n/);
  const needles = [phrase, ...terms].filter(Boolean);
  const matchIndex = lines.findIndex((line) => {
    const normalized = line.toLocaleLowerCase();
    return needles.some((needle) => normalized.includes(needle));
  });
  const start = Math.max(0, matchIndex === -1 ? 0 : matchIndex - 1);
  const excerpt = lines
    .slice(start, start + 5)
    .join("\n")
    .trim();
  if (excerpt.length <= MAX_EXCERPT_CHARS) return excerpt;
  return `${excerpt.slice(0, MAX_EXCERPT_CHARS - 1).trimEnd()}…`;
}

export function compareSearchResults(a: DocumentationSearchResult, b: DocumentationSearchResult) {
  return b.score - a.score || a.path.localeCompare(b.path) || a.startLine - b.startLine;
}

export function formatDocumentationSearch(query: string, response: DocumentationSearchResponse) {
  const { results, truncated } = response;
  if (results.length === 0) {
    return `No canonical documentation matches found for: ${query.trim()}${truncated ? " (search stopped at the safe corpus limit)" : ""}`;
  }
  return [
    `Canonical documentation matches for: ${query.trim()}`,
    truncated ? "Note: search stopped at the safe corpus limit; results may be incomplete." : "",
    ...results.map(
      (result, index) =>
        `${index + 1}. Source: ${result.path} — Heading: ${result.heading} — Line: ${result.startLine}\n${result.excerpt}`,
    ),
  ]
    .filter(Boolean)
    .join("\n\n");
}

const MAX_GROUNDING_EXCERPT_CHARS = 260;
const MAX_GROUNDING_RESULTS = 3;
// A page that matches one stray word is not grounding for a quick answer (one phrase hit scores 12).
export const MIN_GROUNDING_SCORE = 12;

/**
 * A compact, prompt-ready rendering of docs search results: one line per
 * result, excerpt flattened and capped well below the tool-call excerpt
 * limit. Built for a quick-answer grounding hint (bounded, not a citation
 * block), so it does not carry the "truncated" note or numbering that
 * {@link formatDocumentationSearch} uses for the tool-call surface.
 */
export function formatDocumentationGroundingExcerpts(
  results: DocumentationSearchResult[],
  limit = MAX_GROUNDING_RESULTS,
): string {
  return results
    .filter((result) => result.score >= MIN_GROUNDING_SCORE)
    .slice(0, limit)
    .map((result) => {
      const flattened = result.excerpt.replace(/\s+/gu, " ").trim();
      const excerpt =
        flattened.length > MAX_GROUNDING_EXCERPT_CHARS
          ? `${flattened.slice(0, MAX_GROUNDING_EXCERPT_CHARS - 1).trimEnd()}…`
          : flattened;
      return `- ${result.path} — ${result.heading}: ${excerpt}`;
    })
    .join("\n");
}
