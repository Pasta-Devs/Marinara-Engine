// ──────────────────────────────────────────────
// Peek Prompt Modal — collapsible section viewer
// ──────────────────────────────────────────────
import {
  Fragment,
  useState,
  useMemo,
  useEffect,
  useRef,
  useId,
  useDeferredValue,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { X, ChevronRight, ChevronDown, Copy, Braces, Search, ArrowUp, ArrowDown, List } from "lucide-react";
import { toast } from "sonner";
import { cn, copyToClipboard } from "../../lib/utils";
import { generationLevelLabel } from "../../lib/generation-level-label";
import { describeGenerationFallback } from "../../lib/generation-fallback-notice";
import { useBackdropDismiss } from "../../hooks/use-backdrop-dismiss";
import { usePeekPrompt } from "../../hooks/use-chats";
import {
  NEUTRAL_PANEL_HEADER,
  NEUTRAL_PANEL_SCROLL_AREA,
  NEUTRAL_PANEL_SHELL,
  NEUTRAL_PANEL_TITLE,
} from "../ui/neutral-surface-styles";
import { useTranslation as useUiTranslation } from "react-i18next";
import {
  estimateTextTokens,
  type GameToolPlanningInfo,
  type DecisionDebugPreview,
  type PeekPromptMessage,
  type PeekPromptPart,
  type ReplyCheckupFinding,
  type ReplyCheckupLink,
} from "@marinara-engine/shared";
import { DecisionDebugPanel } from "./DecisionDebugPanel";
import { useOverhaulLook, useOverhaulMobile, useOverhaulStore } from "../../stores/overhaul.store";
import { PancakeIcon } from "../../lib/pancake-icon";
import { requestPromptViewerChat } from "../overhaul/prompt-viewer/followed-chat";
import { markThingTried } from "../../lib/things-to-try-progress";
import { ReplyCheckupFacts } from "./ReplyCheckup";
import { describeReplyOutput } from "../../lib/reply-end";
import { peekSentTokens, peekUnlistedTokens } from "../../lib/peek-sent-tokens";
import { Button } from "../ui/Button";
import { formatNumber } from "../../lib/format";
import { translate } from "../../localization/i18n";

const PROMPT_TAG_CLASS =
  "border border-[var(--marinara-chat-chrome-button-border)] bg-[var(--marinara-chat-chrome-highlight-bg)] text-[var(--marinara-chat-chrome-highlight-text)]";
const PROMPT_TAG_ACTIVE_CLASS =
  "border border-[var(--marinara-chat-chrome-button-border-active)] bg-[var(--marinara-chat-chrome-button-bg-active)] text-[var(--marinara-chat-chrome-button-text-active)]";

interface GenerationInfo {
  model?: string;
  provider?: string;
  /** The account as the Connections page names it (KoboldCpp, Ollama); older replies have only `provider`. */
  accountName?: string | null;
  temperature?: number | null;
  maxTokens?: number | null;
  showThoughts?: boolean | null;
  reasoningEffort?: string | null;
  verbosity?: string | null;
  serviceTier?: string | null;
  assistantPrefill?: string | null;
  tokensPrompt?: number | null;
  tokensCompletion?: number | null;
  tokensLastRequestInput?: number | null;
  requestCount?: number;
  tokensCachedPrompt?: number | null;
  tokensCacheWritePrompt?: number | null;
  durationMs?: number | null;
  finishReason?: string | null;
  fallback?: unknown;
}

interface PeekPromptModalProps {
  data: {
    chatId?: string;
    characterId?: string;
    messages: PeekPromptMessage[];
    chatMode?: string;
    parameters: unknown;
    source?: "cached" | "live_preview" | "raw_messages";
    exact?: boolean;
    generationInfo?: GenerationInfo | null;
    gameToolPlanning?: GameToolPlanningInfo | null;
    /** The saved reply's request body as it went out, when the service takes chat completions. */
    requestBody?: Record<string, unknown> | null;
    agentNote?: string;
    decisions?: { unanswered: string[]; dropped?: string[]; decisionModelSet: boolean };
    /** The checkup of the reply this prompt produced. */
    checkup?: { findings: ReplyCheckupFinding[]; onLink: (link: ReplyCheckupLink) => void };
  };
  onClose: () => void;
}

/** Request body fields that are the prompt or the transport, not a setting: the pills leave them out. */
const REQUEST_BODY_NON_SETTINGS = new Set(["messages", "tools", "stream", "stream_options"]);

function sourceLabel(data: PeekPromptModalProps["data"]): string {
  if (data.exact) return translate("ui.chat.peekpromptmodal.exactTextModelRequest");
  if (data.source === "live_preview") return translate("ui.chat.peekpromptmodal.livePreview");
  if (data.source === "raw_messages") return translate("ui.chat.peekpromptmodal.rawMessages");
  return translate("ui.chat.peekpromptmodal.promptPreview");
}

function sourceBadgeClass(data: PeekPromptModalProps["data"]): string {
  if (data.exact) return PROMPT_TAG_ACTIVE_CLASS;
  return PROMPT_TAG_CLASS;
}

function prettifyTag(tag: string): string {
  return tag.replace(/[_-]/g, " ").replace(/(?<![\p{L}\p{M}\p{N}])\p{L}/gu, (c) => c.toUpperCase());
}

// Section types for the final display list

/** One piece of a message: its injected block's name, and whether it continues the message before it. */
interface PeekPiece {
  role: string;
  content: string;
  /** "Author's Note · sent inside your message": shown above this piece. */
  injected?: string;
  /** Part of the same message as the piece before it, so it stays in that message's row. */
  join?: boolean;
}

type Translate = (key: string, options?: Record<string, unknown>) => string;

function injectedPartName(part: PeekPromptPart, localizeUi: Translate): string {
  if (part.label === "authorsNote") return localizeUi("ui.chat.peekpromptmodal.injected.authorsNote");
  // A card's depth prompt is named as such, not as World Info at the same depth (QC panel 8, V-74).
  if (part.label === "characterDepth")
    return localizeUi("ui.chat.peekpromptmodal.injected.characterDepth", { depth: part.depth });
  return localizeUi("ui.chat.peekpromptmodal.injected.worldInfo", { depth: part.depth });
}

/**
 * Splits a message at its injected parts (the Author's Note or a World Info entry that post-processing sent inside
 * it), so Peek prompt names them in place. The message's role stays: that is what the AI receives.
 */
function splitInjectedParts(messages: PeekPromptMessage[], localizeUi: Translate): PeekPiece[] {
  const pieces: PeekPiece[] = [];
  for (const message of messages) {
    const parts = (message.parts ?? [])
      .filter((part) => part.start >= 0 && part.end > part.start && part.end <= message.content.length)
      .sort((a, b) => a.start - b.start);
    if (parts.length === 0) {
      pieces.push({ role: message.role, content: message.content });
      continue;
    }
    let cursor = 0;
    let first = true;
    const add = (content: string, injected?: string) => {
      if (!content.trim()) return;
      pieces.push({ role: message.role, content, ...(injected ? { injected } : {}), ...(first ? {} : { join: true }) });
      first = false;
    };
    for (const part of parts) {
      if (part.start < cursor) continue;
      add(message.content.slice(cursor, part.start));
      add(message.content.slice(part.start, part.end), injectedPartName(part, localizeUi));
      cursor = part.end;
    }
    add(message.content.slice(cursor));
  }
  return pieces;
}

interface SectionBlock {
  kind: "section";
  label: string;
  role: string;
  content: string;
  injected?: string;
  join?: boolean;
}

interface ChatHistoryEntry {
  role: string;
  content: string;
  injected?: string;
  join?: boolean;
}

interface ChatHistoryBlock {
  kind: "chat-history";
  entries: ChatHistoryEntry[];
  rawContent: string; // for token counting
}

type DisplaySection = SectionBlock | ChatHistoryBlock;

interface PromptSegment {
  role: string;
  content: string;
  inChatHistory: boolean;
  injected?: string;
  join?: boolean;
}

function isDisplayedChatHistoryRole(role: string): boolean {
  return role === "user" || role === "assistant";
}

function isConversationMembershipNotice(segment: PromptSegment): boolean {
  return (
    (segment.role === "system" || segment.role === "narrator" || segment.role === "user") &&
    /\bhas (?:joined|left) the chat\.\s*$/u.test(segment.content)
  );
}

function conversationHistoryDisplayRole(role: string, content: string): string {
  return isConversationMembershipNotice({ role, content, inChatHistory: true }) ? "system" : role;
}

// Parsing: works on the WHOLE messages array

/**
 * Parse XML sections from a single message's content.
 * Only matches tags whose opening AND closing appear on their own line
 * (prompt-level sections like <system_prompt>, <character_info>, etc.).
 * Returns named blocks; anything between/around sections becomes a block
 * named after the message role.
 */
function parseXmlSections(content: string, fallbackLabel: string): SectionBlock[] {
  const blocks: SectionBlock[] = [];
  // Match <tag_name>\n...\n</tag_name> where both tags sit on their own line.
  const tagRegex = /(?:^|\n)(<([\p{L}_][\p{L}\p{M}\p{N}_-]*)>\n[\s\S]*?\n<\/\2>)(?:\n|$)/giu;
  let lastIndex = 0;

  for (const match of content.matchAll(tagRegex)) {
    const matchStart = match.index!;
    const realStart = content[matchStart] === "\n" ? matchStart + 1 : matchStart;
    const before = content.slice(lastIndex, realStart);
    if (before.trim()) {
      blocks.push({ kind: "section", label: fallbackLabel, role: fallbackLabel, content: before.trim() });
    }
    const tagName = match[2]!;
    const tagContent = match[1]!;
    blocks.push({ kind: "section", label: tagName, role: fallbackLabel, content: tagContent.trimEnd() });
    lastIndex = match.index! + match[0].length;
  }

  const remaining = content.slice(lastIndex);
  if (remaining.trim()) {
    blocks.push({ kind: "section", label: fallbackLabel, role: fallbackLabel, content: remaining.trim() });
  }

  return blocks.length > 0 ? blocks : [{ kind: "section", label: fallbackLabel, role: fallbackLabel, content }];
}

function parseConversationMarkdownSections(content: string, fallbackLabel: string): SectionBlock[] {
  const sectionRegex = /^## (Context|Commands|Output Format)\n/gim;
  const matches = [...content.matchAll(sectionRegex)];
  if (matches.length === 0) {
    return [{ kind: "section", label: fallbackLabel, role: fallbackLabel, content }];
  }

  const blocks: SectionBlock[] = [];
  const leading = content.slice(0, matches[0]!.index).trim();
  if (leading) {
    blocks.push({ kind: "section", label: fallbackLabel, role: fallbackLabel, content: leading });
  }
  for (let index = 0; index < matches.length; index += 1) {
    const match = matches[index]!;
    const nextStart = matches[index + 1]?.index ?? content.length;
    blocks.push({
      kind: "section",
      label: match[1]!,
      role: fallbackLabel,
      content: content.slice(match.index, nextStart).trim(),
    });
  }
  return blocks;
}

function parseConversationRoleSections(segment: PromptSegment): SectionBlock[] {
  const xmlBlocks = parseXmlSections(segment.content, segment.role);
  if (xmlBlocks.some((block) => /^(?:context|commands|output_format)$/i.test(block.label))) {
    return xmlBlocks;
  }
  return parseConversationMarkdownSections(segment.content, segment.role);
}

function splitPromptSegments(messages: PeekPiece[]): PromptSegment[] {
  const segments: PromptSegment[] = [];
  let inXmlChatHistory = false;
  let inMarkdownChatHistory = false;
  let piece: PeekPiece | null = null;
  let firstOfPiece = true;

  const pushSegment = (role: string, content: string, inChatHistory: boolean) => {
    if (!content.trim()) return;
    // An injected piece is shown whole, under its own name.
    segments.push({
      role,
      content: content.trim(),
      inChatHistory,
      ...(piece?.injected ? { injected: piece.injected } : {}),
      ...(piece?.join && firstOfPiece ? { join: true } : {}),
    });
    firstOfPiece = false;
  };

  for (const message of messages) {
    piece = message;
    firstOfPiece = true;
    let remaining = message.content;

    while (remaining.length > 0) {
      if (inXmlChatHistory) {
        const closeIdx = remaining.search(/\n?<\/(?:chat|recent)_history>/i);
        if (closeIdx >= 0) {
          const closeMatch = remaining.slice(closeIdx).match(/^\n?<\/(?:chat|recent)_history>/i);
          pushSegment(message.role, remaining.slice(0, closeIdx), true);
          remaining = remaining.slice(closeIdx + (closeMatch?.[0].length ?? 0));
          inXmlChatHistory = false;
          continue;
        }
        pushSegment(message.role, remaining, true);
        break;
      }

      if (inMarkdownChatHistory) {
        // Markdown history has no closing tag. A split history (Recent History) puts preset sections between its
        // parts, and each starts its own message with its "## Heading": that heading, or the Recent History
        // heading, ends the older part.
        if (firstOfPiece && /^## (?!Last Message\b)/i.test(remaining.trimStart())) {
          inMarkdownChatHistory = false;
          continue;
        }
        const recentIdx = remaining.search(/^## Recent History\n?/im);
        if (recentIdx > 0) {
          pushSegment(message.role, remaining.slice(0, recentIdx), true);
          remaining = remaining.slice(recentIdx);
          inMarkdownChatHistory = false;
          continue;
        }
        const lastMessageIdx = remaining.search(/^## Last Message\n?/im);
        if (lastMessageIdx >= 0) {
          pushSegment(message.role, remaining.slice(0, lastMessageIdx), true);
          remaining = remaining.slice(lastMessageIdx);
          inMarkdownChatHistory = false;
          continue;
        }
        pushSegment(message.role, remaining, true);
        break;
      }

      const xmlOpenIdx = remaining.search(/<(?:chat|recent)_history>\n?/i);
      const markdownOpenIdx = remaining.search(/^## (?:Chat|Recent) History\n?/im);
      const hasXmlOpen = xmlOpenIdx >= 0;
      const hasMarkdownOpen = markdownOpenIdx >= 0;
      const useXmlOpen = hasXmlOpen && (!hasMarkdownOpen || xmlOpenIdx <= markdownOpenIdx);
      const openIdx = useXmlOpen ? xmlOpenIdx : markdownOpenIdx;

      if (openIdx >= 0) {
        pushSegment(message.role, remaining.slice(0, openIdx), false);
        const openMatch = remaining
          .slice(openIdx)
          .match(useXmlOpen ? /<(?:chat|recent)_history>\n?/i : /^## (?:Chat|Recent) History\n?/i);
        remaining = remaining.slice(openIdx + (openMatch?.[0].length ?? 0));
        if (useXmlOpen) inXmlChatHistory = true;
        else inMarkdownChatHistory = true;
        continue;
      }

      pushSegment(message.role, remaining, false);
      break;
    }
  }

  return segments;
}

function appendPromptSection(result: DisplaySection[], segment: PromptSegment) {
  if (segment.injected) {
    result.push({
      kind: "section",
      label: segment.injected,
      role: segment.role,
      content: segment.content,
      injected: segment.injected,
      ...(segment.join ? { join: true } : {}),
    });
    return;
  }
  if (segment.join) {
    // The rest of a message an injected piece split: it keeps that message's row.
    const before = result.length;
    appendPromptSectionBlocks(result, segment);
    const first = result[before];
    if (first?.kind === "section") first.join = true;
    return;
  }
  appendPromptSectionBlocks(result, segment);
}

function appendPromptSectionBlocks(result: DisplaySection[], segment: PromptSegment) {
  const openIdx = segment.content.search(/<last_message>/i);
  const closingIdx = segment.content.search(/<\/last_message>/i);
  if (openIdx >= 0 && closingIdx >= 0) {
    const beforeOpen = segment.content.slice(0, openIdx).trim();
    const innerContent = segment.content.slice(segment.content.indexOf(">", openIdx) + 1, closingIdx).trim();
    const afterClose = segment.content.slice(segment.content.indexOf(">", closingIdx) + 1).trim();

    if (beforeOpen) {
      const pre = parseXmlSections(beforeOpen, segment.role);
      for (const block of pre) result.push(block);
    }
    if (innerContent) {
      result.push({ kind: "section", label: "last_message", role: segment.role, content: innerContent });
    }
    if (afterClose) {
      const post = parseXmlSections(afterClose, segment.role);
      for (const block of post) result.push(block);
    }
    return;
  }

  if (/^## Last Message\n?/i.test(segment.content)) {
    result.push({
      kind: "section",
      label: "last_message",
      role: segment.role,
      content: segment.content.replace(/^## Last Message\n?/i, "").trim(),
    });
    return;
  }

  // Only split on an embedded `## Last Message` when preceded exclusively by XML prompt sections (such as
  // `<story_texts>` or `<context>` merged before it), so authored Markdown prompt sections stay intact (#10870).
  const markdownLastMatch = /\n## Last Message\n?/i.exec(segment.content);
  if (markdownLastMatch) {
    const beforeHeading = segment.content.slice(0, markdownLastMatch.index).trim();
    const pre = beforeHeading.startsWith("<") ? parseXmlSections(beforeHeading, segment.role) : [];
    if (pre.length > 0 && pre.every((block) => block.label !== segment.role)) {
      for (const block of pre) result.push(block);
      const afterHeading = segment.content.slice(markdownLastMatch.index + markdownLastMatch[0].length).trim();
      if (afterHeading) {
        result.push({ kind: "section", label: "last_message", role: segment.role, content: afterHeading });
      }
      return;
    }
  }

  const blocks = parseXmlSections(segment.content, segment.role);
  for (const block of blocks) result.push(block);
}

function buildDisplaySections(messages: PeekPiece[], groupAllChatRoles = false): DisplaySection[] {
  const result: DisplaySection[] = [];
  const historyEntries: ChatHistoryEntry[] = [];
  const historyRawParts: string[] = [];

  const flushChatHistory = () => {
    if (historyEntries.length === 0) return;
    result.push({ kind: "chat-history", entries: [...historyEntries], rawContent: historyRawParts.join("\n\n") });
    historyEntries.length = 0;
    historyRawParts.length = 0;
  };

  for (const segment of splitPromptSegments(messages)) {
    if (groupAllChatRoles && isDisplayedChatHistoryRole(segment.role)) {
      const roleBlocks = parseConversationRoleSections(segment);
      const hasPromptSections = roleBlocks.some((block) => block.label !== segment.role);
      if (!hasPromptSections || segment.injected) {
        historyEntries.push({
          role: conversationHistoryDisplayRole(segment.role, segment.content),
          content: segment.content,
          ...(segment.injected ? { injected: segment.injected } : {}),
          ...(segment.join ? { join: true } : {}),
        });
        historyRawParts.push(segment.content);
        continue;
      }
      for (const block of roleBlocks) {
        if (block.label === segment.role) {
          historyEntries.push({
            role: conversationHistoryDisplayRole(segment.role, block.content),
            content: block.content,
          });
          historyRawParts.push(block.content);
        } else {
          flushChatHistory();
          result.push(block);
        }
      }
      continue;
    }

    if (
      (segment.inChatHistory && isDisplayedChatHistoryRole(segment.role)) ||
      (groupAllChatRoles && isConversationMembershipNotice(segment))
    ) {
      historyEntries.push({
        role: conversationHistoryDisplayRole(segment.role, segment.content),
        content: segment.content,
        ...(segment.injected ? { injected: segment.injected } : {}),
        ...(segment.join ? { join: true } : {}),
      });
      historyRawParts.push(segment.content);
      continue;
    }

    flushChatHistory();
    appendPromptSection(result, segment);
  }

  flushChatHistory();
  return result;
}

// UI Components

function CollapsibleBlock({
  label,
  content,
  defaultOpen,
  roleColor,
  plainLabel = false,
}: {
  label: string;
  content: string;
  defaultOpen: boolean;
  roleColor: string;
  /** Show the label as written (an injected block's name), not as a prettified tag. */
  plainLabel?: boolean;
}) {
  const { t: localizeUi } = useUiTranslation();
  const [open, setOpen] = useState(defaultOpen);
  const tokens = estimateTextTokens(content);

  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--secondary)]/50 overflow-hidden">
      <button
        onClick={() => setOpen(!open)}
        className="mari-chat-style-control flex w-full flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2 text-left transition-colors hover:bg-[var(--accent)]/50"
      >
        {open ? (
          <ChevronDown size="0.75rem" className="shrink-0 text-[var(--muted-foreground)]" />
        ) : (
          <ChevronRight size="0.75rem" className="shrink-0 text-[var(--muted-foreground)]" />
        )}
        <span
          className={cn(
            "min-w-0 break-words rounded-md px-2 py-0.5 text-[0.625rem] font-bold tracking-wider",
            !plainLabel && "uppercase",
            roleColor,
          )}
        >
          {plainLabel ? label : prettifyTag(label)}
        </span>
        <span className="ml-auto text-[0.625rem] text-[var(--muted-foreground)]">
          {localizeUi("ui.tokens.estimate", { count: tokens, tokens: formatNumber(tokens) })}
        </span>
      </button>
      {open && (
        <div className="border-t border-[var(--border)]/50 px-3 py-2">
          <pre className="mari-chat-style-text whitespace-pre-wrap break-words text-xs leading-relaxed text-[var(--foreground)]/80">
            {content}
          </pre>
        </div>
      )}
    </div>
  );
}

function ChatHistorySection({
  entries,
  rawContent,
  providerBlocks = false,
}: {
  entries: ChatHistoryEntry[];
  rawContent: string;
  providerBlocks?: boolean;
}) {
  const { t: localizeUi } = useUiTranslation();
  const [open, setOpen] = useState(false);
  const tokens = estimateTextTokens(rawContent);
  // Pieces an injected block split off stay in their message: one row per message the provider got.
  const messages = useMemo(() => {
    const grouped: ChatHistoryEntry[][] = [];
    for (const entry of entries) {
      const last = grouped.at(-1);
      if (entry.join && last) last.push(entry);
      else grouped.push([entry]);
    }
    return grouped;
  }, [entries]);

  const msgRoleColor = (role: string) => {
    if (role === "assistant") return PROMPT_TAG_ACTIVE_CLASS;
    return PROMPT_TAG_CLASS;
  };

  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--secondary)]/50 overflow-hidden">
      <button
        onClick={() => setOpen(!open)}
        className="mari-chat-style-control flex w-full items-center gap-2 px-3 py-2 text-left transition-colors hover:bg-[var(--accent)]/50"
      >
        {open ? (
          <ChevronDown size="0.75rem" className="shrink-0 text-[var(--muted-foreground)]" />
        ) : (
          <ChevronRight size="0.75rem" className="shrink-0 text-[var(--muted-foreground)]" />
        )}
        <span
          className={cn(
            "rounded-md px-2 py-0.5 text-[0.625rem] font-bold uppercase tracking-wider",
            PROMPT_TAG_ACTIVE_CLASS,
          )}
        >
          {localizeUi("ui.chat.chathistorysection.chatHistory")}
        </span>
        <span className="text-[0.625rem] text-[var(--muted-foreground)]">
          {localizeUi(
            providerBlocks ? "ui.chat.chathistorysection.providerBlockCount" : "chat.summary.source.messageCount",
            { count: messages.length },
          )}
        </span>
        <span className="ml-auto text-[0.625rem] text-[var(--muted-foreground)]">
          {localizeUi("ui.tokens.estimate", { count: tokens, tokens: formatNumber(tokens) })}
        </span>
      </button>
      {open && (
        <div className="border-t border-[var(--border)]/50 p-2 space-y-1">
          {messages.map((pieces, i) => (
            <ChatHistoryMessage key={i} pieces={pieces} roleColor={msgRoleColor(pieces[0]!.role)} />
          ))}
        </div>
      )}
    </div>
  );
}

