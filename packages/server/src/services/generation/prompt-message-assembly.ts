/**
 * The prompt messages a generation sends: wrap formats, the Last Message and history wrappers, strict role formatting,
 * the Assistant Prefill turn, and the blocks injected into a finished prompt.
 */
import {
  escapeRegExp,
  resolveMacros,
  unwrapConversationInstructions,
  wrapConversationInstructions,
  type MacroContext,
  type WrapFormat,
} from "@marinara-engine/shared";
import type { ChatMessage } from "../llm/base-provider.js";
import type { StoredGenerationParameters } from "./generation-parameters.js";
import { endBeforeSummaryCacheSegment, startsSummaryCacheSegment } from "../prompt/merger.js";

export type SimpleMessage = {
  role: "system" | "user" | "assistant";
  content: string;
  images?: string[];
  files?: Array<{ type: string; data: string; filename?: string }>;
  contextKind?: "prompt" | "history" | "injection";
  providerMetadata?: Record<string, unknown>;
};

export function hasProviderMessagePayload(message: {
  content: string;
  images?: unknown[];
  files?: unknown[];
  providerMetadata?: Record<string, unknown>;
  tool_calls?: unknown[];
  tool_call_id?: string;
}): boolean {
  return (
    !!message.content.trim() ||
    !!message.images?.length ||
    !!message.files?.length ||
    Object.keys(message.providerMetadata ?? {}).length > 0 ||
    !!message.tool_calls?.length ||
    !!message.tool_call_id
  );
}

const PROMPT_WRAP_FORMATS = new Set<WrapFormat>(["xml", "markdown", "none"]);

export function normalizePromptWrapFormat(value: unknown): WrapFormat {
  return typeof value === "string" && PROMPT_WRAP_FORMATS.has(value as WrapFormat) ? (value as WrapFormat) : "xml";
}

export function formatConversationInstructionsForWrap(prompt: string, wrapFormat: WrapFormat): string {
  const body = unwrapConversationInstructions(prompt);
  if (wrapFormat === "xml") return wrapConversationInstructions(body);
  if (!body.trim()) return "";
  if (wrapFormat === "markdown") return `## Instructions\n${body}`;
  return body;
}

export function buildGenerationGuideInstruction(
  generationGuide: unknown,
  promptMacroContext: MacroContext,
): string | null {
  const rawGenerationGuide = typeof generationGuide === "string" ? generationGuide.trim() : "";
  if (!rawGenerationGuide) return null;

  const normalizedGenerationGuide = resolveMacros(
    rawGenerationGuide,
    {
      ...promptMacroContext,
      variables: { ...promptMacroContext.variables },
      localVariables: { ...promptMacroContext.localVariables },
    },
    { trimResult: false },
  ).trim();

  return normalizedGenerationGuide
    ? `Take the following into special consideration for your next message: ${normalizedGenerationGuide}`
    : null;
}

/** Find last message index matching a role (or predicate). Returns -1 if not found. */
export function findLastIndex(messages: SimpleMessage[], role: string): number {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i]!.role === role) return i;
  }
  return -1;
}

function isLastMessagePromptBlock(content: unknown): boolean {
  if (typeof content !== "string") return false;
  const trimmed = content.trim();
  const lowerContent = trimmed.toLowerCase();
  if (lowerContent.startsWith("<last_message>") || lowerContent.endsWith("</last_message>")) return true;
  const firstNewline = trimmed.indexOf("\n");
  return isLastMessageHeadingLine(firstNewline >= 0 ? trimmed.slice(0, firstNewline) : trimmed);
}

function isLastMessageHeadingLine(line: string): boolean {
  const heading = line.trim();
  if (!heading.startsWith("##") || !/\s/u.test(heading[2] ?? "")) return false;
  return heading.slice(2).trim().toLowerCase() === "last message";
}

