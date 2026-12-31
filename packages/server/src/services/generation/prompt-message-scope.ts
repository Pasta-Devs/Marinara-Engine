import { nameToXmlTag, normalizeTextForMatch, type CharacterMacroProfile, escapeRegExp } from "@marinara-engine/shared";
import type { ChatMessage } from "../llm/base-provider.js";
import type { PromptCardTexts } from "../prompt/card-text.js";
import { pruneEmptyPromptWrappers } from "./runtime-agent-sections.js";

export type GenerationPromptMessage = {
  id?: string | null;
  role: "system" | "user" | "assistant";
  content: string;
  contextKind?: "prompt" | "history" | "injection";
  /** Which history marker sends this message when Recent History splits the history. */
  historyPart?: "past" | "recent";
  /** Another speaker's history reply sent with the user role; context fitting never takes it for the person's turn. */
  scopedToUserRole?: boolean;
  /** The end of the cacheable older history in a split history (see assembler.tagSectionsBetweenHistoryParts). */
  historyCacheBreakpoint?: boolean;
  /** Past Events starting its own system message, so a caching request keeps what comes before it cached. */
  summaryCacheSegment?: boolean;
  characterId?: string | null;
  /** The speaker's name when no character said it: the Narrator's replies. Never sent to the provider. */
  name?: string;
  /** Whom {{char}} means in such a reply. */
  macroCharacterId?: string | null;
  personaSnapshotName?: string | null;
  hiddenFromAICharacterIds?: string[];
  conversationStartForCharacterIds?: string[];
  /** Set on the whisper-only stand-in for a message hidden from the viewer (#7191). */
  whisperSourceId?: string;
  images?: string[];
  files?: Array<{ type: string; data: string; filename?: string }>;
  providerMetadata?: Record<string, unknown>;
};

/** The provider request's copy of prompt messages: role, content, and only the flags and attachments that are set. */
export function toProviderMessages(promptMessages: GenerationPromptMessage[]): ChatMessage[] {
  return promptMessages.map((message) => ({
    role: message.role,
    content: message.content,
    ...(message.contextKind ? { contextKind: message.contextKind } : {}),
    ...(message.scopedToUserRole ? { scopedToUserRole: true } : {}),
    ...(message.historyCacheBreakpoint ? { historyCacheBreakpoint: true } : {}),
    ...(message.summaryCacheSegment ? { summaryCacheSegment: true } : {}),
    ...(message.historyPart ? { historyPart: message.historyPart } : {}),
    ...(message.images?.length ? { images: message.images } : {}),
    ...(message.files?.length ? { files: message.files } : {}),
    ...(message.providerMetadata ? { providerMetadata: message.providerMetadata } : {}),
  }));
}

/** Puts the messages before the first user or assistant turn, or at the end when there is none. */
export function insertBeforeFirstTurn<T extends { role: string }>(messages: T[], ...inserted: T[]): void {
  const firstTurn = messages.findIndex((message) => message.role === "user" || message.role === "assistant");
  messages.splice(firstTurn >= 0 ? firstTurn : messages.length, 0, ...inserted);
}

type CharacterPromptScopeInfo = {
  id: string;
  name: string;
  description?: string;
  personality?: string;
  scenario?: string;
  systemPrompt?: string;
  backstory?: string;
  appearance?: string;
  mesExample?: string;
  postHistoryInstructions?: string;
};

const PROFILE_SNIPPET_MIN_LENGTH = 20;
/** Body of the stand-in left for a whisper's recipient when its message is hidden from them. */
export const WHISPER_ONLY_PLACEHOLDER = "[Private whisper]";
/**
 * Stands in, on lines of its own, for a text kept whole while removals run. A recorded text, such as the responder's
 * own card, ends with KEPT_TEXT_END; an empty element the preset wrote, such as `<reply>`, ends with \uE002.
 */
const PLACEHOLDER = /\uE000(\d+)[\uE001\uE002]/g;
const KEPT_TEXT_END = "\uE001";

function nameToMarkdownHeadingForMatch(name: string): string {
  return normalizeTextForMatch(name)
    .replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, "")
    .replace(/[\p{Variation_Selector}\u20E3]/gu, "")
    .replace(/\s+/gu, " ")
    .trim();
}

