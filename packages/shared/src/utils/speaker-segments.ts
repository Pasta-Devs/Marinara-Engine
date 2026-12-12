// ──────────────────────────────────────────────
// Speaker-segment parsing for merged multi-character conversation replies.
// A merged reply carries several characters' turns in one message, either as
// <speaker="Name">...</speaker> tags or as `Name: text` / `Name:\ntext` prefixes. The client
// splits on these for the grouped display; the server splits on them to attribute
// reactions to the exact part they were aimed at. Shared so the two sides can
// never drift: a segment index stored by one is resolvable by the other.
// ──────────────────────────────────────────────
import { normalizeTextForMatch } from "./text-matching.js";

export const CLOCK_TOKEN_SOURCE = String.raw`\d{1,2}[:.]\d{2}(?:\s*(?:am|pm))?`;
export const FULL_DATE_TOKEN_SOURCE = String.raw`\d{1,2}\.\d{1,2}\.\d{2,4}`;
export const DATE_TIME_TOKEN_SOURCE = String.raw`\d{1,2}\.\d{1,2}(?:\.\d{2,4})?\s+${CLOCK_TOKEN_SOURCE}`;
const CONVERSATION_TIMESTAMP_TOKEN_SOURCE = String.raw`\[(?:${DATE_TIME_TOKEN_SOURCE}|${CLOCK_TOKEN_SOURCE}|${FULL_DATE_TOKEN_SOURCE})\]`;
const LEADING_CONVERSATION_TIMESTAMPS_RE = new RegExp(
  String.raw`^([^\S\n]*(?:${CONVERSATION_TIMESTAMP_TOKEN_SOURCE})\s*)+`,
  "gm",
);