function stripBoundaryLastMessageWrapper(content: string): string {
  let stripped = content.trim();
  if (stripped.toLowerCase().startsWith("<last_message>")) {
    stripped = stripped.slice("<last_message>".length).trimStart();
  }
  if (stripped.toLowerCase().endsWith("</last_message>")) {
    stripped = stripped.slice(0, -"</last_message>".length).trimEnd();
  }
  const firstNewline = stripped.indexOf("\n");
  const firstLine = firstNewline >= 0 ? stripped.slice(0, firstNewline) : stripped;
  if (isLastMessageHeadingLine(firstLine)) {
    stripped = firstNewline >= 0 ? stripped.slice(firstNewline + 1) : "";
  }
  return stripped.trim();
}

/** The history wrapper (Chat History, or Recent History in a split history) whose closing tag ends `content`. */
function boundaryHistoryCloseTag(content: string): string | null {
  const trimmed = content.trimEnd().toLowerCase();
  return ["</chat_history>", "</recent_history>"].find((closingTag) => trimmed.endsWith(closingTag)) ?? null;
}

function stripBoundaryHistoryClose(content: string, closingTag: string): string {
  return content.trimEnd().slice(0, -closingTag.length).trimEnd();
}

function appendBoundaryHistoryClose(content: string, closingTag: string): string {
  return `${content.trimEnd()}\n${closingTag}`;
}

export function dedupeLastMessageWrappers<T extends { content: string }>(messages: T[]): void {
  const lastMessageIndexes: number[] = [];
  for (let i = 0; i < messages.length; i++) {
    if (isLastMessagePromptBlock(messages[i]!.content)) {
      lastMessageIndexes.push(i);
    }
  }
  if (lastMessageIndexes.length <= 1) return;

  const keepIndex = lastMessageIndexes[lastMessageIndexes.length - 1]!;
  for (const index of lastMessageIndexes) {
    if (index === keepIndex) continue;
    let content = stripBoundaryLastMessageWrapper(messages[index]!.content);
    const previousMessage = messages[index - 1];
    const closingTag = previousMessage ? boundaryHistoryCloseTag(previousMessage.content) : null;
    if (previousMessage && closingTag) {
      messages[index - 1] = {
        ...previousMessage,
        content: stripBoundaryHistoryClose(previousMessage.content, closingTag),
      };
      content = appendBoundaryHistoryClose(content, closingTag);
    }
    messages[index] = {
      ...messages[index]!,
      content,
    };
  }
}

/** Tracker context is injected outside chat history, directly before the latest history/last-message block. */
export function findTrackerContextInsertIndex(
  messages: Array<{ role: "system" | "user" | "assistant"; content?: string; contextKind?: string }>,
): number {
  let latestHistoryIndex = -1;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i]!.contextKind === "history") {
      latestHistoryIndex = i;
      break;
    }
  }

  let latestLastMessageBlockIndex = -1;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (isLastMessagePromptBlock(messages[i]!.content)) {
      latestLastMessageBlockIndex = i;
      break;
    }
  }

  if (latestLastMessageBlockIndex >= 0 && latestLastMessageBlockIndex > latestHistoryIndex) {
    return latestLastMessageBlockIndex;
  }
  if (latestHistoryIndex >= 0) {
    return latestHistoryIndex;
  }
  if (latestLastMessageBlockIndex >= 0) {
    return latestLastMessageBlockIndex;
  }

  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i]!.role === "user") return i;
  }

  return messages.length;
}

type PromptRoleMessage = ChatMessage & {
  characterId?: string | null;
};

function clonePromptRoleMessage<T extends PromptRoleMessage>(message: T): T {
  return {
    ...message,
    ...(message.images ? { images: [...message.images] } : {}),
    ...(message.files ? { files: message.files.map((file) => ({ ...file })) } : {}),
    ...(message.media ? { media: message.media.map((media) => ({ ...media })) } : {}),
    ...(message.providerMetadata ? { providerMetadata: { ...message.providerMetadata } } : {}),
  };
}

const isPersonTurn = (message: PromptRoleMessage) =>
  message.role === "user" &&
  !message.scopedToUserRole &&
  (message.contextKind === "history" || !!message.holdsPersonTurn);

