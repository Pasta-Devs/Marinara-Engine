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
  currentDocPath,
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
  // A search can land on a maintenance section instead of the definition.
  // Carry only the bounded introduction from the very same file snapshot.
  // The requested section remains the entire visible tool result.
  const title = firstMarkdownHeading(content);
  const introduction =
    section && section.startLine > 1 && section.heading !== title
      ? headingProse(title, content.slice(0, 3200), content.length > 3200)
      : undefined;
  const selected = section?.content ?? content;
  const maxChars = Math.max(1_000, Math.min(MAX_READ_CHARS, Math.trunc(requestedMaxChars) || DEFAULT_READ_CHARS));
  const truncated = selected.length > maxChars;
  // A cut-off read names the headings it left out, so each can be read on its own.
  // Each line keeps its own newline (\n or \r\n) here, so offsets match the excerpt's.
  const rawLines = selected.split(/(?<=\n)/u);
  let offset = 0;
  const lineStarts = rawLines.map((line) => {
    const start = offset;
    offset += line.length;
    return start;
  });
  const inside = truncated ? [...iterateMarkdownHeadings(rawLines.map((line) => line.replace(/\r?\n$/u, "")))] : [];
  const firstLater = inside.findIndex((entry) => lineStarts[entry.index]! >= maxChars);
  const later = firstLater < 0 ? inside.length : firstLater;
  // The heading the cut falls in counts too, unless the cut lands exactly where the next one starts.
  const cutInside = later > 0 && (firstLater < 0 || lineStarts[inside[firstLater]!.index]! > maxChars);
  const laterHeadings = inside.slice(cutInside ? later - 1 : later).map((entry) => entry.heading);
  return {
    path: normalized,
    heading: section?.heading ?? title,
    ...(introduction ? { introduction } : {}),
    startLine: section?.startLine ?? 1,
    content: truncated ? `${selected.slice(0, maxChars).trimEnd()}\n…` : selected,
    truncated,
    ...(laterHeadings.length ? { laterHeadings } : {}),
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
    ...(result.laterHeadings
      ? [
          "",
          `Not shown in full: read one of these with \`heading\`: ${result.laterHeadings
            .slice(0, MAX_HEADINGS_IN_MISS)
            .map((entry) => `"${entry}"`)
            .join(
              ", ",
            )}${result.laterHeadings.length > MAX_HEADINGS_IN_MISS ? `, …(+${result.laterHeadings.length - MAX_HEADINGS_IN_MISS} more)` : ""}.`,
        ]
      : []),
  ].join("\n");
}

const guideSentences = new Intl.Segmenter("en", { granularity: "sentence" });

// In a prose paragraph the guide may illustrate a rule with fictional dialogue or a pair
// of sample phrases. Keep the rule, so each voice can choose its own illustration. Never
// filter the full documentation read, a standalone paragraph, or formatted instructions.
function guideProse(paragraph: string) {
  if (/[\n`*|#\[\]]/u.test(paragraph)) return paragraph;
  const sentences = [...guideSentences.segment(paragraph)].map(({ segment }) => segment);
  return sentences
    .filter((sentence, index) => {
      if (!index || /\b(?:must|only|never|cannot|requires?|unless|not|if|except)\b/iu.test(sentence)) return true;
      const illustration = /^(?:For example,|For instance,|Imagine |Suppose )/iu.test(sentence);
      const samplePair = /^(?:A|An) [^"“]+["“][^"”]+["”][^"“]*\b(?:can|could|might|would)\b[^"“]*["“][^"”]+["”]/u.test(
        sentence,
      );
      return !illustration && !samplePair;
    })
    .join("")
    .trim();
}

/** A heading lookup includes all its descendants. For a concept, keep the prose directly under that heading. */
export function documentationOverview(result: Awaited<ReturnType<typeof readCanonicalDocumentation>>) {
  const section = headingProse(result.heading, result.content, result.truncated);
  if (!section) return undefined;
  // Whole-page reads and parent headings can include the exact answer
  // below the overview. Only carry complete, bounded subsections from
  // this same read. Never guess how an excerpt or a fenced sample ends.
  const lines = result.content.split(/\r?\n/u);
  const headings = [...iterateMarkdownHeadings(lines)];
  const sections = headings.flatMap(({ heading, index }, i) => {
    if (heading === result.heading || (!i && result.startLine === 1)) return [];
    const next = headings[i + 1];
    if ((!next && result.truncated) || (next && next.level > headings[i]!.level)) return [];
    const text = lines
      .slice(index + 1, next?.index)
      .join("\n")
      .trim();
    return text && text.length <= 2400 ? [{ heading, text }] : [];
  });
  return {
    path: result.path,
    ...section,
    ...(sections.length ? { sections } : {}),
    ...(result.introduction ? { introduction: result.introduction } : {}),
  };
}

function headingProse(heading: string, content: string, truncated: boolean) {
  const lines = content.split(/\r?\n/u);
  const headings = iterateMarkdownHeadings(lines);
  const first = headings.next().value;
  const start = first?.heading === heading ? first.index + 1 : 0;
  const end = start ? headings.next().value?.index : first?.index;
  const text = lines.slice(start, end).join("\n").trim();
  if (!text || (truncated && end === undefined) || text.length > 2_400) return undefined;
  return {
    heading,
    text: text
      .split(/\n{2,}/u)
      .map(guideProse)
      .join("\n\n"),
  };
}
