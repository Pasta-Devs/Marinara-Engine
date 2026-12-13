import type { Dirent } from "node:fs";
import { lstat, readdir, readFile, realpath } from "node:fs/promises";
import { join, relative, resolve, sep } from "node:path";
import {
  compareSearchResults,
  EXCLUDED_DOC_DIRS,
  excerptForMatch,
  firstMarkdownHeading,
  isExcludedDevelopmentDoc,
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

export {
  formatDocumentationGroundingExcerpts,
  formatDocumentationSearch,
  isExcludedDevelopmentDoc,
  listMarkdownHeadings,
  MIN_GROUNDING_SCORE,
  queryTerms,
  readMarkdownHeading,
  USER_DEVELOPMENT_DOCS,
  type DocumentationSearchResponse,
  type DocumentationSearchResult,
} from "./documentation-text.js";

const MAX_DOC_FILE_BYTES = 1024 * 1024;
const MAX_DOC_CANDIDATES = 500;
const MAX_DOC_DIRECTORIES = 250;
const MAX_DOC_DEPTH = 8;
const MAX_DOC_AGGREGATE_BYTES = 8 * 1024 * 1024;
const MAX_DOC_SECTIONS = 20_000;
const MAX_DOC_MATCHES = 5_000;
const DEFAULT_SEARCH_LIMIT = 5;
const MAX_SEARCH_LIMIT = 8;
const DEFAULT_READ_CHARS = 8_000;
const MAX_READ_CHARS = 16_000;
const MAX_HEADINGS_IN_MISS = 40;

interface DocumentationDiscovery {
  files: Array<{ absolutePath: string; path: string }>;
  totalBytes: number;
  directories: number;
  incomplete: boolean;
  stopped: boolean;
}

async function addDocumentationCandidate(filePath: string, path: string, discovery: DocumentationDiscovery) {
  if (discovery.files.length >= MAX_DOC_CANDIDATES) {
    discovery.incomplete = true;
    discovery.stopped = true;
    return;
  }
  try {
    const info = await lstat(filePath);
    if (!info.isFile() || info.size > MAX_DOC_FILE_BYTES) {
      if (info.isFile()) discovery.incomplete = true;
      return;
    }
    if (discovery.totalBytes + info.size > MAX_DOC_AGGREGATE_BYTES) {
      discovery.incomplete = true;
      discovery.stopped = true;
      return;
    }
    discovery.files.push({ absolutePath: filePath, path });
    discovery.totalBytes += info.size;
  } catch {
    // A file can disappear during an update; omit it from this search.
  }
}

async function collectMarkdownFiles(
  dir: string,
  docsRoot: string,
  discovery: DocumentationDiscovery,
  depth: number,
): Promise<void> {
  if (discovery.stopped) return;
  if (depth > MAX_DOC_DEPTH || discovery.directories >= MAX_DOC_DIRECTORIES) {
    discovery.incomplete = true;
    discovery.stopped = true;
    return;
  }
  discovery.directories += 1;
  let entries: Dirent[];
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (discovery.stopped) return;
    if (entry.isDirectory()) {
      if (EXCLUDED_DOC_DIRS.has(entry.name.toLowerCase())) continue;
      await collectMarkdownFiles(join(dir, entry.name), docsRoot, discovery, depth + 1);
      continue;
    }
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith(".md")) continue;
    const relativeDir = relative(docsRoot, dir).split(sep).join("/");
    if (isExcludedDevelopmentDoc(relativeDir.toLowerCase(), entry.name)) continue;
    const absolutePath = join(dir, entry.name);
    const path = `docs/${relative(docsRoot, absolutePath).split(sep).join("/")}`;
    await addDocumentationCandidate(absolutePath, path, discovery);
  }
}

