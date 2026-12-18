// Professor Mari's documentation search and reads. platform/mari-documentation-files.ts finds and reads the files.
import {
  canonicalDocumentationFiles,
  MAX_DOC_AGGREGATE_BYTES,
  readBoundedMarkdown,
  readCanonicalDocumentationFile,
} from "../../platform/mari-documentation-files.js";
import {
  compareSearchResults,
  excerptForMatch,
  firstMarkdownHeading,
  iterateMarkdownHeadings,
  listMarkdownHeadings,
  markdownSections,
  queryTerms,
  readMarkdownHeading,
  sectionScore,
  type DocumentationSearchResponse,
  type DocumentationSearchResult,
} from "./documentation-text.js";
import { utf8ByteLength } from "@marinara-engine/shared";

export { readCanonicalDocumentationFile } from "../../platform/mari-documentation-files.js";
export {
  formatDocumentationGroundingExcerpts,
  formatDocumentationSearch,
  isExcludedDevelopmentDoc,
  listMarkdownHeadings,
  MIN_GROUNDING_SCORE,
  queryTerms,
  readMarkdownHeading,
  USER_DEVELOPMENT_DOCS,
  type DocumentationSearchResult,
} from "./documentation-text.js";

const MAX_DOC_SECTIONS = 20_000;
const MAX_DOC_MATCHES = 5_000;
const DEFAULT_SEARCH_LIMIT = 5;
const MAX_SEARCH_LIMIT = 8;
const DEFAULT_READ_CHARS = 8_000;
const MAX_READ_CHARS = 16_000;
const MAX_HEADINGS_IN_MISS = 40;

export async function searchCanonicalDocumentation(
  workspaceRoot: string,
  query: string,
  requestedLimit = DEFAULT_SEARCH_LIMIT,
): Promise<DocumentationSearchResponse> {
  const normalizedQuery = query.trim().slice(0, 200);
  if (normalizedQuery.length < 2) throw new Error("docs_search query must be at least 2 characters");
  const phrase = normalizedQuery.toLocaleLowerCase();
  const terms = queryTerms(normalizedQuery);
  const limit = Math.max(1, Math.min(MAX_SEARCH_LIMIT, Math.trunc(requestedLimit) || DEFAULT_SEARCH_LIMIT));
  const discovery = await canonicalDocumentationFiles(workspaceRoot);
  const results: DocumentationSearchResult[] = [];
  let bytesRead = 0;
  let sectionCount = 0;
  let matchCount = 0;
  let truncated = discovery.incomplete;

  fileLoop: for (const file of discovery.files) {
    const remainingBytes = MAX_DOC_AGGREGATE_BYTES - bytesRead;
    if (remainingBytes <= 0) {
      truncated = true;
      break;
    }
    const content = await readBoundedMarkdown(file.absolutePath, remainingBytes);
    if (content === null) {
      truncated = true;
      continue;
    }
    bytesRead += utf8ByteLength(content);
    const remainingSections = MAX_DOC_SECTIONS - sectionCount;
    if (remainingSections <= 0) {
      truncated = true;
      break;
    }
    const sectionBatch = markdownSections(file.path, content, remainingSections);
    for (const section of sectionBatch.sections) {
      sectionCount += 1;
      const score = sectionScore(section, phrase, terms);
      if (score > 0) {
        matchCount += 1;
        results.push({
          path: section.path,
          heading: section.heading,
          excerpt: excerptForMatch(section.content, phrase, terms),
          startLine: section.startLine,
          score,
        });
        results.sort(compareSearchResults);
        if (results.length > limit) results.pop();
        if (matchCount >= MAX_DOC_MATCHES) {
          truncated = true;
          break fileLoop;
        }
      }
      if (sectionCount >= MAX_DOC_SECTIONS) {
        truncated = true;
        break fileLoop;
      }
    }
    if (sectionBatch.truncated) {
      truncated = true;
      break;
    }
  }

  return { results, truncated };
}

export async function readCanonicalDocumentation(
  workspaceRoot: string,
  requestedPath: string,
  requestedHeading?: string,
  requestedMaxChars = DEFAULT_READ_CHARS,
) {
  const { path: normalized, content } = await readCanonicalDocumentationFile(workspaceRoot, requestedPath);
  const heading = requestedHeading?.trim();
  const section = heading ? readMarkdownHeading(normalized, content, heading) : null;
  if (heading && !section) {
    const available = listMarkdownHeadings(content);
    let hint: string;
    if (available.length === 0) {
      hint =
        " This document has no headings; omit `heading` to read the document (the result may be truncated by maxChars).";
    } else {
      const shown = available.slice(0, MAX_HEADINGS_IN_MISS);
      const more = available.length > shown.length ? `, …(+${available.length - shown.length} more)` : "";
      hint = ` Available headings: ${shown.map((entry) => `"${entry}"`).join(", ")}${more}.`;
    }
    throw new Error(`Heading not found in ${normalized}: "${heading}".${hint}`);
  }
  const selected = section?.content ?? content;
  const maxChars = Math.max(1_000, Math.min(MAX_READ_CHARS, Math.trunc(requestedMaxChars) || DEFAULT_READ_CHARS));
  const truncated = selected.length > maxChars;
  return {
    path: normalized,
    heading: section?.heading ?? firstMarkdownHeading(content),
    startLine: section?.startLine ?? 1,
    content: truncated ? `${selected.slice(0, maxChars).trimEnd()}\n…` : selected,
    truncated,
  };
}

/** The canonical docs for a picker: path plus the first heading (the file name when it has none). */
export async function listCanonicalDocumentation(
  workspaceRoot: string,
): Promise<Array<{ path: string; title: string }>> {
  const discovery = await canonicalDocumentationFiles(workspaceRoot);
  const docs = await Promise.all(
    discovery.files.map(async (file) => {
      const content = await readBoundedMarkdown(file.absolutePath).catch(() => null);
      const heading =
        content === null ? null : (iterateMarkdownHeadings(content.split(/\r?\n/)).next().value?.heading ?? null);
      return { path: file.path, title: heading?.trim() || file.path.split("/").pop() || file.path };
    }),
  );
  return docs.sort((a, b) => a.path.localeCompare(b.path));
}

export function formatDocumentationRead(result: Awaited<ReturnType<typeof readCanonicalDocumentation>>) {
  return [
    `Source: ${result.path}`,
    `Heading: ${result.heading}`,
    `Starts at line: ${result.startLine}${result.truncated ? " (bounded excerpt)" : ""}`,
    "",
    result.content,
  ].join("\n");
}