function removeXmlCharacterBlocks(content: string, characterName: string): string {
  const tagNames = new Set([nameToXmlTag(characterName)]);
  if (/^[A-Za-z][\w.-]*$/.test(characterName)) tagNames.add(characterName);

  let result = content;
  for (const tagName of tagNames) {
    if (!tagName) continue;
    const escapedTag = escapeRegExp(tagName);
    const blockPattern = new RegExp(
      `\\n?[ \\t]*<${escapedTag}(?:\\s[^>]*)?>[\\s\\S]*?<\\/${escapedTag}>[ \\t]*(?=\\n|$)`,
      "gi",
    );
    result = result.replace(blockPattern, "\n");
  }
  return result;
}

function removeMarkdownCharacterBlocks(content: string, characterNames: string[]): string {
  if (!characterNames.length) return content;
  const targetHeadings = new Set(
    characterNames
      .flatMap((name) => [normalizeTextForMatch(name), nameToMarkdownHeadingForMatch(name)])
      .filter(Boolean),
  );
  const lines = content.split(/\r?\n/);
  const kept: string[] = [];

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]!;
    const match = line.match(/^(#{1,6})\s+(.+?)\s*$/);
    const heading = normalizeTextForMatch(match?.[2]);
    if (!match || !heading || !targetHeadings.has(heading)) {
      kept.push(line);
      continue;
    }

    const level = match[1]!.length;
    index += 1;
    while (index < lines.length) {
      const nextLine = lines[index]!;
      const nextMatch = nextLine.match(/^(#{1,6})\s+/);
      // A recorded text kept whole, such as the responder's own card, starts a block of its own.
      if ((nextMatch && nextMatch[1]!.length <= level) || nextLine.includes(KEPT_TEXT_END)) {
        index -= 1;
        break;
      }
      index += 1;
    }
  }

  return kept.join("\n");
}

function removeOtherCharacterProfileBlocks(content: string, otherCharacterNames: string[]): string {
  if (!otherCharacterNames.length) return content;
  let result = content;
  for (const name of otherCharacterNames) {
    result = removeXmlCharacterBlocks(result, name);
  }
  result = removeMarkdownCharacterBlocks(result, otherCharacterNames);
  return result.replace(/\n{3,}/g, "\n\n").trim();
}

function removeExactPromptSnippet(content: string, snippet: string): string {
  const normalizedSnippet = snippet.replace(/\r\n?/g, "\n").trim();
  if (normalizedSnippet.length < PROFILE_SNIPPET_MIN_LENGTH) return content;

  const escapedLines = normalizedSnippet
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map(escapeRegExp);

  if (escapedLines.length === 0) return content;

  const snippetPattern = escapedLines.join("[ \\t]*\\r?\\n[ \\t]*");
  const pattern = new RegExp(`\\n?[ \\t]*${snippetPattern}[ \\t]*(?=\\r?\\n|$)`, "g");
  return content.replace(pattern, "\n");
}

/**
 * Matches a card text the prompt recorded, as whole lines that may be indented, re-wrapped with blank
 * lines, or merged into a longer message, the way prompt wrappers and role merging change it. Group 1 is
 * the line break before it.
 */
function recordedTextPattern(text: string): RegExp | null {
  const lines = text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map(escapeRegExp);
  if (lines.length === 0) return null;
  return new RegExp(`(^|\\n)[ \\t]*${lines.join("[ \\t]*(?:\\r?\\n[ \\t]*)+")}[ \\t]*(?=\\r?\\n|$)`, "g");
}

/** An XML element with nothing inside, such as an empty `<referenced_characters>`. Group 1 is the line break before it. */
const EMPTY_XML_WRAPPER = /(^|\n)[ \t]*<(\p{L}[\p{L}\p{M}\p{N}_.-]*)>\s*<\/\2>[ \t]*(?=\r?\n|$)/gu;

/** Drops the XML wrappers that removing a card left with nothing inside. */
function removeEmptyXmlWrappers(content: string): string {
  let previous: string;
  do {
    previous = content;
    content = content.replace(EMPTY_XML_WRAPPER, "");
  } while (content !== previous);
  return content;
}

function removeOtherCharacterProfileContent(content: string, otherCharacters: CharacterPromptScopeInfo[]): string {
  if (otherCharacters.length === 0) return content;

  const blockScoped = removeOtherCharacterProfileBlocks(
    content,
    otherCharacters.map((character) => character.name),
  );
  const blockScopedBaseline = content.replace(/\n{3,}/g, "\n\n").trim();

  // Wrapped character markers are the normal path. If they matched, avoid an
  // extra exact-text pass so shared scenario text on the target card survives.
  if (blockScoped !== blockScopedBaseline) return blockScoped;

  let result = content;
  for (const character of otherCharacters) {
    for (const value of [
      character.description,
      character.personality,
      character.scenario,
      character.systemPrompt,
      character.backstory,
      character.appearance,
      character.mesExample,
      character.postHistoryInstructions,
    ]) {
      if (value) result = removeExactPromptSnippet(result, value);
    }
  }

  return result.replace(/\n{3,}/g, "\n\n").trim();
}

function stripChatHistoryXmlWrappers(content: string): string {
  let stripped = content;
  for (const tagName of ["chat_history", "recent_history", "last_message"]) {
    const openingTag = `<${tagName}>`;
    const withoutLeadingWhitespace = stripped.trimStart();
    if (withoutLeadingWhitespace.slice(0, openingTag.length).toLowerCase() === openingTag) {
      stripped = withoutLeadingWhitespace.slice(openingTag.length).trimStart();
    }

    const closingTag = `</${tagName}>`;
    const withoutTrailingWhitespace = stripped.trimEnd();
    if (withoutTrailingWhitespace.slice(-closingTag.length).toLowerCase() === closingTag) {
      stripped = withoutTrailingWhitespace.slice(0, -closingTag.length).trimEnd();
    }
  }
  return stripped.trim();
}

function stripChatHistoryMarkdownWrappers(content: string): string {
  let stripped = content;
  for (const heading of ["chat history", "recent history", "last message"]) {
    const withoutLeadingWhitespace = stripped.trimStart();
    const lineEnd = withoutLeadingWhitespace.indexOf("\n");
    if (lineEnd < 0 || normalizeHistoryMarkdownHeading(withoutLeadingWhitespace.slice(0, lineEnd)) !== heading) {
      continue;
    }
    stripped = withoutLeadingWhitespace.slice(lineEnd + 1).trimStart();
  }
  return stripped.trim();
}

function normalizeHistoryMarkdownHeading(line: string): string | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith("##")) return null;
  const boundary = trimmed[2];
  if (!boundary || boundary.trim() !== "") return null;
  const heading = trimmed.slice(3).trim().toLowerCase();
  return heading === "chat history" || heading === "recent history" || heading === "last message" ? heading : null;
}