function appendPromptMessageContent(target: PromptRoleMessage, source: PromptRoleMessage) {
  // Individual group scoping sends other characters' replies with the user role, so strict formatting can merge one
  // with the person's turn, and a post-history section can be appended to it. The merged message stays the person's
  // turn and remembers where the other replies are: context fitting may shorten those, never the person's own words.
  const sourceStart = target.content.length + 2;
  const scopedParts = [
    ...(target.scopedToUserRole ? [{ start: 0, text: target.content }] : (target.scopedParts ?? [])),
    ...(source.scopedToUserRole
      ? [{ start: sourceStart, text: source.content }]
      : (source.scopedParts ?? []).map((part) => ({ ...part, start: part.start + sourceStart }))),
  ];
  const holdsPersonTurn = isPersonTurn(target) || isPersonTurn(source);
  // Another speaker's reply with only a post-history section appended stays that speaker's reply.
  if (holdsPersonTurn) {
    delete target.scopedToUserRole;
    target.holdsPersonTurn = true;
    if (scopedParts.length) target.scopedParts = scopedParts;
  }
  target.content = `${target.content}\n\n${source.content}`;
  if (target.contextKind !== source.contextKind) {
    delete target.contextKind;
  }
  if (source.images?.length) {
    target.images = [...(target.images ?? []), ...source.images];
  }
  if (source.files?.length) {
    target.files = [...(target.files ?? []), ...source.files.map((file) => ({ ...file }))];
  }
  if (source.media?.length) target.media = [...(target.media ?? []), ...source.media];
  if (source.providerMetadata) {
    target.providerMetadata = {
      ...(target.providerMetadata ?? {}),
      ...source.providerMetadata,
    };
  }
}

/**
 * Provider-safe role normalization for strict prompt presets ("Apply").
 *
 * System blocks before chat history stay as provider system messages. Once conversation turns have started, a later
 * system block (Post-History, a depth injection, a preset section placed inside the history) joins the message it
 * landed after, whether that is the user's or the AI's (owner's call, Dec 1: before, it always became or joined a
 * user message, so a depth prompt 4 deep was glued into the previous user turn). The request then stays
 * system/user/assistant/... without making post-history preset sections removable during context fitting.
 * A block gets its own user turn in place instead when there is nothing it can join: after a tool exchange, an AI
 * turn carrying reasoning signatures, or the end of the cached older history (Recent History split), whose text must
 * stay the same from turn to turn. History-context system messages (chat events) are already positioned in the
 * transcript, so they become user messages in place.
 */
export function appendNonLeadingSystemMessagesToLastUser<T extends PromptRoleMessage>(messages: T[]): T[] {
  const result: T[] = [];
  let pastLeadingSystem = false;
  // The last message of the older history part (Recent History) keeps its own text: a block between the parts is
  // never joined onto it.
  let lastPast = -1;
  messages.forEach((message, index) => {
    if (message.historyPart === "past") lastPast = index;
  });
  let lastPastClone: T | undefined;

  for (const [index, message] of messages.entries()) {
    const cloned = clonePromptRoleMessage(message);
    if (index === lastPast) lastPastClone = cloned;
    if (!pastLeadingSystem) {
      if (cloned.role !== "system") pastLeadingSystem = true;
      result.push(cloned);
      continue;
    }

    if (cloned.role === "system") {
      const converted = { ...cloned, role: "user" as const };
      const landedOn = result.at(-1);
      const canJoin =
        cloned.contextKind !== "history" &&
        !!landedOn &&
        (landedOn.role === "user" || landedOn.role === "assistant") &&
        !landedOn.tool_calls?.length &&
        !(landedOn.role === "assistant" && landedOn.providerMetadata) &&
        landedOn.historyCacheBreakpoint !== true &&
        landedOn !== lastPastClone;
      if (canJoin) appendPromptMessageContent(landedOn!, converted);
      else result.push(converted as T);
      continue;
    }

    result.push(cloned);
  }

  return result;
}

/**
 * Format only audience-filtered, context-fitted messages, preserving live tool exchanges. A prompt that `endsOnPrefill`
 * keeps its final Assistant Prefill turn out of a Single User Message, so the request still ends on it. Apply still
 * joins it to an assistant reply right before it: roles must alternate, and a chat template such as llama.cpp's refuses
 * two assistant turns at the end.
 */