async function canonicalDocumentationFiles(workspaceRoot: string): Promise<DocumentationDiscovery> {
  const root = await realpath(resolve(workspaceRoot));
  const discovery: DocumentationDiscovery = {
    files: [],
    totalBytes: 0,
    directories: 0,
    incomplete: false,
    stopped: false,
  };
  await addDocumentationCandidate(join(root, "README.md"), "README.md", discovery);
  let docsRoot: string;
  try {
    docsRoot = await realpath(join(root, "docs"));
  } catch {
    return discovery;
  }
  if (!isPathWithin(root, docsRoot)) {
    discovery.incomplete = true;
    discovery.stopped = true;
    return discovery;
  }
  await collectMarkdownFiles(docsRoot, docsRoot, discovery, 0);
  return discovery;
}

async function readBoundedMarkdown(filePath: string, maxBytes = MAX_DOC_FILE_BYTES): Promise<string | null> {
  try {
    const info = await lstat(filePath);
    const byteLimit = Math.min(MAX_DOC_FILE_BYTES, Math.max(0, maxBytes));
    if (!info.isFile() || info.size > byteLimit) return null;
    const content = await readFile(filePath);
    if (content.byteLength > byteLimit) return null;
    return content.toString("utf8");
  } catch {
    return null;
  }
}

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

function isPathWithin(parent: string, child: string) {
  const normalizedParent = process.platform === "win32" ? parent.toLowerCase() : parent;
  const normalizedChild = process.platform === "win32" ? child.toLowerCase() : child;
  const prefix = normalizedParent.endsWith(sep) ? normalizedParent : `${normalizedParent}${sep}`;
  return normalizedChild === normalizedParent || normalizedChild.startsWith(prefix);
}

async function resolveCanonicalDocPath(workspaceRoot: string, requestedPath: string) {
  const normalized = requestedPath.trim().replace(/^\.\//u, "").replace(/\\/gu, "/");
  if (normalized !== "README.md" && (!normalized.startsWith("docs/") || !normalized.toLowerCase().endsWith(".md"))) {
    throw new Error("docs_read path must be README.md or an English Markdown file under docs/");
  }
  const segments = normalized.split("/");
  if (segments.some((segment) => !segment || segment === "." || segment === "..")) {
    throw new Error("docs_read path is invalid");
  }
  if (segments.slice(1).some((segment) => EXCLUDED_DOC_DIRS.has(segment.toLowerCase()))) {
    throw new Error("docs_read path is outside the canonical user documentation set");
  }
  if (isExcludedDevelopmentDoc(segments.slice(1, -1).join("/").toLowerCase(), segments.at(-1) ?? "")) {
    throw new Error("docs_read path is outside the canonical user documentation set");
  }
  const workspace = await realpath(resolve(workspaceRoot));
  const requested = resolve(workspace, ...segments);
  const requestedInfo = await lstat(requested);
  if (!requestedInfo.isFile()) throw new Error(`Documentation file not found: ${normalized}`);
  const canonicalTarget = await realpath(requested);
  if (normalized === "README.md") {
    const canonicalReadme = await realpath(join(workspace, "README.md"));
    if (canonicalTarget !== canonicalReadme || !isPathWithin(workspace, canonicalTarget)) {
      throw new Error("docs_read README path escapes the canonical workspace boundary");
    }
  } else {
    const canonicalDocsRoot = await realpath(join(workspace, "docs"));
    if (!isPathWithin(workspace, canonicalDocsRoot) || !isPathWithin(canonicalDocsRoot, canonicalTarget)) {
      throw new Error("docs_read path escapes the canonical documentation boundary");
    }
  }
  return { normalized, absolute: canonicalTarget };
}

/** Full bounded source for readers that apply their own output budget. */
export async function readCanonicalDocumentationFile(workspaceRoot: string, requestedPath: string) {
  const { normalized, absolute } = await resolveCanonicalDocPath(workspaceRoot, requestedPath);
  const content = await readBoundedMarkdown(absolute);
  if (content === null) throw new Error(`Documentation file not found or too large: ${normalized}`);
  return { path: normalized, content };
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