function hasChatHistoryMarkdownWrapper(content: string): boolean {
  let lineStart = 0;
  while (lineStart <= content.length) {
    const newlineIndex = content.indexOf("\n", lineStart);
    const lineEnd = newlineIndex < 0 ? content.length : newlineIndex;
    if (normalizeHistoryMarkdownHeading(content.slice(lineStart, lineEnd))) return true;
    if (newlineIndex < 0) return false;
    lineStart = newlineIndex + 1;
  }
  return false;
}

function reassignHistoryLastMessageWrapper(
  messages: GenerationPromptMessage[],
  wrapperReference: readonly GenerationPromptMessage[] = messages,
): void {
  const historyIndexes = messages
    .map((message, index) => (message.contextKind === "history" ? index : -1))
    .filter((index) => index >= 0);
  if (historyIndexes.length === 0) return;

  const referenceHistory = wrapperReference.filter((message) => message.contextKind === "history");
  const hasXmlWrappers = referenceHistory.some((message) =>
    /<\/?(?:chat_history|recent_history|last_message)>/i.test(message.content),
  );
  const hasMarkdownWrappers = referenceHistory.some((message) => hasChatHistoryMarkdownWrapper(message.content));
  if (!hasXmlWrappers && !hasMarkdownWrappers) return;

  for (const index of historyIndexes) {
    const stripped = hasXmlWrappers
      ? stripChatHistoryXmlWrappers(messages[index]!.content)
      : stripChatHistoryMarkdownWrappers(messages[index]!.content);
    messages[index] = { ...messages[index]!, content: stripped };
  }

  const lastHistoryIndex = historyIndexes[historyIndexes.length - 1]!;
  const historyBeforeLast = historyIndexes.filter((index) => index < lastHistoryIndex);
  // A history split by Recent History keeps a wrapper per part; an unsplit history is one Chat History part.
  const runs = [
    {
      indexes: historyBeforeLast.filter((index) => messages[index]!.historyPart !== "recent"),
      xml: "chat_history",
      markdown: "## Chat History",
    },
    {
      indexes: historyBeforeLast.filter((index) => messages[index]!.historyPart === "recent"),
      xml: "recent_history",
      markdown: "## Recent History",
    },
  ];
  for (const run of runs) {
    if (run.indexes.length === 0) continue;
    const first = run.indexes[0]!;
    if (hasXmlWrappers) {
      const last = run.indexes[run.indexes.length - 1]!;
      messages[first] = { ...messages[first]!, content: `<${run.xml}>\n${messages[first]!.content}` };
      messages[last] = { ...messages[last]!, content: `${messages[last]!.content}\n</${run.xml}>` };
    } else {
      messages[first] = { ...messages[first]!, content: `${run.markdown}\n${messages[first]!.content}` };
    }
  }
  messages[lastHistoryIndex] = {
    ...messages[lastHistoryIndex]!,
    content: hasXmlWrappers
      ? `<last_message>\n${messages[lastHistoryIndex]!.content}\n</last_message>`
      : `## Last Message\n${messages[lastHistoryIndex]!.content}`,
  };
}