/**
 * Whether same-role formatting must keep the end of the older history part (Recent History) a turn of its own: when
 * the connection caches, or the fallback that answers when it fails does. The send path and Peek use this one rule, so
 * Peek shows the turns that are sent.
 */
export function keepsHistoryCacheBoundary(
  connection: { enableCaching?: unknown } | null | undefined,
  fallback: { enableCaching?: unknown } | null | undefined,
): boolean {
  return connection?.enableCaching === "true" || fallback?.enableCaching === "true";
}

export function postProcessMessages(
  messages: ChatMessage[],
  parameters: Pick<StoredGenerationParameters, "strictRoleFormatting" | "singleUserMessage"> = {},
  endsOnPrefill = false,
  options: { keepHistoryCacheBoundary?: boolean } = {},
): ChatMessage[] {
  const single = parameters.singleUserMessage === true;
  const prefill = endsOnPrefill && single ? messages.at(-1) : undefined;
  if (prefill?.role === "assistant") {
    return [...postProcessMessages(messages.slice(0, -1), parameters, false, options), clonePromptRoleMessage(prefill)];
  }
  const apply = parameters.strictRoleFormatting !== false && !single;
  const source = apply ? appendNonLeadingSystemMessagesToLastUser(messages) : messages;
  const result: ChatMessage[] = [];
  let leadingSystem = true;
  for (const original of source) {
    if (!hasProviderMessagePayload(original) && !original.media?.length) continue;
    const message = clonePromptRoleMessage(original);
    if (message.role !== "system") leadingSystem = false;
    const protocolMessage = message.role === "tool" || !!message.tool_calls?.length;
    if (single && !leadingSystem && !protocolMessage) {
      message.content = `[${message.role.toUpperCase()}]\n${message.content}`;
      message.role = "user";
      // Provider reasoning signatures belong to assistant turns, not a user transcript.
      delete message.providerMetadata;
    }
    const previous = result.at(-1);
    if (previous && leadingSystem && startsSummaryCacheSegment(previous, message)) {
      previous.content = endBeforeSummaryCacheSegment(previous.content);
      result.push(message);
      continue;
    }
    const canMerge =
      previous &&
      previous.role === message.role &&
      !protocolMessage &&
      !previous.tool_calls?.length &&
      !(message.role === "assistant" && (previous.providerMetadata || message.providerMetadata)) &&
      // A caching connection keeps the end of the older history part (Recent History) a turn of its own, so the cache
      // breakpoint there still covers only text that is the same next turn.
      // Single User Message still folds everything into one turn.
      !(options.keepHistoryCacheBoundary && apply && previous.historyCacheBreakpoint);
    if (canMerge && (leadingSystem || apply || single)) {
      appendPromptMessageContent(previous, message);
      // The merged turn now ends where this message ended.
      if (message.historyCacheBreakpoint) previous.historyCacheBreakpoint = true;
      else delete previous.historyCacheBreakpoint;
    } else {
      result.push(message);
    }
  }
  return result;
}

/**
 * The Assistant Prefill turn a reply opens with: the visible prefill as set and, where the provider takes one, the
 * reasoning prefill. A regenerated user message on Gemini ends on its rewrite instruction (#7558), so the turn goes
 * before that here. Otherwise it is returned as `prefill`, for each request to end on (endPromptOnAssistantPrefill)
 * after everything the request gains later.
 */
export function appendGenerationTailMessages(
  messages: SimpleMessage[],
  options: {
    assistantPrefill: string;
    assistantReasoningPrefill: string;
    supportsAssistantReasoningPrefill: boolean;
    followUpIteration: number;
    impersonate: boolean;
    isGoogleProvider: boolean;
    regenerateUserMessage: SimpleMessage | null;
  },
): { prefill: SimpleMessage | null; googleUserRegenerationInjected: boolean } {
  if (options.followUpIteration !== 0 || options.impersonate) {
    return { prefill: null, googleUserRegenerationInjected: false };
  }

  const visible = options.assistantPrefill.trim() ? options.assistantPrefill : "";
  const reasoning =
    options.supportsAssistantReasoningPrefill && options.assistantReasoningPrefill.trim()
      ? options.assistantReasoningPrefill.trimEnd()
      : "";
  const prefill: SimpleMessage | null =
    visible || reasoning
      ? {
          role: "assistant",
          content: visible,
          ...(reasoning ? { providerMetadata: { reasoning_content: reasoning, partial: true } } : {}),
        }
      : null;

  if (options.isGoogleProvider && options.regenerateUserMessage) {
    if (prefill) messages.push({ ...prefill, content: prefill.content.trimEnd() });
    messages.push(options.regenerateUserMessage);
    return { prefill: null, googleUserRegenerationInjected: true };
  }
  return { prefill, googleUserRegenerationInjected: false };
}