function decodeSpeakerTagAttributeEntities(value: string): string {
  return value.replace(/&quot;|&#0*34;|&#x0*22;/gi, '"').replace(/&apos;|&#0*39;|&#x0*27;/gi, "'");
}

function encodedAngleEntityEnd(value: string, index: number, angle: "less" | "greater"): number {
  const named = angle === "less" ? "&lt;" : "&gt;";
  if (value.slice(index, index + named.length).toLowerCase() === named) return index + named.length;
  if (!value.startsWith("&#", index)) return -1;

  let cursor = index + 2;
  const isHex = value[cursor]?.toLowerCase() === "x";
  if (isHex) cursor++;
  while (value[cursor] === "0") cursor++;
  const suffix = isHex ? (angle === "less" ? "3c;" : "3e;") : angle === "less" ? "60;" : "62;";
  return value.slice(cursor, cursor + suffix.length).toLowerCase() === suffix ? cursor + suffix.length : -1;
}

export function decodeEncodedSpeakerTags(value: string): string {
  let result = "";
  let outputCursor = 0;
  let candidateStart = -1;
  let bodyStart = -1;

  for (let index = 0; index < value.length; index++) {
    if (candidateStart < 0) {
      const openEnd = encodedAngleEntityEnd(value, index, "less");
      if (openEnd < 0) continue;
      candidateStart = index;
      bodyStart = openEnd;
      index = openEnd - 1;
      continue;
    }

    if (value[index] === "<" || value[index] === ">") {
      candidateStart = -1;
      bodyStart = -1;
      continue;
    }
    const closeEnd = encodedAngleEntityEnd(value, index, "greater");
    if (closeEnd < 0) continue;

    const decoded = decodeSpeakerTagAttributeEntities(value.slice(bodyStart, index)).trim();
    let replacement: string | null = null;
    if (/^\/\s*speaker\s*$/i.test(decoded)) {
      replacement = "</speaker>";
    } else {
      const open = decoded.match(/^speaker\s*=\s*(["'])([^"']*)\1\s*$/i);
      if (open?.[2]) replacement = `<speaker="${open[2].trim()}">`;
    }
    if (replacement !== null) {
      result += value.slice(outputCursor, candidateStart) + replacement;
      outputCursor = closeEnd;
    }
    candidateStart = -1;
    bodyStart = -1;
    index = closeEnd - 1;
  }

  return result + value.slice(outputCursor);
}

/**
 * Close the `<speaker="Name">` tags a Roleplay reply left open, for display (#10593): an opener while another tag is
 * open closes that tag first, an opener left open at the end closes there, and a stray `</speaker>` with nothing open
 * is dropped. A tag written inside Markdown code (backticks or a fence) is text and is left alone. Well-formed text
 * comes back unchanged. Conversation segments keep parseSpeakerTags, whose offsets the server shares.
 */
export function balanceSpeakerTags(text: string): string {
  if (!text.includes("<speaker=") && !text.includes("</speaker>")) return text;
  let open = false;
  const balanced = text.replace(/```[\s\S]*?```|`[^`\n]*`|<speaker="[^"]*">|<\/speaker>/g, (tag) => {
    if (tag.startsWith("`")) return tag;
    if (tag === "</speaker>") {
      if (!open) return "";
      open = false;
      return tag;
    }
    const closePrevious = open ? "</speaker>" : "";
    open = true;
    return closePrevious + tag;
  });
  return open ? `${balanced}</speaker>` : balanced;
}

/** One part of a Roleplay reply as it is drawn: a speaker's tagged dialogue, or the narration around it (null). */
export interface RoleplaySpeakerPart {
  speaker: string | null;
  text: string;
}

/**
 * Split a Roleplay reply into its `<speaker="Name">` parts for display, after balanceSpeakerTags (#10593). A tag inside
 * Markdown code stays text in the narration around it, so it never pairs with a later tag's closer.
 */
export function splitRoleplaySpeakerParts(text: string): RoleplaySpeakerPart[] {
  const balanced = balanceSpeakerTags(text);
  const parts: RoleplaySpeakerPart[] = [];
  let last = 0;
  for (const match of balanced.matchAll(/```[\s\S]*?```|`[^`\n]*`|<speaker="([^"]*)">([\s\S]*?)<\/speaker>/g)) {
    if (match[0].startsWith("`")) continue;
    if (match.index > last) parts.push({ speaker: null, text: balanced.slice(last, match.index) });
    parts.push({ speaker: match[1]!, text: match[2]! });
    last = match.index + match[0].length;
  }
  if (last < balanced.length) parts.push({ speaker: null, text: balanced.slice(last) });
  return parts;
}

/**
 * Strip leaked line-leading `[HH:MM]`, `[DD.MM.YYYY]`, or combined
 * `[DD.MM HH:MM]` / `[DD.MM.YYYY HH:MM]` timestamp tokens — the
 * display shape the conversation client renders and segments. The server strips
 * the same way before resolving reaction segment indexes, so both sides parse
 * identical content. Only line-leading tokens go; interior text is untouched
 * and — unlike the prompt sanitizer — trailing whitespace is preserved, so an
 * empty `Name: ` part keeps parsing as a (filtered) speaker line on both sides.
 */
export function stripLeadingMessageTimestamps(text: string): string {
  // The leading whitespace class is deliberately same-line-only ([^\S\n], not
  // \s): with \s* every line start inside a long blank run re-scanned the rest
  // of the run before failing, going quadratic (~1s per call at 40KB of
  // newlines). Same-line whitespace fails in O(1) at non-timestamp lines.
  return text.replace(LEADING_CONVERSATION_TIMESTAMPS_RE, "").trim();
}

/** One parsed speaker turn: the speaker's name (null = narration) + its text. */
export interface SpeakerSegment {
  speaker: string | null;
  text: string;
  /** Character offset in the source content where this segment's raw span starts. */
  start: number;
  /**
   * Character offset just past this segment's content: the closing tag for a
   * tagged segment, the end of the last non-blank line for a name-prefixed one
   * (untagged narration chunks keep their raw span, trailing whitespace included).
   */
  end: number;
}

/** Consecutive same-speaker segments merged into one display group. */
export interface GroupedSegment {
  speaker: string | null;
  lines: string[];
  /** Raw source span the group covers: start of its first part... */
  start: number;
  /** ...to the end of its last part. Lets callers inject text directly under a group. */
  end: number;
}

/**
 * Parse `<speaker="Name">...</speaker>` tagged segments. Returns null when the
 * content contains no complete tag (callers then fall back to the `Name: `
 * line-prefix format). Unknown speaker names become narration (null speaker);
 * `knownNames` holds normalizeTextForMatch()-normalized character names.
 */
export function parseSpeakerTags(content: string, knownNames: Set<string>): SpeakerSegment[] | null {
  const decodedContent = decodeEncodedSpeakerTags(content);
  const openTag = '<speaker="';
  const closeTag = "</speaker>";
  const segments: SpeakerSegment[] = [];
  let lastIndex = 0;
  let searchIndex = 0;
  let foundTag = false;
  while (searchIndex < decodedContent.length) {
    const start = decodedContent.indexOf(openTag, searchIndex);
    if (start < 0) break;
    const nameStart = start + openTag.length;
    const nameEnd = decodedContent.indexOf('"', nameStart);
    if (nameEnd < 0 || decodedContent[nameEnd + 1] !== ">") {
      searchIndex = start + 1;
      continue;
    }
    const bodyStart = nameEnd + 2;
    const bodyEnd = decodedContent.indexOf(closeTag, bodyStart);
    // With no closer left, no later opener can form a complete tag either.
    if (bodyEnd < 0) break;
    const end = bodyEnd + closeTag.length;
    foundTag = true;
    const speakerName = decodedContent.slice(nameStart, nameEnd).trim();
    const knownSpeaker = knownNames.has(normalizeTextForMatch(speakerName));
    if (start > lastIndex) {
      const before = decodedContent.slice(lastIndex, start).trim();
      if (before) segments.push({ speaker: null, text: before, start: lastIndex, end: start });
    }
    segments.push({
      speaker: knownSpeaker ? speakerName : null,
      text: decodedContent.slice(bodyStart, bodyEnd).trim(),
      start,
      end,
    });
    lastIndex = end;
    searchIndex = end;
  }
  if (lastIndex < decodedContent.length) {
    const after = decodedContent.slice(lastIndex).trim();
    if (after) segments.push({ speaker: null, text: after, start: lastIndex, end: decodedContent.length });
  }
  return foundTag ? segments : null;
}

/**
 * Parse `Name: text` or `Name:\ntext` line-prefixed segments (the fallback format
 * when no speaker tags are present). Returns null when no known name prefixes any line.
 * `knownNames` holds normalizeTextForMatch()-normalized character names.
 */
export function parseNamePrefixFormat(
  content: string,
  knownNames: Set<string>,
  leadingSpeaker?: string | null,
): SpeakerSegment[] | null {
  if (!knownNames.size) return null;
  const lines = content.split("\n");
  // Start offset of each line in `content` (lines are separated by exactly "\n").
  const lineStarts: number[] = [];
  let offset = 0;
  for (const line of lines) {
    lineStarts.push(offset);
    offset += line.length + 1;
  }
  const segments: SpeakerSegment[] = [];
  let currentSpeaker: string | null = null;
  let currentLines: string[] = [];
  let currentStartLine = 0;
  // Last line of the current segment with visible text — the segment's `end`
  // stops there, so injections land under the text, not after trailing blanks.
  let currentLastContentLine = -1;
  const flush = () => {
    if (currentLines.length === 0) return;
    const endLine = currentLastContentLine >= 0 ? currentLastContentLine : currentStartLine + currentLines.length - 1;
    segments.push({
      speaker: currentSpeaker,
      text: currentLines.join("\n"),
      start: lineStarts[currentStartLine]!,
      end: lineStarts[endLine]! + lines[endLine]!.length,
    });
  };
  let found = false;
  for (let li = 0; li < lines.length; li++) {
    const line = lines[li]!;
    const colonIdx = line.indexOf(":");
    if (colonIdx > 0) {
      const potentialName = line.slice(0, colonIdx).trim();
      const rawText = line.slice(colonIdx + 1);
      const sameLineText = rawText.endsWith("\r") ? rawText.slice(0, -1) : rawText;
      if (
        (sameLineText.length === 0 || /^[\t ]/u.test(sameLineText)) &&
        knownNames.has(normalizeTextForMatch(potentialName))
      ) {
        flush();
        currentSpeaker = potentialName;
        currentLines = [sameLineText.replace(/^[\t ]+/u, "")];
        currentStartLine = li;
        currentLastContentLine = sameLineText.trim() ? li : -1;
        found = true;
        continue;
      }
    }
    if (currentLines.length === 0) currentStartLine = li;
    currentLines.push(line);
    if (line.trim()) currentLastContentLine = li;
  }
  flush();
  if (!found) return null;
  const visibleSegments = segments.filter((s) => s.text.trim());
  const normalizedLeadingSpeaker = leadingSpeaker ? normalizeTextForMatch(leadingSpeaker) : "";
  if (visibleSegments[0]?.speaker === null && normalizedLeadingSpeaker && knownNames.has(normalizedLeadingSpeaker)) {
    visibleSegments[0] = { ...visibleSegments[0], speaker: leadingSpeaker!.trim() };
  }
  return visibleSegments;
}

/** Merge consecutive segments by the same speaker into one grouped segment. */
export function groupConsecutiveSegments(segments: SpeakerSegment[]): GroupedSegment[] {
  const groups: GroupedSegment[] = [];
  for (const seg of segments) {
    const last = groups[groups.length - 1];
    let start = 0;
    let end = seg.text.length;
    while (seg.text[start] === "\n") start++;
    while (end > start && seg.text[end - 1] === "\n") end--;
    const trimmed = seg.text.slice(start, end);
    if (
      last &&
      last.speaker &&
      seg.speaker &&
      normalizeTextForMatch(last.speaker) === normalizeTextForMatch(seg.speaker)
    ) {
      last.lines.push(trimmed);
      last.end = seg.end;
    } else {
      groups.push({ speaker: seg.speaker, lines: [trimmed], start: seg.start, end: seg.end });
    }
  }
  return groups;
}

/**
 * Expand the source lines inside one canonical speaker group for Bubble display.
 * Reaction indexes stay attached to the stable group while inherited `Name:`
 * lines can still render as individual message bubbles.
 */
export function splitGroupedSegmentDisplayLines(segment: GroupedSegment): string[] {
  return segment.lines.flatMap((chunk) => chunk.split(/\r?\n/)).filter((line) => line.trim().length > 0);
}

/**
 * How many different speakers a grouped reply gives a reaction target: segments
 * with a speaker and some text, counted by name. With one, a per-speaker picker
 * adds nothing over the whole-message one, so the client keeps React on the bar.
 */
export function countReactableSpeakers(segments: readonly GroupedSegment[] | null | undefined): number {
  const speakers = new Set<string>();
  for (const segment of segments ?? []) {
    if (segment.speaker && segment.lines.join("\n").trim()) speakers.add(normalizeTextForMatch(segment.speaker));
  }
  return speakers.size;
}

/**
 * The full grouped-segment derivation for a message's content: complete speaker
 * tags win; the `Name: ` prefix format is only consulted when no tag exists;
 * null when the content has no recognizable speaker structure. This is the
 * canonical definition of "segment index N" — both the client's grouped layout
 * and the server's reaction attribution must derive indexes through it.
 */
export function parseGroupedSpeakerSegments(
  content: string,
  knownNames: Set<string>,
  leadingSpeaker?: string | null,
): GroupedSegment[] | null {
  const speakerSegs = parseSpeakerTags(content, knownNames);
  if (speakerSegs) return groupConsecutiveSegments(speakerSegs);
  const nameSegs = parseNamePrefixFormat(content, knownNames, leadingSpeaker);
  if (nameSegs) return groupConsecutiveSegments(nameSegs);
  return null;
}