/**
 * Where a kept history window starts. It also takes in the hidden messages right before its first kept
 * message, so a window that opens with a message hidden from the viewer keeps that message's whisper (#7191).
 * ponytail: the window cannot see the memory boundary itself, so a hidden message that ends the previous
 * scene, or comes just before a character's knowledge start, keeps its whisper too. Pass the boundary in
 * if that ever needs to be exact.
 */
export function keptWindowStart<T>(
  messages: readonly T[],
  isKept: (message: T) => boolean,
  isDropped: (message: T) => boolean,
): number {
  let start = messages.findIndex(isKept);
  while (start > 0 && !isDropped(messages[start - 1]!)) start--;
  return start;
}

/** Drop history messages from a prepared prompt in place, moving its chat history wrappers to what is left. */
export function dropPromptHistoryMessages(
  messages: GenerationPromptMessage[],
  drop: (message: GenerationPromptMessage) => boolean,
): void {
  const kept = messages.filter((message) => message.contextKind !== "history" || !drop(message));
  if (kept.length === messages.length) return;
  reassignHistoryLastMessageWrapper(kept, messages);
  // Only history entries can be left empty here; other messages, such as a reasoning-only prefill, stay.
  messages.splice(
    0,
    messages.length,
    ...kept.filter(
      (message) =>
        message.contextKind !== "history" || message.content.trim() || message.images?.length || message.files?.length,
    ),
  );
}

/** Select durable history without dropping synthetic current input or rerunning prompt assembly. */
export function filterPromptHistoryByMessageIds(
  messages: readonly GenerationPromptMessage[],
  allowedIds: ReadonlySet<string>,
  sourceIds: ReadonlySet<string>,
): GenerationPromptMessage[] {
  const isDropped = (message: GenerationPromptMessage) =>
    message.contextKind === "history" && !!message.id && sourceIds.has(message.id) && !allowedIds.has(message.id);
  // A whisper-only entry stays only inside the kept window.
  const windowStart = keptWindowStart(
    messages,
    (message) => message.contextKind === "history" && !!message.id && allowedIds.has(message.id),
    isDropped,
  );
  const filtered = messages.filter((message, index) =>
    message.whisperSourceId ? windowStart >= 0 && index >= windowStart : !isDropped(message),
  );
  if (filtered.length !== messages.length) {
    reassignHistoryLastMessageWrapper(filtered, messages);
    pruneEmptyPromptWrappers(filtered);
  }
  return filtered;
}

