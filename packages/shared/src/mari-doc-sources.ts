import type { MariWorkspaceToolTrace } from "./types/professor-mari-workspace.js";

/** A path relative to Engine's docs folder, with the heading as printed in the guide. */
export interface MariDocSource {
  path: string;
  heading?: string;
}

export interface MariDocSources {
  /** Keep the original citation text for copy, history and detecting edits to the answer. */
  footer: string;
  entries: MariDocSource[];
}

export function mariDocSource(path: string, heading?: string): MariDocSource | null {
  const relative = path.replace(/^(?:\.\/)?docs\//u, "");
  if (
    !/^(?:[\w.-]+\/)*[\w.-]+\.md$/iu.test(relative) ||
    relative.split("/").some((part) => part === ".." || part === ".")
  )
    return null;
  const title = heading
    ?.trim()
    .replace(/^(?:"(.+)"|“(.+)”|'(.+)'|‘(.+)’)$/u, "$1$2$3$4")
    .trim();
  return title ? { path: relative, heading: title } : { path: relative };
}

export function uniqueMariDocSources(entries: MariDocSource[]): MariDocSource[] {
  const unique = new Map<string, MariDocSource>();
  for (const entry of entries) {
    const key = entry.path + "#" + (entry.heading ?? "").toLowerCase();
    if (!unique.has(key)) unique.set(key, entry);
  }
  return [...unique.values()];
}

const sourceLabel = /^(?:#{1,4}\s+)?(?:\*\*)?sources?(?:\*\*)?(?:\s*:(?:\*\*)?|(?=\s*(?:\n|$)))\s*/iu;
const guideLine = /^(.*?\S)\s+·\s+`(docs\/[\w./-]+\.md)`$/u;

const repeatedLabel =
  /(?:\n|([.!?])[ \t]+)(?:#{1,4}[ \t]+)?[*_]{0,2}(?:guides?|sources?|docs?|documentation|references?)[*_]{0,2}:[*_]{0,2}\s*(?:[-*•][ \t]+)?(?=`?docs\/)/giu;
const markedTitle = /^(?:\*\*[^*\n]+\*\*|__[^_\n]+__|“[^”\n]+”|"[^"\n]+"|`[^`\n]+`|\*[^*\n]+\*)/u;

/** Offsets of Markdown code blocks, including the unclosed tail of a streaming reply. */
export function* mariCodeFences(text: string) {
  let open: { start: number; marker: string } | undefined;
  for (const line of text.matchAll(/^ {0,3}(`{3,}|~{3,})([^\n]*)/gmu)) {
    const marker = line[1]!;
    if (!open) {
      if (marker[0] === "`" && line[2]!.includes("`")) continue;
      open = { start: line.index, marker };
    } else if (marker.startsWith(open.marker) && !line[2]!.trim()) {
      yield { start: open.start, end: line.index + line[0].length };
      open = undefined;
    }
  }
  if (open) yield { start: open.start, end: text.length };
}

function insideFence(text: string, offset: number) {
  for (const block of mariCodeFences(text)) {
    if (offset >= block.start && offset < block.end) return true;
  }
  return false;
}

// A marked title is recognizable even after a failed read. Unmarked text needs
// a match to an actual heading so we don't swallow a sentence after the path.
function onlyHeadings(text: string, page: readonly MariDocSource[]): boolean {
  let rest = text
    .trim()
    .toLowerCase()
    .replace(/^(?:[.,:·→–—-]\s*)?(?:(?:under|sections?|headings?)\b:?\s*)?/u, "")
    .replace(/^\((.+)\)\.?$/u, "$1");
  if (!rest) return true;
  // A heading can itself contain commas or "and".
  const titles = page
    .flatMap(({ heading }) => (heading ? [heading.toLowerCase()] : []))
    .sort((a, b) => b.length - a.length);
  while (rest) {
    const title = markedTitle.exec(rest)?.[0] ?? titles.find((name) => rest.startsWith(name));
    if (!title) return false;
    rest = rest.slice(title.length).trimStart();
    if (!rest || rest === ".") return true;
    const separator = /^(?:[,;]\s*(?:and\s+)?|and\s+|&\s+)/u.exec(rest);
    if (!separator) return false;
    rest = rest.slice(separator[0].length);
  }
  return false;
}

/** Strip a final attribution, never a path in ordinary prose, a quote or code. */
export function withoutRepeatedMariSources(body: string, entries: readonly MariDocSource[]): string {
  const tail = body.slice(-4096);
  let end = body.length;
  for (const label of [...tail.matchAll(repeatedLabel)].reverse()) {
    const start = body.length - tail.length + label.index;
    if (insideFence(body, start)) break;
    if (label[1] && /^(?: {0,3}>| {4}|\t)/u.test(body.slice(body.lastIndexOf("\n", start) + 1, start))) break;
    const citation = body.slice(start + label[0].length, end).trimEnd();
    if (!onlyCitations(citation, entries, Boolean(label[1]))) break;
    end = start + (label[1]?.length ?? 0);
  }
  return end === body.length ? body : body.slice(0, end).trimEnd() || body;
}

function onlyCitations(citation: string, entries: readonly MariDocSource[], inline: boolean) {
  for (const part of citation.split(/(?:[;,]\s*(?:and\s+)?|(?<=\s)and\s+|\r?\n(?:[-*•][ \t]+)?)(?=`?docs\/)/iu)) {
    const match = /^`?(docs\/[\w./-]+\.md)`?(?=$|[\s.,:·→–—-])/u.exec(part);
    if (!match || !mariDocSource(match[1]!)) return false;
    const page = entries.filter((entry) => "docs/" + entry.path === match[1]);
    if (inline && entries.length && !page.length) return false;
    if (!onlyHeadings(part.slice(match[0].length), page)) return false;
  }
  return true;
}

// Normalize only the wrapper of a labeled citation. A quoted passage that happens
// to mention a path is still part of the answer.
function citationText(block: string) {
  const lines = block.split("\n");
  const plain = lines.every((line) => /^>\s?/u.test(line))
    ? lines.map((line) => line.replace(/^>\s?/u, "")).join("\n")
    : block;
  return plain.replace(/^([*_])(sources?\s*:[^\n]+)\1$/iu, "$2");
}

// Older citations put the path first. Read the heading separately so a long run
// of spaces never has to be divided between a separator and a title.
function pathFirstSource(line: string): MariDocSource | null {
  const path = /^`?(docs\/[\w./-]+\.md)`?/iu.exec(line);
  if (!path) return null;
  const suffix = line.slice(path[0].length);
  if (!suffix || suffix === ".") return mariDocSource(path[1]!);
  const parenthesized = /^\s+\(([^()\n;]+)\)\.?$/u.exec(suffix);
  if (parenthesized) return mariDocSource(path[1]!, parenthesized[1]);

  const rest = suffix.trimStart();
  if (!/^[—–→·:,-]/u.test(rest)) return null;
  const heading = rest.slice(1).trimStart();
  if (!heading || (rest.startsWith(",") && !/^["“]/u.test(heading))) return null;
  const title = heading.length > 1 && heading.endsWith(".") ? heading.slice(0, -1) : heading;
  // Don't treat an additional non-document reference or an aside as part of a heading.
  if (
    title.includes(";") ||
    /^["“].*["”].+/u.test(title) ||
    (/[.!?]\s+\S/u.test(title) && markedTitle.exec(title)?.[0] !== title)
  )
    return null;
  return mariDocSource(path[1]!, title);
}

type GuideRead = Pick<MariWorkspaceToolTrace, "name" | "status" | "output">;

export function mariReadSource(tool: GuideRead): MariDocSource | null {
  if (tool.name !== "docs_read" || tool.status !== "done") return null;
  const match = /^Source: (docs\/[^\r\n]+)\r?\nHeading: ([^\r\n]+)/u.exec(tool.output ?? "");
  return match ? mariDocSource(match[1]!, match[2]) : null;
}

/** A footer can link only to sections returned by successful reads in this run. */
export function verifiedMariDocSources(content: string, tools: readonly GuideRead[]): MariDocSources | null {
  const sources = mariDocSources(content);
  if (!sources) return null;
  const reads = tools.map(mariReadSource);
  return sources.entries.every(({ path, heading }) =>
    reads.some((read) => read?.path === path && (!heading || heading === read.heading)),
  )
    ? sources
    : null;
}

/** Only lift an entire trailing citation block. A path in prose, code or mixed evidence stays literal. */
export function mariDocSources(content: string): MariDocSources | null {
  const end = content.trimEnd();
  if (!end.slice(-4096).includes("docs/")) return null;
  const tail = end.slice(-4096);
  const lines = tail.split("\n");
  let start = lines.length - 1;
  while (start > 0 && !sourceLabel.test(citationText(lines[start]!.trim())) && lines[start - 1]!.trim()) start--;
  if (start === 0 && end.length > tail.length) return null;
  const footerLines = lines.slice(start);
  if (footerLines.some((line) => /^(?: {4}|\t)/u.test(line))) return null;
  const footer = footerLines.join("\n").trim();
  const body = end.slice(0, -footer.length);
  if (!body.trim() || insideFence(end, body.length)) return null;
  const citation = citationText(footer);
  const labeled = sourceLabel.test(citation);
  if (footer.startsWith(">") && !labeled) return null;
  const entries: MariDocSource[] = [];
  for (const part of citation.replace(sourceLabel, "").split(/\r?\n|(?:[;,]\s*|(?<=\s)and\s+)(?=`?docs\/)/u)) {
    const line = part.trim().replace(/^(?:[-*•]|\d+\.)\s+/u, "");
    const guide = guideLine.exec(line);
    const entry = guide ? mariDocSource(guide[2]!, guide[1]) : labeled ? pathFirstSource(line) : null;
    if (!entry) return null;
    entries.push(entry);
  }
  return { footer, entries: uniqueMariDocSources(entries) };
}