const HISTORY_REPLY_HEADER =
  /^(?:<(?:chat_history|recent_history|last_message)>\n|## (?:Chat History|Recent History|Last Message)\n|<date="[^"\n]*">\n|(?:## )?Date: [^\n]*\n)*(?:\[(?:\d\d\.\d\d )?\d\d:\d\d\] )?/u;

/**
 * End the prompt on the Assistant Prefill turn, after every injection, instruction and reply it gained. Its text is
 * trimmed at the end: Anthropic's Messages API rejects a final assistant message ending in whitespace (HTTP 400).
 *
 * A model that refuses a request ending on an assistant message (`finalAssistantAccepted` false) reads the prefill at
 * the start of its last reply in the chat history instead, the turn it last opened: right before the reply's own text
 * (`ownText`, after any timestamp, speaker name or history wrapper), joined as a streamed reply joins it. With no reply
 * in the history there is no turn to show it in, so it is sent as a user message at the end instead (#8692). A reasoning prefill still ends the prompt, as before; the provider turns that into a continuation
 * request.
 *
 * `endsOnPrefill`: the prompt ends on the turn. `opensReply`: the reply starts with the visible prefill.
 */
export function endPromptOnAssistantPrefill<
  T extends { role: string; content: string; contextKind?: string; providerMetadata?: Record<string, unknown> },
>(
  messages: T[],
  prefill: T | null,
  finalAssistantAccepted: boolean,
  ownText?: (message: T) => string | undefined,
): { endsOnPrefill: boolean; opensReply: boolean; userPrefill?: string } {
  if (!prefill) return { endsOnPrefill: false, opensReply: false };
  let visible = prefill.content;
  let userPrefill: string | undefined;
  if (!finalAssistantAccepted && visible) {
    let index = messages.length - 1;
    while (index >= 0 && !(messages[index]!.role === "assistant" && messages[index]!.contextKind === "history"))
      index--;
    const reply = messages[index];
    if (reply) {
      const own = ownText?.(reply)?.trim();
      // The header Marinara writes before a history reply's text: chat-history and date wrappers, a timestamp, then a
      // "Name: " label the reply's own text does not start with.
      const wrapped = HISTORY_REPLY_HEADER.exec(reply.content)![0].length;
      const label = /^[^\n:]{1,80}: /u.exec(reply.content.slice(wrapped))?.[0];
      const head = wrapped + (label && !own?.startsWith(label) ? label.length : 0);
      // ponytail: a reply whose own text the prompt changed (a regex script, a macro) and does not follow that header
      // gets the prefill right after the header, and a label the changed text starts with reads as a speaker name.
      // Upgrade: record where each history reply's text starts when its header is written.
      const start =
        !own || reply.content.startsWith(own, head)
          ? head
          : (new RegExp(`(?<=^|\\s)${escapeRegExp(own)}(?=\\s|$)`, "u").exec(reply.content)?.index ?? head);
      const body = reply.content.slice(start);
      if (!body.startsWith(visible.trim())) {
        const prefixed = { ...reply, content: reply.content.slice(0, start) + visible + body };
        // Saved Gemini parts are sent in place of the text and no longer describe it, so the text goes instead.
        const { geminiParts: _parts, ...metadata } = reply.providerMetadata ?? {};
        if (Object.keys(metadata).length) prefixed.providerMetadata = metadata;
        else delete prefixed.providerMetadata;
        messages[index] = prefixed;
      }
    } else {
      // No reply to open: the prefill goes in as a user message, which every model accepts last.
      const { providerMetadata: _reasoning, ...turn } = prefill;
      messages.push({ ...turn, role: "user", content: visible.trimEnd() } as T);
      userPrefill = visible.trim();
    }
    visible = "";
  }
  // `userPrefill`: the prompt ends on the prefill as a user turn (a game tool round must keep it last).
  if (!visible && !prefill.providerMetadata)
    return { endsOnPrefill: false, opensReply: false, ...(userPrefill && { userPrefill }) };
  messages.push({ ...prefill, content: visible.trimEnd() });
  return { endsOnPrefill: true, opensReply: !!visible, ...(userPrefill && { userPrefill }) };
}

export function formatSeparateAgentInjection(agentType: string, text: string, wrapFormat: string): string {
  const meta =
    agentType === "knowledge-router"
      ? { heading: "Knowledge Router", tag: "knowledge_router" }
      : agentType === "knowledge-retrieval"
        ? { heading: "Knowledge Retrieval", tag: "knowledge_retrieval" }
        : agentType === "director"
          ? { heading: "Narrative Director", tag: "narrative_director" }
          : agentType === "long-term-memory"
            ? { heading: "Long-Term Memory", tag: "long_term_memory" }
            : { heading: agentType, tag: agentType.replace(/[^a-z0-9_-]/gi, "_") };

  if (wrapFormat === "none") return `${meta.heading}:\n${text}`;
  if (wrapFormat === "markdown") return `## ${meta.heading}\n${text}`;
  return `<${meta.tag}>\n${text}\n</${meta.tag}>`;
}

export function appendSeparateAgentInjectionMessage(
  messages: SimpleMessage[],
  agentType: string,
  text: string,
  wrapFormat: string,
): void {
  messages.push({
    role: "system",
    content: formatSeparateAgentInjection(agentType, text, wrapFormat),
    contextKind: "injection",
  });
}

/**
 * Inject text into the `</output_format>` section if present,
 * otherwise append to the last user message (or last message overall).
 */
export function injectIntoOutputFormatOrLastUser(
  messages: SimpleMessage[],
  block: string,
  opts?: { indent?: boolean },
): void {
  const prefix = opts?.indent ? "    " : "";
  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i]!;
    if (msg.content.includes("</output_format>")) {
      messages[i] = {
        ...msg,
        content: msg.content.replace("</output_format>", prefix + block + "\n</output_format>"),
      };
      return;
    }
  }

  const lastUserIdx = findLastIndex(messages, "user");
  const lastIdx = lastUserIdx >= 0 ? lastUserIdx : messages.length - 1;
  if (lastIdx < 0) {
    messages.push({ role: "user", content: block });
    return;
  }
  const target = messages[lastIdx]!;
  messages[lastIdx] = { ...target, content: target.content + "\n\n" + block };
}