/**
 * Long-term memory recall must see conversation history only. Prompt text and
 * agent/lorebook injections keep their own `contextKind`, so filtering by origin
 * keeps narrator/system history while tail injections cannot displace it.
 */
export function selectHistoryMessagesForRecall(
  messages: readonly GenerationPromptMessage[],
): Array<{ role: "system" | "user" | "assistant"; content: string }> {
  return messages
    .filter((message) => message.contextKind === "history")
    .map(({ role, content }) => ({ role, content }));
}

export function filterPromptMessagesForCharacterAudience(
  messages: GenerationPromptMessage[],
  audienceCharacterIds: string[],
  /** Hidden messages that carry a whisper to the viewer (see roleplayHiddenWhisperMessageIds). */
  whisperMessageIds: ReadonlySet<string> = new Set(),
): GenerationPromptMessage[] {
  if (audienceCharacterIds.length === 0) return messages;
  const audience = new Set(audienceCharacterIds);
  let characterStartIndex = -1;
  if (audienceCharacterIds.length === 1) {
    for (let index = messages.length - 1; index >= 0; index -= 1) {
      const message = messages[index]!;
      if (
        message.contextKind === "history" &&
        message.conversationStartForCharacterIds?.includes(audienceCharacterIds[0]!)
      ) {
        characterStartIndex = index;
        break;
      }
    }
  }
  const filtered = messages.flatMap((message, index): GenerationPromptMessage[] => {
    if (characterStartIndex > 0 && index < characterStartIndex && message.contextKind === "history") return [];
    if (!message.hiddenFromAICharacterIds?.some((characterId) => audience.has(characterId))) return [message];
    // Hiding a message from its whisper's recipient hides the narration, not the whisper (#7191).
    // The stand-in has no id, so only appendRoleplayWhispers can attach anything to it.
    if (message.contextKind !== "history" || !message.id || !whisperMessageIds.has(message.id)) return [];
    return [
      {
        role: message.role,
        content: WHISPER_ONLY_PLACEHOLDER,
        contextKind: "history",
        characterId: message.characterId ?? null,
        ...(message.name ? { name: message.name } : {}),
        ...(message.personaSnapshotName ? { personaSnapshotName: message.personaSnapshotName } : {}),
        whisperSourceId: message.id,
      },
    ];
  });
  if (filtered.length === messages.length && filtered.every((message, index) => message === messages[index]))
    return messages;
  reassignHistoryLastMessageWrapper(filtered);
  pruneEmptyPromptWrappers(filtered);
  return filtered;
}

function isScopedHistoryMessage(message: GenerationPromptMessage): boolean {
  return (
    message.contextKind === "history" ||
    (message.contextKind === undefined && message.role !== "system" && message.characterId != null)
  );
}

type RecordedText = {
  pattern: RegExp;
  /** Removed from this turn, or kept whole and shielded from every other removal. */
  remove: boolean;
  /** Another character whose card this is, so a text the prompt no longer holds sends it to the fallback. */
  checkedOwner: string | null;
};

type RecordedSpan = { start: number; end: number; text: RecordedText | null };

const normalizeRecordedText = (text: string) => text.replace(/\s+/g, " ").trim();

/** Each place `pattern` matches in `content`, as the start and end of its lines. */
function recordedSpans(content: string, pattern: RegExp, text: RecordedText | null): RecordedSpan[] {
  return [...content.matchAll(pattern)].map((match) => {
    const start = match.index + match[1]!.length;
    return { start, end: match.index + match[0].length, text };
  });
}

function recordedText(text: string, remove: boolean, checkedOwner: string | null): RecordedText[] {
  const pattern = recordedTextPattern(text);
  return pattern ? [{ pattern, remove, checkedOwner }] : [];
}

/**
 * Where the recorded texts are in `content`, the longest first, so a short text inside a longer one never splits
 * it. A kept text, or an empty element the preset wrote such as `<reply>`, shields what it holds; overlapping
 * removals join into one. Adds each text found as itself to `found`.
 */