function ChatHistoryMessage({ pieces, roleColor }: { pieces: ChatHistoryEntry[]; roleColor: string }) {
  const [open, setOpen] = useState(false);
  const content = pieces.map((piece) => piece.content).join("\n\n");
  const tokens = estimateTextTokens(content);
  const preview = content.split("\n")[0]?.slice(0, 80) ?? "";
  const injected = [...new Set(pieces.flatMap((piece) => (piece.injected ? [piece.injected] : [])))];

  return (
    <div className="rounded-md border border-[var(--border)]/30 bg-[var(--background)]/50 overflow-hidden">
      <button
        onClick={() => setOpen(!open)}
        className="mari-chat-style-control flex w-full flex-wrap items-center gap-x-2 gap-y-1 px-2.5 py-1.5 text-left transition-colors hover:bg-[var(--accent)]/30"
      >
        {open ? (
          <ChevronDown size="0.625rem" className="shrink-0 text-[var(--muted-foreground)]" />
        ) : (
          <ChevronRight size="0.625rem" className="shrink-0 text-[var(--muted-foreground)]" />
        )}
        <span
          className={cn(
            "shrink-0 rounded px-1.5 py-0.5 text-[0.5625rem] font-bold uppercase tracking-wider",
            roleColor,
          )}
        >
          {pieces[0]!.role}
        </span>
        {injected.map((name) => (
          <span key={name} className="break-words text-[0.625rem] font-semibold text-[var(--muted-foreground)]">
            {name}
          </span>
        ))}
        {!open && (
          <span className="min-w-0 flex-1 truncate text-[0.625rem] text-[var(--muted-foreground)]">{preview}</span>
        )}
        <span className="shrink-0 ml-auto text-[0.5625rem] text-[var(--muted-foreground)]">
          ~{formatNumber(tokens)}
        </span>
      </button>
      {open && (
        <div className="space-y-1.5 border-t border-[var(--border)]/30 px-2.5 py-1.5">
          {pieces.map((piece, i) => (
            <div key={i}>
              {piece.injected && pieces.length > 1 ? (
                <div className="break-words text-[0.625rem] font-semibold text-[var(--muted-foreground)]">
                  {piece.injected}
                </div>
              ) : null}
              <pre className="mari-chat-style-text whitespace-pre-wrap break-words text-[0.6875rem] leading-relaxed text-[var(--foreground)]/80">
                {piece.content}
              </pre>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════
//  New layout: a transcript in send order with an outline
// ═══════════════════════════════════════════════

type PeekRoleKind = "system" | "character" | "you";

interface PeekPart {
  id: string;
  label: string;
  content: string;
  tokens: number;
  /** The injected block's name, shown above it inside the message it was sent in. */
  injected?: string;
}

interface PeekRow {
  id: string;
  kind: PeekRoleKind;
  parts: PeekPart[];
  tokens: number;
  inHistory: boolean;
  firstInHistory: boolean;
}

function peekRoleKind(role: string): PeekRoleKind {
  if (role === "assistant") return "character";
  if (role === "user") return "you";
  return "system";
}

/** Flattens the display sections into transcript rows; neighbouring system parts share one row. */
function buildPeekRows(sections: DisplaySection[]): PeekRow[] {
  const rows: PeekRow[] = [];
  let n = 0;
  let historyStarted = false;
  const push = (
    kind: PeekRoleKind,
    rawLabel: string,
    rawContent: string,
    inHistory: boolean,
    piece: { injected?: string; join?: boolean } = {},
  ) => {
    const tokens = estimateTextTokens(rawContent);
    let label = rawLabel;
    let content = rawContent;
    // A part wrapped in one tag reads as "<tag> text": the tag names it.
    const wrapped = kind === "system" ? /^\s*<([A-Za-z][\w.-]*)>\n?([\s\S]*?)\n?<\/\1>\s*$/.exec(rawContent) : null;
    if (wrapped) {
      label = wrapped[1]!;
      content = wrapped[2]!;
    }
    const part: PeekPart = {
      id: `peek-part-${n++}`,
      label,
      content,
      tokens,
      ...(piece.injected ? { injected: piece.injected } : {}),
    };
    const prev = rows[rows.length - 1];
    const sameMessage = piece.join && prev && prev.kind === kind && prev.inHistory === inHistory;
    if (
      sameMessage ||
      (kind === "system" && prev && prev.kind === "system" && prev.inHistory === inHistory && !inHistory)
    ) {
      prev.parts.push(part);
      prev.tokens += tokens;
      return;
    }
    const firstInHistory = inHistory && !historyStarted;
    if (inHistory) historyStarted = true;
    rows.push({ id: `peek-row-${rows.length}`, kind, parts: [part], tokens, inHistory, firstInHistory });
  };
  for (const section of sections) {
    if (section.kind === "chat-history") {
      for (const entry of section.entries) push(peekRoleKind(entry.role), entry.role, entry.content, true, entry);
      historyStarted = false;
    } else {
      push(peekRoleKind(section.role), section.label, section.content, false, section);
    }
  }
  return rows;
}

function peekRoleName(kind: PeekRoleKind, localizeUi: (key: string, fallback: string) => string): string {
  if (kind === "character") return localizeUi("ui.chat.peekpromptmodal.ov.character", "Character");
  if (kind === "you") return localizeUi("ui.chat.peekpromptmodal.ov.you", "You");
  return localizeUi("ui.chat.peekpromptmodal.ov.system", "System");
}

function peekPreview(content: string): string {
  return content.replace(/\s+/g, " ").trim().slice(0, 60);
}

// ═══════════════════════════════════════════════
//  Main Modal
// ═══════════════════════════════════════════════

export function PeekPromptModal({ data: originalData, onClose }: PeekPromptModalProps) {
  const { t: localizeUi } = useUiTranslation();
  // The new layout (desktop and phones) shows the outline + transcript viewer; phones get it as a bottom sheet.
  const ovLook = useOverhaulLook();
  const ovMobile = useOverhaulMobile();
  const [partsOpen, setPartsOpen] = useState(false);
  const [showDiag, setShowDiag] = useState(false);
  useEffect(() => markThingTried("S2"), []);
  const transcriptRef = useRef<HTMLDivElement>(null);
  const [tested, setTested] = useState<DecisionDebugPreview | null>(null);
  const [showTest, setShowTest] = useState(false);
  // A saved request predates its turn's summary and hiding; the current context is built on request (#8831).
  const peekCurrent = usePeekPrompt();
  const [current, setCurrent] = useState<PeekPromptModalProps["data"] | null>(null);
  const [showCurrent, setShowCurrent] = useState(false);
  const [findQuery, setFindQuery] = useState("");
  const deferredQuery = useDeferredValue(findQuery);
  const [selection, setSelection] = useState({ query: "", index: 0 });
  const panelRef = useRef<HTMLDivElement>(null);
  const findRef = useRef<HTMLInputElement>(null);
  const activeMatchRef = useRef<HTMLElement>(null);
  const titleId = useId();
  const data: PeekPromptModalProps["data"] =
    showTest && tested
      ? {
          messages: tested.prompt.messages,
          parameters: tested.parameters,
          decisions: tested.prompt.decisions,
          chatMode: originalData.chatMode,
          source: "live_preview",
          exact: false,
        }
      : showCurrent && current
        ? current
        : originalData;
  const backdropDismiss = useBackdropDismiss(onClose);
  const sections = useMemo(
    () => buildDisplaySections(splitInjectedParts(data.messages, localizeUi), data.chatMode === "conversation"),
    [data.chatMode, data.messages, localizeUi],
  );
  const peekRows = useMemo(() => buildPeekRows(sections), [sections]);
  const totalTokens = useMemo(() => estimateTextTokens(data.messages.map((m) => m.content).join("")), [data.messages]);
  const search = useMemo(() => {
    // Search the original messages, not parsed sections: parsing trims whitespace and removes history wrappers.
    const pattern = deferredQuery ? new RegExp(deferredQuery.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "giu") : null;
    let count = 0;
    const matches = data.messages.map((message) =>
      pattern
        ? Array.from(message.content.matchAll(pattern), (match) => ({
            start: match.index,
            end: match.index + match[0].length,
            index: count++,
          }))
        : [],
    );
    return { matches, count };
  }, [data.messages, deferredQuery]);
  const activeMatch = selection.query === deferredQuery ? Math.min(selection.index, Math.max(0, search.count - 1)) : 0;

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    // Keep shortcuts inside this viewer without opening the mobile keyboard on entry.
    panelRef.current?.focus();
    return () => previousFocus?.focus();
  }, []);

  useEffect(() => {
    activeMatchRef.current?.scrollIntoView({ block: "center" });
  }, [activeMatch, search]);

  const moveMatch = (direction: number) => {
    if (search.count && findQuery === deferredQuery) {
      setSelection({ query: deferredQuery, index: (activeMatch + direction + search.count) % search.count });
    }
  };

  // Reuse the highlight tree during urgent input updates; rebuilding it defeats deferred search.
  const searchContent = useMemo(
    () =>
      deferredQuery
        ? data.messages.map((message, messageIndex) => {
            let end = 0;
            const parts = search.matches[messageIndex]!.flatMap((match) => {
              const before = message.content.slice(end, match.start);
              end = match.end;
              return [
                before,
                <mark
                  key={match.index}
                  ref={match.index === activeMatch ? activeMatchRef : undefined}
                  data-prompt-match={match.index}
                  data-active={match.index === activeMatch ? "true" : undefined}
                  className={cn(
                    "rounded-sm bg-[var(--marinara-chat-chrome-highlight-bg)] text-[var(--marinara-chat-chrome-highlight-text)]",
                    match.index === activeMatch && "outline-2 outline-offset-1 outline-[var(--primary)]",
                  )}
                >
                  {message.content.slice(match.start, match.end)}
                </mark>,
              ];
            });
            return (
              <div
                key={messageIndex}
                className={
                  ovLook
                    ? `ov-peek__row ov-peek__row--${peekRoleKind(message.role)}`
                    : "rounded-lg border border-[var(--border)] bg-[var(--secondary)]/50 px-3 py-2"
                }
              >
                {ovLook ? (
                  <div className="ov-peek__rowhead">
                    <span className="ov-peek__mark" aria-hidden="true" />
                    <span className="ov-peek__who">
                      {peekRoleName(peekRoleKind(message.role), (k, d) => String(localizeUi(k, d)))}
                    </span>
                  </div>
                ) : (
                  <span
                    className={cn(
                      "rounded-md px-2 py-0.5 text-[0.625rem] font-bold uppercase tracking-wider",
                      message.role === "assistant" ? PROMPT_TAG_ACTIVE_CLASS : PROMPT_TAG_CLASS,
                    )}
                  >
                    {message.role}
                  </span>
                )}
                <pre
                  data-prompt-search-message
                  className={
                    ovLook
                      ? "ov-peek__text"
                      : "mari-chat-style-text mt-2 whitespace-pre-wrap break-words text-xs leading-relaxed text-[var(--foreground)]/80"
                  }
                >
                  {parts}
                  {message.content.slice(end)}
                </pre>
              </div>
            );
          })
        : null,
    [data.messages, deferredQuery, search, activeMatch, ovLook, localizeUi],
  );

  const gen = data.generationInfo;
  const fallbackNote = describeGenerationFallback(gen?.fallback);
  // How many tokens the reply took and why it ended: was it cut at Max output tokens or a stop string?
  const replyOutput = gen ? describeReplyOutput(gen) : null;
  const planner = data.gameToolPlanning;
  const params = data.parameters as Record<string, unknown> | null;

  const requestBody = data.requestBody ?? null;
  // Build parameter pills from the sent request body, generationInfo (cached) or assembled parameters. Display-only
  // settings (Show thoughts) are not sent, so they get no pill (QC panel 6 p4-04).
  const paramPills = useMemo(() => {
    const pills: Array<{ label: string; value: string }> = [];
    if (requestBody) {
      // Every setting exactly as the request carried it, under its request key.
      for (const [key, value] of Object.entries(requestBody)) {
        if (REQUEST_BODY_NON_SETTINGS.has(key) || value === undefined) continue;
        const text = typeof value === "string" ? value : JSON.stringify(value);
        pills.push({ label: key, value: text.length > 80 ? `${text.slice(0, 79)}…` : text });
      }
    } else if (gen) {
      if (gen.temperature != null)
        pills.push({
          label: localizeUi("ui.ui.generationparametersfields.temperature"),
          value: String(gen.temperature),
        });
      if (gen.maxTokens != null)
        pills.push({ label: localizeUi("chat.replyCheckup.link.maxTokens"), value: formatNumber(gen.maxTokens) });
      if (gen.reasoningEffort)
        pills.push({
          label: localizeUi("connections.modelPicker.detail.reasoning"),
          value: generationLevelLabel(gen.reasoningEffort, localizeUi),
        });
      if (gen.verbosity)
        pills.push({
          label: localizeUi("ui.ui.generationparametersfields.verbosity"),
          value: generationLevelLabel(gen.verbosity, localizeUi),
        });
      if (gen.serviceTier)
        pills.push({ label: localizeUi("settings.generation.serviceTier.label"), value: gen.serviceTier });
      if (gen.assistantPrefill)
        pills.push({
          label: localizeUi("ui.ui.generationparametersfields.assistantPrefill"),
          value: localizeUi("editor.status.on"),
        });
    } else if (params) {
      if (params.temperature != null)
        pills.push({
          label: localizeUi("ui.ui.generationparametersfields.temperature"),
          value: String(params.temperature),
        });
      if (params.topP != null && params.topP !== 1)
        pills.push({ label: localizeUi("ui.ui.generationparametersfields.topP"), value: String(params.topP) });
      if (params.topK != null && params.topK !== 0)
        pills.push({ label: localizeUi("ui.ui.generationparametersfields.topK"), value: String(params.topK) });
      if (params.minP != null && params.minP !== 0)
        pills.push({ label: localizeUi("ui.ui.generationparametersfields.minP"), value: String(params.minP) });
      if (params.maxTokens != null)
        pills.push({
          label: localizeUi("chat.replyCheckup.link.maxTokens"),
          value: formatNumber(params.maxTokens as number),
        });
      if (params.frequencyPenalty != null && params.frequencyPenalty !== 0)
        pills.push({
          label: localizeUi("ui.import.streport.param.frequencyPenalty"),
          value: String(params.frequencyPenalty),
        });
      if (params.presencePenalty != null && params.presencePenalty !== 0)
        pills.push({
          label: localizeUi("ui.import.streport.param.presencePenalty"),
          value: String(params.presencePenalty),
        });
      if (params.reasoningEffort)
        pills.push({
          label: localizeUi("connections.modelPicker.detail.reasoning"),
          value: generationLevelLabel(String(params.reasoningEffort), localizeUi),
        });
      if (params.verbosity)
        pills.push({
          label: localizeUi("ui.ui.generationparametersfields.verbosity"),
          value: generationLevelLabel(String(params.verbosity), localizeUi),
        });
      if (params.serviceTier)
        pills.push({ label: localizeUi("settings.generation.serviceTier.label"), value: String(params.serviceTier) });
      if (params.assistantPrefill)
        pills.push({
          label: localizeUi("ui.ui.generationparametersfields.assistantPrefill"),
          value: localizeUi("editor.status.on"),
        });
    }
    return pills;
  }, [requestBody, gen, params, localizeUi]);

  const sectionRoleColor = (role: string, label: string) => {
    if (/last.?message/i.test(label) || role === "assistant") return PROMPT_TAG_ACTIVE_CLASS;
    return PROMPT_TAG_CLASS;
  };

  // Copies the messages this viewer shows (the saved request when it is exact), never a rebuild:
  // each message verbatim, in send order, under a "[role]" line.
  const handleCopyPrompt = async () => {
    const text = data.messages.map((message) => `[${message.role}]\n${message.content}`).join("\n\n");
    if (await copyToClipboard(text)) {
      toast.success(localizeUi("ui.chat.peekpromptmodal.promptCopied"));
    } else {
      toast.error(localizeUi("ui.chat.peekpromptmodal.promptCopyFailed"));
    }
  };

  const handleCopyRequest = async () => {
    if (!requestBody) return;
    if (await copyToClipboard(JSON.stringify(requestBody, null, 2))) {
      toast.success(localizeUi("ui.chat.peekpromptmodal.requestCopied"));
    } else {
      toast.error(localizeUi("ui.chat.peekpromptmodal.promptCopyFailed"));
    }
  };

  const toggleCurrentContext = () => {
    if (current) {
      setShowCurrent(!showCurrent);
      return;
    }
    peekCurrent.mutate(
      { chatId: originalData.chatId!, current: true },
      {
        onSuccess: ({ characterId: _characterId, ...next }) => {
          setCurrent({ ...next, chatId: originalData.chatId });
          setShowCurrent(true);
        },
        onError: () => toast.error(localizeUi("ui.chat.peekpromptmodal.currentContextFailed")),
      },
    );
  };

  const handlePanelKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape" && !event.defaultPrevented) {
      event.preventDefault();
      event.stopPropagation();
      onClose();
      return;
    }
    if (
      (event.ctrlKey || event.metaKey) &&
      !event.altKey &&
      (event.key.toLowerCase() === "f" || (event.code === "KeyF" && !/^[a-z]$/i.test(event.key)))
    ) {
      event.preventDefault();
      event.stopPropagation();
      findRef.current?.focus();
      findRef.current?.select();
    }
    if (event.key === "Tab") {
      const controls = Array.from(
        event.currentTarget.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex="0"]',
        ),
      ).filter((control) => control.getClientRects().length > 0);
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === panelRef.current)) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
  };

  if (ovLook) {
    const ovT = (key: string, fallback: string, options?: Record<string, unknown>) =>
      String(localizeUi(key, { defaultValue: fallback, ...options }));
    const kindTotals = { system: 0, character: 0, you: 0 };
    for (const row of peekRows) kindTotals[row.kind] += row.tokens;
    const kindSum = Math.max(1, kindTotals.system + kindTotals.character + kindTotals.you);
    const sourceText = showTest
      ? localizeUi("decisionDebug.testedPrompt")
      : data.exact
        ? ovT("ui.chat.peekpromptmodal.ov.exact", "Exact request")
        : data.source === "live_preview"
          ? ovT("ui.chat.peekpromptmodal.ov.preview", "Live preview")
          : data.source === "raw_messages"
            ? ovT("ui.chat.peekpromptmodal.ov.raw", "Raw messages")
            : ovT("ui.chat.peekpromptmodal.ov.promptPreview", "Prompt preview");
    const sent = gen ? peekSentTokens(gen) : null;
    const sentTokens = sent?.total ?? null;
    // The parts are local estimates; the provider's count also holds what no part shows (QC7 p4-02). Say which is
    // which, and name the rest so the numbers add up.
    const unlistedTokens = peekUnlistedTokens(sentTokens, kindTotals.system + kindTotals.character + kindTotals.you);
    const partsBreakdown = ovT("ui.chat.peekpromptmodal.ov.partsEstimate", "Estimate: {{parts}}", {
      parts: [
        `${peekRoleName("system", ovT)} ~${formatNumber(kindTotals.system)}`,
        `${ovT("ui.chat.peekpromptmodal.ov.characters", "Replies")} ~${formatNumber(kindTotals.character)}`,
        `${peekRoleName("you", ovT)} ~${formatNumber(kindTotals.you)}`,
        ...(unlistedTokens != null
          ? [ovT("ui.chat.peekpromptmodal.ov.otherTokens", "Other ~{{count}}", { count: formatNumber(unlistedTokens) })]
          : []),
      ].join(" · "),
    });
    const partsBreakdownHint =
      unlistedTokens != null
        ? ovT(
            "ui.chat.peekpromptmodal.ov.otherTokensHint",
            "Other is what the provider counted beyond these estimates: message formatting, tools, images and its own tokenizer.",
          )
        : undefined;
    const canShowCurrent = !showTest && originalData.source === "cached" && !!originalData.chatId;
    const jumpTo = (id: string) => {
      setPartsOpen(false);
      const go = () => {
        const el = transcriptRef.current?.querySelector<HTMLElement>(`[data-peek-id="${id}"]`);
        el?.scrollIntoView({ block: "start" });
      };
      if (findQuery) {
        setFindQuery("");
        setSelection({ query: "", index: 0 });
        requestAnimationFrame(() => requestAnimationFrame(go));
      } else go();
    };
    const notices: ReactNode[] = [];
    // Notes about the request itself. On a phone they fold under one line, so the prompt starts near the top.
    const infoNotices: ReactNode[] = [];
    if (canShowCurrent)
      infoNotices.push(
        <p key="current" className="ov-peek__note">
          {localizeUi(
            showCurrent ? "ui.chat.peekpromptmodal.currentContextHint" : "ui.chat.peekpromptmodal.sentRequestHint",
          )}
        </p>,
      );
    if (tested)
      notices.push(
        <p key="tested" className="ov-peek__note">
          <span>{localizeUi(showTest ? "decisionDebug.testedHint" : "decisionDebug.originalHint")}</span>{" "}
          <button type="button" className="ov-peek__link" onClick={() => setShowTest(!showTest)}>
            {localizeUi(showTest ? "decisionDebug.showOriginal" : "decisionDebug.showTest")}
          </button>
        </p>,
      );
    if (data.agentNote)
      infoNotices.push(
        <p key="agent" className="ov-peek__note">
          {localizeUi("ui.chat.peekpromptmodal.note")} {data.agentNote}
        </p>,
      );
    if (fallbackNote)
      infoNotices.push(
        <p key="fallback" className="ov-peek__note">
          {fallbackNote}
        </p>,
      );
    if (gen?.tokensLastRequestInput != null)
      infoNotices.push(
        <p key="last" className="ov-peek__note">
          {localizeUi("ui.chat.peekpromptmodal.lastRequestInput", {
            count: gen.tokensLastRequestInput,
            tokens: formatNumber(gen.tokensLastRequestInput),
          })}
        </p>,
      );
    if ((gen?.requestCount ?? 0) > 1)
      infoNotices.push(
        <p key="multi" className="ov-peek__note">
          {localizeUi("ui.chat.peekpromptmodal.toolRequestUsageHint")}
        </p>,
      );
    if (planner)
      infoNotices.push(
        <p key="planner" className="ov-peek__note">
          {localizeUi("ui.chat.peekpromptmodal.toolPlanner")}: {planner.provider} / {planner.model} ·{" "}
          {planner.usage?.promptTokens != null && planner.usage.completionTokens != null
            ? localizeUi("ui.chat.peekpromptmodal.plannerUsage", {
                count: planner.usage.completionTokens,
                input: formatNumber(planner.usage.promptTokens),
                output: formatNumber(planner.usage.completionTokens),
              })
            : localizeUi("ui.chat.peekpromptmodal.plannerUsageUnavailable")}
        </p>,
      );
    for (const [key, list, text] of [
      [
        "unanswered",
        data.decisions?.unanswered,
        data.decisions
          ? localizeUi(
              data.decisions.decisionModelSet
                ? "ui.chat.peekpromptmodal.decisionsUnanswered"
                : "ui.chat.peekpromptmodal.decisionsNoModel",
              { count: data.decisions.unanswered.length },
            )
          : "",
      ],
      [
        "dropped",
        data.decisions?.dropped,
        localizeUi("ui.chat.peekpromptmodal.decisionsDropped", { count: data.decisions?.dropped?.length ?? 0 }),
      ],
    ] as const) {
      if (list && list.length > 0)
        notices.push(
          <div key={key} role="status" className="ov-peek__note ov-peek__note--warn">
            <p>{text}</p>
            <ul>
              {list.slice(0, 12).map((statement) => (
                <li key={statement}>{statement}</li>
              ))}
            </ul>
          </div>,
        );
    }

    let outlineHistoryShown = false;
    // Phones: quick jumps to the start of the system prompt, the chat history and the last message. They carry no token
    // counts: a jump target's span overlaps the others and mixes roles, so its count disagreed with the one split this
    // view gives (by role, under All parts) and with the parts' own counts.
    const mobileChips: Array<{ key: string; kind: PeekRoleKind; label: string; target: string }> = [];
    if (ovMobile && peekRows.length > 0) {
      const firstSystem = peekRows.find((row) => !row.inHistory);
      const firstHistory = peekRows.find((row) => row.firstInHistory);
      const last = peekRows[peekRows.length - 1]!;
      if (firstSystem)
        mobileChips.push({
          key: "system",
          kind: "system",
          label: peekRoleName("system", ovT),
          target: firstSystem.parts[0]!.id,
        });
      if (firstHistory)
        mobileChips.push({
          key: "history",
          kind: "system",
          label: ovT("ui.chat.peekpromptmodal.ov.chatHistory", "Chat history"),
          target: firstHistory.parts[0]!.id,
        });
      if (last !== firstSystem && last !== firstHistory)
        mobileChips.push({
          key: "last",
          kind: last.kind,
          label: ovT("ui.chat.peekpromptmodal.ov.last", "Last"),
          target: last.parts[0]!.id,
        });
    }
    return (
      <div
        data-chat-floating-panel
        className="ov-peek-backdrop fixed inset-0 z-[100] flex items-center justify-center"
        {...backdropDismiss}
      >
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          className="ov-peek mari-chat-style-surface mari-chat-action-panel"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={handlePanelKeyDown}
        >
          <header className="ov-peek__head">
            <h3 id={titleId} className="ov-peek__title">
              {localizeUi("ui.chat.peekpromptmodal.title")}
            </h3>
            <span className="ov-peek__meta">
              <span>{sourceText}</span>
              {gen?.model ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="ov-peek__model">
                    {gen.accountName || gen.provider ? (
                      <span className="ov-peek__dim">{gen.accountName || gen.provider} / </span>
                    ) : null}
                    {gen.model}
                  </span>
                </>
              ) : null}
              <span aria-hidden="true">·</span>
              {/* The provider's count for the request, beside the parts' estimate below (they can differ). */}
              <span
                title={
                  sentTokens != null
                    ? ovT(
                        "ui.chat.peekpromptmodal.ov.tokensSentHint",
                        "Counted by the provider. The parts below are estimates, so their sum can differ.",
                      )
                    : undefined
                }
              >
                {sent && sent.cached > 0
                  ? localizeUi("ui.chat.peekpromptmodal.ov.tokensSentCached", {
                      count: formatNumber(sent.total),
                      fresh: formatNumber(sent.total - sent.cached),
                      cached: formatNumber(sent.cached),
                    })
                  : sentTokens != null
                    ? ovT("ui.chat.peekpromptmodal.ov.tokensSent", "{{count}} tokens sent (provider count)", {
                        count: formatNumber(sentTokens),
                      })
                    : ovT("ui.chat.peekpromptmodal.ov.tokensEst", "~{{count}} tokens (estimate)", {
                        count: formatNumber(totalTokens),
                      })}
              </span>
              {replyOutput ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="ov-peek__reply-output" title={replyOutput}>
                    {replyOutput}
                  </span>
                </>
              ) : null}
            </span>
            <label className="ov-peek__find">
              <Search aria-hidden="true" size="0.8125rem" />
              <input
                ref={findRef}
                type="search"
                value={findQuery}
                placeholder={ovT("ui.chat.peekpromptmodal.ov.find", "Find in prompt")}
                onChange={(event) => {
                  setFindQuery(event.target.value);
                  setSelection({ query: event.target.value, index: 0 });
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    moveMatch(event.shiftKey ? -1 : 1);
                  }
                }}
                aria-label={localizeUi("ui.chat.peekpromptmodal.find.input")}
              />
              {deferredQuery ? (
                <>
                  <span role="status" className="ov-peek__count">
                    {search.count
                      ? localizeUi("ui.chat.roleplaysetupwizard.value1Value2", {
                          value1: activeMatch + 1,
                          value2: search.count,
                        })
                      : localizeUi("ui.chat.peekpromptmodal.find.noMatches")}
                  </span>
                  {[
                    { direction: -1, label: "ui.chat.peekpromptmodal.find.previous", Icon: ArrowUp },
                    { direction: 1, label: "ui.chat.peekpromptmodal.find.next", Icon: ArrowDown },
                  ].map(({ direction, label, Icon }) => (
                    <button
                      key={direction}
                      type="button"
                      disabled={!search.count || findQuery !== deferredQuery}
                      onClick={() => moveMatch(direction)}
                      aria-label={localizeUi(label)}
                      title={localizeUi(label)}
                      className="ov-peek__iconbtn ov-peek__iconbtn--small"
                    >
                      <Icon aria-hidden="true" size="0.8125rem" />
                    </button>
                  ))}
                </>
              ) : null}
            </label>
            {canShowCurrent ? (
              <button
                type="button"
                className="ov-peek__btn"
                disabled={peekCurrent.isPending}
                onClick={toggleCurrentContext}
              >
                {localizeUi(
                  showCurrent
                    ? "ui.chat.peekpromptmodal.showSentRequest"
                    : "ui.chat.peekpromptmodal.showCurrentContext",
                )}
              </button>
            ) : null}
            {requestBody ? (
              <button
                type="button"
                onClick={() => void handleCopyRequest()}
                className="ov-peek__iconbtn"
                title={localizeUi("ui.chat.peekpromptmodal.copyRequest")}
                aria-label={localizeUi("ui.chat.peekpromptmodal.copyRequest")}
              >
                <Braces size="0.875rem" />
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => void handleCopyPrompt()}
              className="ov-peek__iconbtn"
              title={localizeUi("ui.chat.peekpromptmodal.copyPromptHint")}
              aria-label={localizeUi("ui.chat.peekpromptmodal.copyPrompt")}
            >
              <Copy size="0.875rem" />
            </button>
            {/* The AIO for this chat, where its parts can be edited (QC panel 4 #34: on touch it is otherwise only in
                the tab switcher and search). */}
            {originalData.chatId ? (
              <button
                type="button"
                onClick={() => {
                  requestPromptViewerChat(originalData.chatId!);
                  onClose();
                  const overhaul = useOverhaulStore.getState();
                  if (overhaul.allTabsOpen) overhaul.setAllTabsOpen(false);
                  overhaul.openPromptViewer();
                }}
                className="ov-peek__iconbtn"
                title={localizeUi("ui.chat.peekpromptmodal.openInAio")}
                aria-label={localizeUi("ui.chat.peekpromptmodal.openInAio")}
              >
                <PancakeIcon size={14} />
              </button>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              className="ov-peek__iconbtn"
              aria-label={localizeUi("ui.chat.peekpromptmodal.closeAssembledPrompt")}
            >
              <X size="0.875rem" />
            </button>
          </header>
          {/* Phones and tablets: the outline footer is inside the "All parts" sheet, so the request's settings line
              sits under the header instead, always in view (QC panel 4, #5). */}
          {ovMobile && paramPills.length > 0 ? (
            <p className="ov-peek__params" data-peek-params="">
              {paramPills.map((pill) => `${pill.label} ${pill.value}`).join(" · ")}
            </p>
          ) : null}
          {ovMobile ? (
            <nav className="ov-peek__chips" aria-label={ovT("ui.chat.peekpromptmodal.ov.jump", "Jump to a part")}>
              <button type="button" className="ov-peek__chip ov-peek__chip--all" onClick={() => setPartsOpen(true)}>
                <List aria-hidden="true" size="0.875rem" />
                {ovT("ui.chat.peekpromptmodal.ov.allParts", "All parts")}
              </button>
              {mobileChips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  className={`ov-peek__chip ov-peek__item--${chip.kind}`}
                  onClick={() => jumpTo(chip.target)}
                >
                  <span className="ov-peek__mark" aria-hidden="true" />
                  {chip.label}
                </button>
              ))}
            </nav>
          ) : null}
          <div className="ov-peek__main">
            {ovMobile && partsOpen ? (
              <div className="ov-peek__parts-scrim" aria-hidden="true" onClick={() => setPartsOpen(false)} />
            ) : null}
            <nav
              className="ov-peek__outline"
              data-open={ovMobile ? (partsOpen ? "true" : "false") : undefined}
              aria-label={ovT("ui.chat.peekpromptmodal.ov.outline", "Prompt outline")}
            >
              {ovMobile ? (
                <div className="ov-peek__parts-head">
                  <span>{ovT("ui.chat.peekpromptmodal.ov.sendOrder", "In send order")}</span>
                  <button
                    type="button"
                    className="ov-peek__iconbtn"
                    onClick={() => setPartsOpen(false)}
                    aria-label={ovT("ui.chat.peekpromptmodal.ov.closeParts", "Close parts")}
                  >
                    <X size="1.125rem" />
                  </button>
                </div>
              ) : null}
              <div className="ov-peek__outline-list">
                <p className="ov-peek__group">{ovT("ui.chat.peekpromptmodal.ov.sendOrder", "In send order")}</p>
                {peekRows.flatMap((row) => {
                  const items: ReactNode[] = [];
                  if (row.firstInHistory && !outlineHistoryShown) {
                    outlineHistoryShown = true;
                    items.push(
                      <p key={`${row.id}-h`} className="ov-peek__group">
                        {ovT("ui.chat.peekpromptmodal.ov.chatHistory", "Chat history")}
                      </p>,
                    );
                  }
                  for (const part of row.parts) {
                    const name =
                      part.injected ?? (row.kind === "system" ? prettifyTag(part.label) : peekPreview(part.content));
                    items.push(
                      <button
                        key={part.id}
                        type="button"
                        className={`ov-peek__item ov-peek__item--${row.kind}`}
                        onClick={() => jumpTo(part.id)}
                        title={name}
                      >
                        <span className="ov-peek__mark" aria-hidden="true" />
                        <span className="ov-peek__item-name">{name}</span>
                        <span className="ov-peek__item-tok">{formatNumber(part.tokens)}</span>
                      </button>,
                    );
                  }
                  return items;
                })}
              </div>
              <div className="ov-peek__outline-foot">
                <div className="ov-peek__bar" aria-hidden="true">
                  <span className="ov-peek__bar--system" style={{ width: `${(kindTotals.system / kindSum) * 100}%` }} />
                  <span
                    className="ov-peek__bar--character"
                    style={{ width: `${(kindTotals.character / kindSum) * 100}%` }}
                  />
                  <span className="ov-peek__bar--you" style={{ width: `${(kindTotals.you / kindSum) * 100}%` }} />
                </div>
                <p title={partsBreakdownHint}>{partsBreakdown}</p>
                {!ovMobile && paramPills.length > 0 ? (
                  <p>{paramPills.map((pill) => `${pill.label} ${pill.value}`).join(" · ")}</p>
                ) : null}
                {originalData.chatId ? (
                  <button
                    type="button"
                    className="ov-peek__link"
                    aria-expanded={showDiag}
                    onClick={() => setShowDiag(!showDiag)}
                  >
                    {ovT("ui.chat.peekpromptmodal.ov.diagnostics", "Decision diagnostics")}
                    <ChevronDown size="0.75rem" className={showDiag ? "rotate-180" : undefined} />
                  </button>
                ) : null}
              </div>
            </nav>
            <div ref={transcriptRef} className="ov-peek__transcript">
              {!showTest && !showCurrent && originalData.checkup && originalData.checkup.findings.length > 0 ? (
                <div className="ov-peek__note mari-reply-checkup" data-peek-checkup>
                  <p className="ov-peek__strong">{localizeUi("chat.replyCheckup.peekTitle", "Reply checkup")}</p>
                  <ReplyCheckupFacts findings={originalData.checkup.findings} onLink={originalData.checkup.onLink} />
                </div>
              ) : null}
              {originalData.chatId ? (
                <div className="ov-peek__diag" hidden={!showDiag}>
                  <DecisionDebugPanel
                    key={`${originalData.chatId}:${originalData.characterId ?? ""}`}
                    chatId={originalData.chatId}
                    characterId={originalData.characterId}
                    onPreview={(preview) => {
                      setTested(preview);
                      setShowTest(preview !== null);
                      if (preview) setShowCurrent(false);
                    }}
                  />
                </div>
              ) : null}
              {ovMobile && infoNotices.length > 0 ? (
                <details className="ov-peek__notes">
                  <summary className="ov-peek__note">
                    {localizeUi("ui.chat.peekpromptmodal.aboutRequest", { count: infoNotices.length })}
                  </summary>
                  {infoNotices}
                </details>
              ) : (
                infoNotices
              )}
              {notices}
              {deferredQuery ? (
                <>
                  <p className="ov-peek__note">{localizeUi("ui.chat.peekpromptmodal.find.fullPrompt")}</p>
                  {searchContent}
                </>
              ) : (
                peekRows.map((row) => (
                  <div
                    key={row.id}
                    className={`ov-peek__row ov-peek__row--${row.kind}`}
                    data-peek-id={row.parts[0]!.id}
                  >
                    {row.firstInHistory ? (
                      <div className="ov-peek__divider">
                        {ovT("ui.chat.peekpromptmodal.ov.chatHistory", "Chat history")}
                      </div>
                    ) : null}
                    <div className="ov-peek__rowhead">
                      <span className="ov-peek__mark" aria-hidden="true" />
                      <span className="ov-peek__who">{peekRoleName(row.kind, ovT)}</span>
                      <span className="ov-peek__dim">
                        {row.parts.length > 1
                          ? localizeUi("ui.chat.peekpromptmodal.value1", {
                              value1: ovT("ui.chat.peekpromptmodal.ov.parts", "{{count}} parts", {
                                count: row.parts.length,
                              }),
                            })
                          : row.kind === "system"
                            ? localizeUi("ui.chat.peekpromptmodal.value1", { value1: prettifyTag(row.parts[0]!.label) })
                            : ""}
                        ~{formatNumber(row.tokens)}
                      </span>
                    </div>
                    {row.parts.map((part, index) => (
                      <Fragment key={part.id}>
                        {part.injected ? (
                          <p className="ov-peek__inject" data-peek-id={index > 0 ? part.id : undefined}>
                            {part.injected}
                          </p>
                        ) : null}
                        <pre
                          data-peek-id={index > 0 && !part.injected ? part.id : undefined}
                          className={cn("ov-peek__text", part.injected && "ov-peek__text--injected")}
                        >
                          {row.parts.length > 1 && row.kind === "system" ? (
                            <span className="ov-peek__tag">&lt;{part.label}&gt; </span>
                          ) : null}
                          {part.content}
                        </pre>
                      </Fragment>
                    ))}
                  </div>
                ))
              )}
            </div>
          </div>
          {ovMobile ? (
            <div className="ov-peek__mfoot">
              <div className="ov-peek__bar" aria-hidden="true">
                <span className="ov-peek__bar--system" style={{ width: `${(kindTotals.system / kindSum) * 100}%` }} />
                <span
                  className="ov-peek__bar--character"
                  style={{ width: `${(kindTotals.character / kindSum) * 100}%` }}
                />
                <span className="ov-peek__bar--you" style={{ width: `${(kindTotals.you / kindSum) * 100}%` }} />
              </div>
              <p title={partsBreakdownHint}>{partsBreakdown}</p>
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div
      data-chat-floating-panel
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 max-md:pt-[env(safe-area-inset-top)]"
      {...backdropDismiss}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cn(
          NEUTRAL_PANEL_SHELL,
          "mari-chat-style-surface mari-chat-action-panel mx-4 flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden",
        )}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handlePanelKeyDown}
      >
        {/* A phone toast ("Prompt copied.") sits below this, the Find and the checkup rows (lib/phone-toast-top). */}
        <div
          data-phone-toast-header
          className={cn(NEUTRAL_PANEL_HEADER, "shrink-0 flex items-center justify-between gap-3 px-5 py-3")}
        >
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h3 id={titleId} className={cn(NEUTRAL_PANEL_TITLE, "shrink-0 text-sm")}>
              {localizeUi("ui.chat.peekpromptmodal.title")}
            </h3>
            <span
              className={cn(
                "shrink-0 rounded-md border px-2 py-0.5 text-[0.5625rem] font-bold uppercase tracking-wider",
                sourceBadgeClass(data),
              )}
            >
              {showTest ? localizeUi("decisionDebug.testedPrompt") : sourceLabel(data)}
            </span>
            <span className="min-w-0 text-[0.625rem] text-[var(--muted-foreground)]">
              {localizeUi("ui.chat.peekpromptmodal.sectionCount", { count: sections.length })} ·{" "}
              {localizeUi("ui.tokens.estimate", { count: totalTokens, tokens: formatNumber(totalTokens) })}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {requestBody ? (
              <button
                type="button"
                onClick={() => void handleCopyRequest()}
                className="mari-chat-style-control mari-chrome-control mari-chrome-control--small p-1.5"
                title={localizeUi("ui.chat.peekpromptmodal.copyRequest")}
                aria-label={localizeUi("ui.chat.peekpromptmodal.copyRequest")}
              >
                <Braces size="1rem" />
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => void handleCopyPrompt()}
              className="mari-chat-style-control mari-chrome-control mari-chrome-control--small p-1.5"
              title={localizeUi("ui.chat.peekpromptmodal.copyPromptHint")}
              aria-label={localizeUi("ui.chat.peekpromptmodal.copyPrompt")}
            >
              <Copy size="1rem" />
            </button>
            <Button
              onClick={onClose}
              size="small"
              className="mari-chat-style-control p-1.5"
              aria-label={localizeUi("ui.chat.peekpromptmodal.closeAssembledPrompt")}
            >
              <X size="1rem" />
            </Button>
          </div>
        </div>
        <div data-phone-toast-header className={cn(NEUTRAL_PANEL_HEADER, "shrink-0 px-4 py-2")}>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex min-w-0 flex-1 basis-48 items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--background)] px-3 focus-within:ring-2 focus-within:ring-[var(--primary)]">
              <Search aria-hidden="true" size="0.875rem" className="shrink-0 text-[var(--muted-foreground)]" />
              <span className="text-xs font-medium">{localizeUi("ui.chat.peekpromptmodal.find.label")}</span>
              <input
                ref={findRef}
                type="search"
                value={findQuery}
                onChange={(event) => {
                  setFindQuery(event.target.value);
                  setSelection({ query: event.target.value, index: 0 });
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    moveMatch(event.shiftKey ? -1 : 1);
                  }
                }}
                aria-label={localizeUi("ui.chat.peekpromptmodal.find.input")}
                className="min-h-10 min-w-0 flex-1 bg-transparent text-xs text-[var(--foreground)] outline-none"
              />
            </label>
            <div className="ml-auto flex items-center gap-1">
              <span role="status" className="px-1 text-xs tabular-nums text-[var(--muted-foreground)]">
                {deferredQuery
                  ? search.count
                    ? localizeUi("ui.chat.peekpromptmodal.find.count", {
                        current: activeMatch + 1,
                        count: search.count,
                      })
                    : localizeUi("ui.chat.peekpromptmodal.find.noMatches")
                  : null}
              </span>
              {[
                { direction: -1, label: "ui.chat.peekpromptmodal.find.previous", Icon: ArrowUp },
                { direction: 1, label: "ui.chat.peekpromptmodal.find.next", Icon: ArrowDown },
              ].map(({ direction, label, Icon }) => (
                <button
                  key={direction}
                  type="button"
                  disabled={!search.count || findQuery !== deferredQuery}
                  onClick={() => moveMatch(direction)}
                  aria-label={localizeUi(label)}
                  title={localizeUi(label)}
                  className="mari-chat-style-control mari-chrome-control flex min-h-10 min-w-10 items-center justify-center disabled:opacity-40"
                >
                  <Icon aria-hidden="true" size="1rem" />
                </button>
              ))}
            </div>
          </div>
          {deferredQuery && (
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">
              {localizeUi("ui.chat.peekpromptmodal.find.fullPrompt")}
            </p>
          )}
        </div>
        {!showTest && !showCurrent && originalData.checkup && originalData.checkup.findings.length > 0 && (
          <div
            className={cn(NEUTRAL_PANEL_HEADER, "mari-reply-checkup shrink-0 px-5 pb-3")}
            data-peek-checkup
            data-phone-toast-header
          >
            <p className="mb-1 font-medium text-[var(--foreground)]">
              {localizeUi("chat.replyCheckup.peekTitle", "Reply checkup")}
            </p>
            <ReplyCheckupFacts findings={originalData.checkup.findings} onLink={originalData.checkup.onLink} />
          </div>
        )}
        <div className={cn(NEUTRAL_PANEL_SCROLL_AREA, "min-h-0 flex-1 overflow-y-auto p-4 space-y-2")}>
          {originalData.chatId && (
            <DecisionDebugPanel
              key={`${originalData.chatId}:${originalData.characterId ?? ""}`}
              chatId={originalData.chatId}
              characterId={originalData.characterId}
              onPreview={(preview) => {
                setTested(preview);
                setShowTest(preview !== null);
                // "Show original prompt" then returns to the sent request its hint names.
                if (preview) setShowCurrent(false);
              }}
            />
          )}
          {tested && (
            <div className="flex flex-col items-start gap-2 py-2 text-xs sm:flex-row sm:items-center">
              <p className="flex-1 text-[var(--muted-foreground)]">
                {localizeUi(showTest ? "decisionDebug.testedHint" : "decisionDebug.originalHint")}
              </p>
              <button
                type="button"
                className="mari-chat-style-control mari-chrome-control min-h-10 px-3"
                onClick={() => setShowTest(!showTest)}
              >
                {localizeUi(showTest ? "decisionDebug.showOriginal" : "decisionDebug.showTest")}
              </button>
            </div>
          )}
          {!showTest && originalData.source === "cached" && originalData.chatId && (
            <div className="flex flex-col items-start gap-2 py-2 text-xs sm:flex-row sm:items-center">
              <p className="flex-1 text-[var(--muted-foreground)]">
                {localizeUi(
                  showCurrent
                    ? "ui.chat.peekpromptmodal.currentContextHint"
                    : "ui.chat.peekpromptmodal.sentRequestHint",
                )}
              </p>
              <button
                type="button"
                className="mari-chat-style-control mari-chrome-control min-h-10 px-3"
                disabled={peekCurrent.isPending}
                onClick={toggleCurrentContext}
              >
                {localizeUi(
                  showCurrent
                    ? "ui.chat.peekpromptmodal.showSentRequest"
                    : "ui.chat.peekpromptmodal.showCurrentContext",
                )}
              </button>
            </div>
          )}
          {/* A preview never asks the Decision model, so a decision branch it could not
              answer is shown as "no". Saying so keeps a preview from being read as final. */}
          {data.decisions && data.decisions.unanswered.length > 0 && (
            <div
              role="status"
              className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-[0.6875rem] text-[var(--foreground)]"
            >
              <p>
                {localizeUi(
                  data.decisions.decisionModelSet
                    ? "ui.chat.peekpromptmodal.decisionsUnanswered"
                    : "ui.chat.peekpromptmodal.decisionsNoModel",
                  { count: data.decisions.unanswered.length },
                )}
              </p>
              <ul className="mt-1 list-disc pl-4 text-[var(--muted-foreground)]">
                {data.decisions.unanswered.slice(0, 12).map((statement) => (
                  <li key={statement}>{statement}</li>
                ))}
              </ul>
            </div>
          )}
          {/* Statements past Decision statements per turn are never asked, so they read as
              no every turn. Listing them shows an author what the limit costs. */}
          {data.decisions?.dropped && data.decisions.dropped.length > 0 && (
            <div
              role="status"
              className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-[0.6875rem] text-[var(--foreground)]"
            >
              <p>{localizeUi("ui.chat.peekpromptmodal.decisionsDropped", { count: data.decisions.dropped.length })}</p>
              <ul className="mt-1 list-disc pl-4 text-[var(--muted-foreground)]">
                {data.decisions.dropped.slice(0, 12).map((statement) => (
                  <li key={statement}>{statement}</li>
                ))}
              </ul>
            </div>
          )}
          {/* Generation info panel */}
          {(gen || planner || paramPills.length > 0) && (
            <div className="rounded-lg border border-[var(--border)] bg-[var(--secondary)]/30 px-4 py-3 space-y-2">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.6875rem]">
                {gen?.model && (
                  <span className="font-medium text-[var(--foreground)]">
                    {gen.accountName || gen.provider ? (
                      <span className="text-[var(--muted-foreground)] font-normal">
                        {gen.accountName || gen.provider} /{" "}
                      </span>
                    ) : null}
                    {gen.model}
                  </span>
                )}
                <span className="text-[var(--muted-foreground)]">
                  {localizeUi("ui.chat.peekpromptmodal.estimatedTokens", {
                    count: totalTokens,
                    tokens: formatNumber(totalTokens),
                  })}
                  {gen?.tokensPrompt != null && (
                    <>
                      {" "}
                      ·{" "}
                      {localizeUi("ui.chat.peekpromptmodal.reportedTokens", {
                        count: gen.tokensPrompt,
                        tokens: formatNumber(gen.tokensPrompt),
                      })}
                      {gen.requestCount != null &&
                        gen.requestCount > 1 &&
                        ` · ${localizeUi("chat.trackers.backfill.requests", { count: gen.requestCount, value: formatNumber(gen.requestCount) })}`}
                    </>
                  )}
                  {(gen?.tokensCachedPrompt ?? 0) > 0 && (
                    <>
                      {" "}
                      ·{" "}
                      {localizeUi("ui.chat.peekpromptmodal.cachedTokens", {
                        count: gen?.tokensCachedPrompt ?? 0,
                        tokens: formatNumber(gen?.tokensCachedPrompt ?? 0),
                      })}
                    </>
                  )}
                  {(gen?.tokensCacheWritePrompt ?? 0) > 0 && (
                    <>
                      {" "}
                      ·{" "}
                      {localizeUi("ui.chat.peekpromptmodal.cacheWriteTokens", {
                        count: gen?.tokensCacheWritePrompt ?? 0,
                        tokens: formatNumber(gen?.tokensCacheWritePrompt ?? 0),
                      })}
                    </>
                  )}
                </span>
              </div>
              {replyOutput && <p className="text-[0.6875rem] text-[var(--muted-foreground)]">{replyOutput}</p>}
              {fallbackNote && <p className="text-[0.6875rem] text-[var(--muted-foreground)]">{fallbackNote}</p>}
              {gen?.tokensLastRequestInput != null && (
                <p className="text-[0.6875rem] text-[var(--muted-foreground)]">
                  {localizeUi("ui.chat.peekpromptmodal.lastRequestInput", {
                    count: gen.tokensLastRequestInput,
                    tokens: formatNumber(gen.tokensLastRequestInput),
                  })}
                </p>
              )}
              {(gen?.requestCount ?? 0) > 1 && (
                <p className="text-[0.6875rem] text-[var(--muted-foreground)]">
                  {localizeUi("ui.chat.peekpromptmodal.toolRequestUsageHint")}
                </p>
              )}
              {planner && (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.6875rem] text-[var(--muted-foreground)]">
                  <span>
                    {localizeUi("ui.chat.peekpromptmodal.toolPlanner")}: {planner.provider} / {planner.model}
                  </span>
                  <span>
                    {planner.usage?.promptTokens != null && planner.usage.completionTokens != null
                      ? localizeUi("ui.chat.peekpromptmodal.plannerUsage", {
                          count: planner.usage.completionTokens,
                          input: formatNumber(planner.usage.promptTokens),
                          output: formatNumber(planner.usage.completionTokens),
                        })
                      : localizeUi("ui.chat.peekpromptmodal.plannerUsageUnavailable")}
                  </span>
                </div>
              )}
              {paramPills.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {paramPills.map((p) => (
                    <span
                      key={p.label}
                      className="inline-flex items-center gap-1 rounded-md bg-[var(--accent)]/50 px-2 py-0.5 text-[0.625rem]"
                    >
                      <span className="text-[var(--muted-foreground)]">{p.label}</span>
                      <span className="font-medium text-[var(--foreground)]">{p.value}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
          {data.agentNote && (
            <div className="rounded-lg border border-[var(--marinara-chat-chrome-button-border)] bg-[var(--marinara-chat-chrome-highlight-bg)] px-3 py-2 text-[0.6875rem] text-[var(--marinara-chat-chrome-panel-text)]">
              {localizeUi("ui.chat.peekpromptmodal.note")} {data.agentNote}
            </div>
          )}
          {deferredQuery
            ? searchContent
            : sections.map((s, i) =>
                s.kind === "chat-history" ? (
                  <ChatHistorySection
                    key={i}
                    entries={s.entries}
                    rawContent={s.rawContent}
                    providerBlocks={data.exact}
                  />
                ) : (
                  <CollapsibleBlock
                    key={i}
                    label={s.label}
                    content={s.content}
                    defaultOpen={false}
                    roleColor={sectionRoleColor(s.role, s.injected ? s.role : s.label)}
                    plainLabel={!!s.injected}
                  />
                ),
              )}
        </div>
      </div>
    </div>
  );
}