/**
 * Remove speaker wrappers from older group-chat history while preserving the
 * latest assistant turn as a concrete formatting example for the model.
 */
export function stripSpeakerTagsExceptLastAssistant(messages: SimpleMessage[]): void {
  const lastAssistantIdx = findLastIndex(messages, "assistant");
  const speakerCloseRegex = /<\/speaker>/g;

  for (let i = 0; i < messages.length; i++) {
    const message = messages[i]!;
    if (message.role === "system" || i === lastAssistantIdx || !message.content.includes("<speaker=")) continue;

    const content = message.content
      .replace(/<speaker="[^"]*">/g, "")
      .replace(speakerCloseRegex, "")
      .replace(/^\s*\n/gm, "")
      .trim();
    messages[i] = { ...message, content };
  }
}

/**
 * The merged Roleplay group's speaker-tag instruction. Live generation and Peek Prompt both build it here, so the
 * preview shows what the model is sent; live generation once lacked the names line the preview had (#10593).
 */
export function groupSpeakerInstruction(names: readonly string[]): string {
  return `- Since this is a group chat, wrap each character's dialogue in <speaker="name"> tags. Tags can appear inline with narration, they don't need to be on separate lines. Example: <speaker="${names[0] ?? "John"}">"Hello there,"</speaker> [action beat/dialogue tag]. Available characters: ${names.join(", ")}. Use their exact names.`;
}