function planRecordedSpans(content: string, texts: readonly RecordedText[], found: Set<RecordedText>): RecordedSpan[] {
  const spans = [
    ...texts.flatMap((text) => recordedSpans(content, text.pattern, text)),
    ...recordedSpans(content, EMPTY_XML_WRAPPER, null),
  ].sort(
    (a, b) => b.end - b.start - (a.end - a.start) || Number(a.text?.remove ?? false) - Number(b.text?.remove ?? false),
  );
  const accepted: RecordedSpan[] = [];
  for (const span of spans) {
    const overlapping = accepted.filter((other) => other.start < span.end && span.start < other.end);
    const remove = span.text?.remove === true;
    if (overlapping.some((other) => !remove || other.text?.remove !== true)) continue;
    accepted.push(span);
    // A text only inside another character's longer card was not found as itself.
    const inside = overlapping.some(
      (other) =>
        other.start <= span.start &&
        span.end <= other.end &&
        other.end - other.start > span.end - span.start &&
        other.text?.checkedOwner !== span.text?.checkedOwner,
    );
    if (span.text && !inside) found.add(span.text);
  }
  return accepted;
}

/**
 * `content` without the removals in `plan` and the XML wrappers they left empty. Each removal goes with the
 * line break before it. `between` sees the result while the kept texts are still placeholders.
 */
function applyRecordedSpans(content: string, plan: readonly RecordedSpan[], between?: (text: string) => string) {
  const removes = plan.some((span) => span.text?.remove === true);
  if (!removes && !between) return content;
  const kept: string[] = [];
  let result = "";
  let cursor = 0;
  for (const span of [...plan].sort((a, b) => a.start - b.start)) {
    const remove = span.text?.remove === true;
    const start = remove && span.start > 0 && content[span.start - 1] === "\n" ? span.start - 1 : span.start;
    if (start < cursor) {
      cursor = Math.max(cursor, span.end);
      continue;
    }
    result += content.slice(cursor, start);
    if (!remove) {
      const index = kept.push(content.slice(span.start, span.end)) - 1;
      result += `\uE000${index}${span.text ? KEPT_TEXT_END : "\uE002"}`;
    }
    cursor = span.end;
  }
  result += content.slice(cursor);
  if (removes)
    result = removeEmptyXmlWrappers(result)
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  if (between) result = between(result);
  return result.replace(PLACEHOLDER, (_, index: string) => kept[Number(index)] ?? "");
}

/**
 * Leaves out of one Individual turn the lorebook entries the shared prompt holds but its responder's own scan
 * does not, such as an entry limited to another character. Each entry is matched as whole lines, so it goes in
 * every wrap format however many entries share its block, from the lore markers and from its depth message
 * alike; an entry the responder keeps with the same text stays. The recorded cards stay whole, so a card line
 * that repeats a dropped entry stays and the card scoping that follows still finds each card as it was built.
 * ponytail: an entry a later step rewrote, such as a prompt regex, stays, and so does one an Outlet placed in the
 * middle of a line; a line-for-line copy of a dropped entry elsewhere in the prompt goes too. Scan each
 * responder's lorebooks before assembly if any of these matters.
 */
export function scopeLorebookPromptMessagesForCharacter(
  messages: readonly GenerationPromptMessage[],
  source: { activatedEntries: ReadonlyArray<{ id: string; content: string }> },
  scoped: { activatedEntries: ReadonlyArray<{ id: string; content: string }> },
  cardTexts?: PromptCardTexts,
): GenerationPromptMessage[] {
  const scopedIds = new Set(scoped.activatedEntries.map((entry) => entry.id));
  // A depth prompt or post-history instruction is matched as the whole message it was injected as, as card scoping does.
  const injections = new Set([...(cardTexts?.injections.values() ?? [])].flat().map(normalizeRecordedText));
  const texts = [
    ...[
      ...[...(cardTexts?.cards.values() ?? [])].flat(),
      ...[...(cardTexts?.references.values() ?? [])].flat().map((reference) => reference.text),
    ].flatMap((text) => recordedText(text, false, null)),
    ...scoped.activatedEntries.flatMap((entry) => recordedText(entry.content, false, null)),
    ...source.activatedEntries
      .filter((entry) => !scopedIds.has(entry.id))
      .flatMap((entry) => recordedText(entry.content, true, null)),
  ];
  if (!texts.some((text) => text.remove)) return [...messages];
  const found = new Set<RecordedText>();
  return messages
    .map((message) => {
      if (isScopedHistoryMessage(message) || injections.has(normalizeRecordedText(message.content))) return message;
      const content = applyRecordedSpans(message.content, planRecordedSpans(message.content, texts, found));
      return content === message.content ? message : { ...message, content };
    })
    .filter((message) => message.content.trim() || message.images?.length || message.files?.length);
}

/** A referenced card's name and fields, for the checks a turn falls back to when the card is no longer whole. */
function profileScopeInfo(id: string, profile: CharacterMacroProfile): CharacterPromptScopeInfo {
  const { name, description, personality, scenario, systemPrompt, backstory, appearance } = profile;
  return {
    id,
    name,
    description,
    personality,
    scenario,
    systemPrompt,
    backstory,
    appearance,
    mesExample: profile.example,
    postHistoryInstructions: profile.postHistoryInstructions,
  };
}

/**
 * Removes, from one Individual turn, exactly the card text the prompt recorded for the other characters, the
 * responder's own `{{<ID>}}` card, which repeats the card it already has, and the `{{<ID>}}` cards only other
 * turns' text references (#9904, #9905). Lorebook entries, Author's Notes and preset blocks that mention another
 * character stay, and so does every text this turn keeps whole: the responder's own card and injections, the
 * referenced cards it reads and empty template elements such as `<reply>`.
 * Every match is found in the message as it was, the longest first, so a short text inside a longer one never
 * splits it. A depth prompt or post-history instruction goes only as the whole message it was injected as, one
 * message for each time it was injected.
 * A recorded card that no message holds any more was changed after it was built, so its character, member or
 * referenced, falls back to the name and field checks, which never let a card through but never touch the
 * texts kept whole.
 * ponytail: a card block that a lorebook entry copies line for line goes from the entry too, and a fallback also
 * takes another block named for that character, such as an entry in `<Bob>` tags. Tag each emission if either
 * ever matters.
 */
function scopeRecordedCardContents(
  messages: readonly GenerationPromptMessage[],
  targetCharacterId: string,
  characters: CharacterPromptScopeInfo[],
  cardTexts: PromptCardTexts,
): Array<string | null> {
  const ownTexts = new Set(
    [...(cardTexts.cards.get(targetCharacterId) ?? []), ...(cardTexts.injections.get(targetCharacterId) ?? [])].map(
      normalizeRecordedText,
    ),
  );
  const texts: RecordedText[] = [];
  const addText = (text: string, remove: boolean, checkedOwner: string | null) =>
    texts.push(...recordedText(text, remove, checkedOwner));
  // The responder's own card and injections stay whole, so a fallback never cuts them.
  for (const text of [
    ...(cardTexts.cards.get(targetCharacterId) ?? []),
    ...(cardTexts.injections.get(targetCharacterId) ?? []),
  ]) {
    addText(text, false, null);
  }
  const others = characters.filter((character) => character.id !== targetCharacterId);
  const checked = new Map(others.map((character) => [character.id, character]));
  for (const [id, references] of cardTexts.references) {
    for (const { text, readers, profile } of references) {
      // A card only other turns' text references is theirs, and falls back like another member's card.
      const elsewhere = id !== targetCharacterId && readers !== null && !readers.includes(targetCharacterId);
      addText(text, elsewhere || id === targetCharacterId, elsewhere ? id : null);
      if (elsewhere && profile && !checked.has(id)) checked.set(id, profileScopeInfo(id, profile));
    }
  }
  const injectionOwners = new Map<string, string[]>();
  for (const { id } of others) {
    // The same text on the responder's own card is the responder's too.
    for (const text of cardTexts.cards.get(id) ?? []) {
      if (!ownTexts.has(normalizeRecordedText(text))) addText(text, true, id);
    }
    for (const text of cardTexts.injections.get(id) ?? []) {
      const normalized = normalizeRecordedText(text);
      if (normalized && !ownTexts.has(normalized)) {
        injectionOwners.set(normalized, [...(injectionOwners.get(normalized) ?? []), id]);
      }
    }
  }

  const found = new Set<RecordedText>();
  const foundInjections = new Set<string>();
  // Each recorded injection drops one message, so another with the same text, such as an Author's Note that
  // repeats a depth prompt, stays.
  const injectionsLeft = new Map([...injectionOwners].map(([text, owners]) => [text, owners.length]));
  const plans = messages.map((message) => {
    if (isScopedHistoryMessage(message)) return null;
    const normalized = normalizeRecordedText(message.content);
    const left = injectionsLeft.get(normalized) ?? 0;
    if (left > 0) {
      injectionsLeft.set(normalized, left - 1);
      foundInjections.add(normalized);
      return "drop" as const;
    }
    return planRecordedSpans(message.content, texts, found);
  });

  const unmatched = [...checked.values()].filter(
    ({ id }) =>
      texts.some((text) => text.checkedOwner === id && !found.has(text)) ||
      [...injectionOwners].some(([text, owners]) => owners.includes(id) && !foundInjections.has(text)),
  );
  // The fallback never touches the texts kept whole, which are still placeholders when it runs. Each character
  // gets its own checks, so a named block found for one never skips another's field checks.
  const fallback =
    unmatched.length > 0
      ? (content: string) =>
          unmatched.reduce((text, character) => removeOtherCharacterProfileContent(text, [character]), content)
      : undefined;
  return plans.map((plan, index) => {
    if (plan === null) return null;
    if (plan === "drop") return "";
    return applyRecordedSpans(messages[index]!.content, plan, fallback);
  });
}

export function scopeIndividualGroupMessagesForTarget(
  messages: GenerationPromptMessage[],
  targetCharacterId: string | null,
  characters: CharacterPromptScopeInfo[],
  transformHistory?: (messages: GenerationPromptMessage[]) => void,
  /**
   * What the prompt holds from each card. With it, only those texts are removed, and a character whose
   * card the prompt never held is not scoped away at all. Without it, every other character's named
   * blocks and card fields are removed wherever they appear.
   */
  cardTexts?: PromptCardTexts,
): GenerationPromptMessage[] {
  const targetCharacter = characters.find((character) => character.id === targetCharacterId);
  if (!targetCharacter && !transformHistory) return messages;
  const otherCharacters = targetCharacter ? characters.filter((character) => character.id !== targetCharacterId) : [];
  const recordedContents =
    targetCharacter && cardTexts
      ? scopeRecordedCardContents(messages, targetCharacter.id, characters, cardTexts)
      : null;

  const scoped = messages
    .map((message, index) => {
      let next: GenerationPromptMessage = { ...message };
      const isHistoryMessage = isScopedHistoryMessage(next);

      if (!isHistoryMessage) {
        const content = recordedContents
          ? recordedContents[index]!
          : removeOtherCharacterProfileContent(next.content, otherCharacters);
        next = { ...next, content };
      }

      if (isHistoryMessage && targetCharacterId) {
        if (next.characterId) {
          const role = next.characterId === targetCharacterId ? "assistant" : "user";
          next = { ...next, role, ...(role === "user" && message.role !== "user" ? { scopedToUserRole: true } : {}) };
        } else if (next.role === "assistant") {
          next = { ...next, role: "user", scopedToUserRole: true };
        }

        if (next.role !== "assistant" && next.providerMetadata) {
          const withoutAssistantMetadata = { ...next };
          delete withoutAssistantMetadata.providerMetadata;
          next = withoutAssistantMetadata;
        }
      }

      return next;
    })
    .filter((message) => message.content.trim() || message.images?.length || message.files?.length);

  if (transformHistory) {
    const history = scoped.filter((message) => message.contextKind === "history");
    // Regex anchors address the message body, not the assembler's history wrappers.
    for (const message of history) {
      message.content = stripChatHistoryMarkdownWrappers(stripChatHistoryXmlWrappers(message.content));
    }
    transformHistory(history);
  }
  const nonEmpty = scoped.filter(
    (message) => message.content.trim() || message.images?.length || message.files?.length,
  );
  reassignHistoryLastMessageWrapper(nonEmpty, messages);
  pruneEmptyPromptWrappers(nonEmpty);
  return nonEmpty;
}
