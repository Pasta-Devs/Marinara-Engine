import { api } from "./api-client";
import { useChatStore } from "../stores/chat.store";
import { useUIStore } from "../stores/ui.store";
import { impersonateResultsGoToDraft } from "../stores/impersonate-draft.store";
import { useConversationGamesStore } from "../stores/conversation-games.store";
import { useGalleryStore } from "../stores/gallery.store";
import { toast } from "sonner";
import { startSceneWithPromptPreferences } from "./scene-generation";
import { isMessageHidden } from "./message-visibility";
import { isMessageHiddenFromUser } from "./chat-message-visibility";
import { requestChatDeleteMessages, requestChatRegenerate } from "./chat-floating-ui-events";
import { readChatMetadata } from "./chat-wizard-defaults";
import type { Attachment } from "../components/chat/composer/composer-attachments";
import { toPersistedAttachments } from "../components/chat/composer/composer-send";
import { parseSelfieCommandArgs, SELFIE_WITH_MAX, type ConversationSelfieRequest } from "./selfie-command-args";
import { rollWithPersonalExtensionDiceFormats } from "./personal-extension-dice-formats";
import {
  SUPPORTED_MACROS,
  buildGuidedGenerationInstructionMessage,
  buildNarratorInstructionMessage,
  getAgentPromptTemplateOptions,
  isWithinDiceLimits,
  mergeBuiltInAgentSettings,
  normalizeTextForMatch,
  formatKeptRolls,
  parseDicePool,
  rollParsedDice,
  type Chat,
  type MessageReply,
  type ParsedDiceNotation,
  escapeRegExp,
} from "@marinara-engine/shared";

export interface SlashCommand {
  name: string;
  aliases?: string[];
  description: string;
  usage: string;
  /** Capability package that must be active before this command is advertised or executed. */
  requiredCapabilityId?: string;
  /** Chat surfaces where this command is relevant. */
  modes?: Array<"conversation" | "roleplay">;
  /** If true, command is executed locally and doesn't send to the LLM */
  local?: boolean;
  /** Leaves the files attached in the composer where they are (`/photo` adds its picture to them). */
  keepsAttachments?: boolean;
  /**
   * Run from a menu form, it still takes the files attached in the box and the reply target, as typing it does
   * (Speak as runs `/as`). Other menu rows leave the box alone.
   */
  takesComposerFiles?: boolean;
  /** Execute the command. Returns a string result, or null if it dispatches an action elsewhere. */
  execute: (args: string, ctx: SlashCommandContext) => Promise<SlashCommandResult>;
}

/** PATCH /chats/:id/messages/bulk-hidden names the Roleplays whose "Text from" cards it rewrote. */
type BulkHiddenResult = { syncedStoryChatIds?: string[] };

export interface SlashCommandContext {
  chatId: string;
  mode?: "conversation" | "roleplay";
  /** Trigger an LLM generation (with optional user message) */
  generate: (params: {
    chatId: string;
    connectionId: string | null;
    userMessage?: string;
    generationGuide?: string;
    generationGuideSource?: "narrator" | "guide" | "game_start";
    continueMessageId?: string;
    mentionedCharacterNames?: string[];
    forCharacterId?: string;
    impersonate?: boolean;
    attachments?: { type: string; data: string }[];
    impersonatePresetId?: string;
    impersonateConnectionId?: string;
    impersonateBlockAgents?: boolean;
    impersonatePublicFaces?: boolean;
    impersonatePromptTemplate?: string;
  }) => Promise<boolean | void>;
  /**
   * Writes an impersonate into the message box as a draft instead of posting it. Absent where drafts are not
   * offered; the command then posts.
   */
  impersonateDraft?: (direction: string) => Promise<boolean> | boolean;
  /** Roleplay: texts a character from the story (/dm, #10937) and asks for their reply. Absent elsewhere. */
  sendPersonaDm?: (input: {
    characterId?: string;
    message: string;
    private: boolean;
  }) => Promise<{ outOfCharacter?: boolean } | void>;
  /** Insert a message directly into the chat (no LLM) */
  createMessage: (data: {
    role: string;
    content: string;
    characterId?: string | null;
    extra?: Record<string, unknown>;
    /** Takes the composer's files and reply target, as a user message always does (`/as` posting as a character). */
    fromComposer?: boolean;
  }) => void | Promise<void>;
  /** Prepare typed text as a normal send would store it: user-input regex, input translation and macros. */
  prepareUserMessage: (text: string) => Promise<string>;
  /** Whether the composer had files attached, which a posted user message carries (/send, and /as). */
  hasComposerAttachments?: boolean;
  /** Refresh this chat after a command changed it, and the messages of linked chats the change rewrote. */
  invalidate: (linkedChatIds?: readonly string[]) => void;
  /** Invalidate the character detail cache after character-owned changes. */
  invalidateCharacter?: (characterId: string) => void;
  /** Clears a command's feedback note if it still shows this text, such as a reminder's once it fires. */
  dismissFeedback?: (feedback: string) => void;
  /** Character names in the current chat */
  characterNames: string[];
  /** Characters available in the current roleplay scene */
  characters?: Array<{ id: string; name: string }>;
  /** Manual individual group replies need a target character instead of an auto-selected responder. */
  requiresManualGuideTarget?: boolean;
  /** Clears a pending smart-response badge for a character after an explicit targeted command. */
  removeQueuedResponse?: (characterId: string) => void;
  /** Latest assistant message, used when /continue appends to an unfinished reply */
  latestAssistantMessageId?: string | null;
  /** Role of the last message in the chat. /continue only appends to a trailing
   *  assistant reply; otherwise it generates a fresh response. */
  lastMessageRole?: string | null;
  /** Apply a manual sprite expression override */
  setSpriteExpression?: (characterId: string, expression: string) => void | Promise<void>;
  /**
   * Trigger the same image illustration action exposed in the chat Gallery. With a prompt template id, that
   * Illustrator option writes the prompt for this call and the prompt is its scene guidance. With character names,
   * the writer depicts only those people.
   */
  illustrate?: (
    prompt?: string,
    messageRange?: [string, string],
    promptTemplateId?: string,
    characterNames?: string[],
  ) => void | Promise<void>;
  /** Open the prompt preview for the chat, as typing `{{prompt}}` does. */
  peekPrompt?: () => void;
  /** Make one in-world HTML artifact on the latest reply. */
  html?: (prompt: string) => void | Promise<void>;
  /** Open the Generate a picture form, with what `/photo` was given as its description. */
  picture?: (description: string) => void;
  /** Trigger the same Conversation selfie action exposed in the chat Gallery, for a character or the user. */
  selfie?: (request?: ConversationSelfieRequest) => void | Promise<void>;
  /** The user in this chat (the persona, or the character played as the user); null when the chat has none. */
  persona?: { name: string } | null;
  /** Have a Conversation character send a video message, as the chat Gallery's Video button does. */
  video?: (characterId?: string) => void | Promise<void>;
  /** Roleplay /video: a clip of the latest reply, or of the description. */
  roleplayVideo?: (description?: string) => void | Promise<void>;
  /** Active downloadable capability packages available to this composer. */
  availableCapabilityIds?: ReadonlySet<string>;
  /** Installed Conversation games that contribute manual slash launchers. */
  conversationGames?: readonly ConversationGameSlashContribution[];
}

/**
 * A typed command runs after the composer is cleared. The user message it posts (/send), or a message marked
 * `fromComposer` (/as), takes the composer's attachments and reply target with it, as Send does. Other messages are
 * unchanged.
 */
export function withComposerReplyAndAttachments(
  ctx: SlashCommandContext,
  composer: {
    replyTo?: MessageReply | null;
    attachments: readonly Attachment[];
  },
): SlashCommandContext {
  const { replyTo } = composer;
  const attachments = toPersistedAttachments(composer.attachments);
  return {
    ...ctx,
    hasComposerAttachments: attachments.length > 0,
    createMessage: async ({ fromComposer, ...data }) => {
      if (data.role !== "user" && !fromComposer) return ctx.createMessage(data);
      // A reply picked while the command was preparing its text stays for the next message.
      if (replyTo && useChatStore.getState().replyDrafts.get(ctx.chatId) === replyTo) {
        useChatStore.getState().setReplyDraft(ctx.chatId, null);
      }
      try {
        await ctx.createMessage({
          ...data,
          extra: { ...data.extra, ...(replyTo ? { replyTo } : {}), ...(attachments.length ? { attachments } : {}) },
        });
      } catch (error) {
        if (replyTo && !useChatStore.getState().replyDrafts.has(ctx.chatId)) {
          useChatStore.getState().setReplyDraft(ctx.chatId, replyTo);
        }
        throw error;
      }
    },
  };
}

export interface ConversationGameSlashContribution {
  packageId: string;
  packageName: string;
  command: string;
  aliases: readonly string[];
}

export interface SlashCommandAvailability {
  mode?: "conversation" | "roleplay";
  availableCapabilityIds?: ReadonlySet<string>;
  conversationGames?: readonly ConversationGameSlashContribution[];
}

function isSlashCommandAvailable(command: SlashCommand, availability: SlashCommandAvailability = {}): boolean {
  if (command.requiredCapabilityId && availability.availableCapabilityIds) {
    if (!availability.availableCapabilityIds.has(command.requiredCapabilityId)) return false;
  }
  if (command.modes && availability.mode && !command.modes.includes(availability.mode)) return false;
  return true;
}

function quoteCommandArgument(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (!/[\s"\\]/u.test(trimmed)) return trimmed;
  return `"${trimmed.replace(/["\\]/g, "\\$&")}"`;
}

function formatAvailableCharacterList(characters: Array<{ name: string }>): string {
  return characters.map((character) => character.name).join(", ");
}

function buildStatusCommandHelp(characters: Array<{ id: string; name: string }>): string {
  const available = formatAvailableCharacterList(characters);
  const exampleTarget = characters[0]?.name ?? "Character Name";
  const exampleArg = quoteCommandArgument(exampleTarget) || '"Character Name"';
  return [
    "Usage: /status <online|idle|dnd|offline|clear> [character name]",
    "Examples:",
    `/status online ${exampleArg}`,
    `/status clear ${exampleArg}`,
    available ? `Available: ${available}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

function formatGuidedTargetHelp(characters: Array<{ name: string }>): string {
  const available = formatAvailableCharacterList(characters);
  return `Use /guided respond as <character> <direction>${available ? `\nAvailable: ${available}` : ""}`;
}

function trimGuideSeparator(value: string): string {
  return value.replace(/^\s*[:;,-]\s*/u, "").trim();
}

function guidedTargetRemainder(args: string): string | null {
  const trimmed = args.trim();
  const match =
    trimmed.match(/^(?:respond|reply|answer)\s+(?:for|as|from)\s+/iu) ?? trimmed.match(/^(?:for|as|from)\s+/iu);
  return match ? trimmed.slice(match[0].length).trim() : null;
}

function splitLeadingQuotedTarget(value: string): { targetName: string; rest: string } | null {
  const match = value.match(/^["']([^"']+)["']([\s\S]*)$/u);
  if (!match) return null;
  return { targetName: match[1]!.trim(), rest: match[2] ?? "" };
}

export function resolveGuidedCharacterTarget(
  args: string,
  characters: Array<{ id: string; name: string }> = [],
): { character: { id: string; name: string }; guideText: string } | null {
  const remainder = guidedTargetRemainder(args);
  if (!remainder) return null;

  const quotedTarget = splitLeadingQuotedTarget(remainder);
  if (quotedTarget) {
    const quotedName = normalizeTextForMatch(quotedTarget.targetName);
    const character = characters.find((candidate) => normalizeTextForMatch(candidate.name) === quotedName);
    return character ? { character, guideText: trimGuideSeparator(quotedTarget.rest) } : null;
  }

  const sortedCharacters = [...characters].sort(
    (a, b) => normalizeTextForMatch(b.name).length - normalizeTextForMatch(a.name).length,
  );
  for (const character of sortedCharacters) {
    const normalizedName = normalizeTextForMatch(character.name);
    if (!normalizedName) continue;

    const words = Array.from(remainder.matchAll(/\S+/gu));
    for (const word of words) {
      const end = (word.index ?? 0) + word[0].length;
      const prefix = remainder.slice(0, end);
      const normalizedPrefix = normalizeTextForMatch(prefix.replace(/[:;,-]+$/u, ""));
      if (normalizedPrefix === normalizedName) {
        return { character, guideText: trimGuideSeparator(remainder.slice(end)) };
      }
      if (!normalizedName.startsWith(normalizedPrefix)) break;
    }
  }

  return null;
}

export interface SlashCommandResult {
  /** If true, don't send to the LLM / don't do normal send */
  handled: boolean;
  /** Optional feedback to show (ephemeral, not persisted) */
  feedback?: string;
}

async function translateSlash(key: string, options?: Record<string, unknown>): Promise<string> {
  const { translate } = await import("../localization/i18n");
  return translate(key, options);
}

// Dice roller

function parseDice(notation: string): ParsedDiceNotation | null {
  const parsed = parseDicePool(notation);
  // Same caps the server dice route enforces. Without them "/roll 99999999d6"
  // spins the render thread, and "0d6" rolls nothing at all (the shared grammar
  // already refuses a count below one).
  if (!parsed || !isWithinDiceLimits(parsed)) return null;
  return parsed;
}

/** Extension text as one plain line in a chat message: no links, images, markup or HTML. */
function plainDiceText(text: string): string {
  // Backslashes do not stop HTML, and the chat renderer decodes `&lt;…&gt;` into tags, so `<`, `>` and `&`
  // become full-width lookalikes.
  return text
    .replace(/\s+/g, " ")
    .replace(/</g, "＜")
    .replace(/>/g, "＞")
    .replace(/&/g, "＆")
    .replace(/[\\`*_{}[\]()#+\-.!|~]/g, "\\$&");
}

/** `/roll` with notation the shared grammar does not read: ask the formats extensions registered. */
async function rollExtensionDice(notation: string, ctx: SlashCommandContext): Promise<SlashCommandResult | null> {
  const rolled = await rollWithPersonalExtensionDiceFormats(notation);
  if (!rolled) return null;
  const meaning = rolled.text ? ` · ${plainDiceText(rolled.text)}` : "";
  await ctx.createMessage({
    role: "narrator",
    content: `🎲 **${notation}** → **${rolled.total}** [${formatKeptRolls(rolled.rolls, rolled.kept)}]${meaning} _(${plainDiceText(rolled.formatLabel)})_`,
  });
  return { handled: true };
}

// Reminder parser

function parseReminder(input: string): { ms: number; timeStr: string; message: string } | null {
  const match = input.match(/^((?:\d+[hms])+)\s+(.+)$/is);
  if (!match) return null;

  const timeRaw = match[1]!;
  const message = match[2]!.trim();
  if (!message) return null;

  let ms = 0;
  const h = timeRaw.match(/(\d+)h/i);
  const m = timeRaw.match(/(\d+)m/i);
  const s = timeRaw.match(/(\d+)s/i);
  if (h) ms += parseInt(h[1]!, 10) * 3_600_000;
  if (m) ms += parseInt(m[1]!, 10) * 60_000;
  if (s) ms += parseInt(s[1]!, 10) * 1_000;
  if (ms === 0) return null;

  const parts: string[] = [];
  if (h) parts.push(`${h[1]}h`);
  if (m) parts.push(`${m[1]}m`);
  if (s) parts.push(`${s[1]}s`);

  return { ms, timeStr: parts.join(""), message };
}

async function buildMacroHelpText(): Promise<string> {
  const { translate } = await import("../localization/i18n");
  const sections = new Map<string, string[]>();

  for (const macro of SUPPORTED_MACROS) {
    const lines = sections.get(macro.category) ?? [];
    const description = macro.descriptionKey
      ? translate(macro.descriptionKey, { defaultValue: macro.description })
      : macro.description;
    lines.push(`${macro.syntax} - ${description}`);
    sections.set(macro.category, lines);
  }

  return [
    "Supported Macros:",
    "Tip: In group chats, a bracketed block containing character macros like {{char}} and {{description}} repeats once per character.",
    'Conditional blocks: {{#if character == "Dottore"}}Dottore prompt{{else}}Fallback prompt{{/if}}',
    "Conditionals support char, character, speaker, group, user, preset variables, comparisons, || (OR), && (AND), parentheses, equality-list shorthand, and straight or typographic quotes.",
    ...Array.from(sections.entries()).flatMap(([category, lines], index) =>
      index === 0 ? ["", `${category}:`, ...lines] : ["", `${category}:`, ...lines],
    ),
    "",
    "Input Actions:",
    "To open the prompt preview for the current chat without sending a message, use /prompt (typing {{prompt}} does the same).",
  ].join("\n");
}

const ILLUSTRATE_SLASH_TIMEOUT_MS = 1_800_000;

/** The most names /illustrate characters="…" takes: what the server accepts. */
export const ILLUSTRATE_CHARACTER_NAMES_MAX = 12;
/** The longest name /illustrate characters="…" takes: what the server accepts. */
export const ILLUSTRATE_CHARACTER_NAME_MAX = 100;

/**
 * The names in /illustrate characters="Raven, Beast Boy", de-duplicated, with "me" turned into your persona's name.
 * `undefined` when none were given; `null` when the list is too long.
 */
export function parseIllustrateCharacterNames(
  value: string | undefined,
  personaName: string | undefined,
): string[] | undefined | null {
  if (value === undefined) return undefined;
  const names: string[] = [];
  for (const entry of value.split(",")) {
    const typed = entry.trim();
    const name = typed.toLowerCase() === "me" && personaName?.trim() ? personaName.trim() : typed;
    if (name && !names.some((existing) => existing.toLowerCase() === name.toLowerCase())) names.push(name);
  }
  if (
    names.length > ILLUSTRATE_CHARACTER_NAMES_MAX ||
    names.some((name) => name.length > ILLUSTRATE_CHARACTER_NAME_MAX)
  )
    return null;
  return names.length > 0 ? names : undefined;
}

function withSlashCommandTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  let timeout: ReturnType<typeof setTimeout> | null = null;
  const deadline = new Promise<never>((_, reject) => {
    timeout = setTimeout(() => reject(new Error(message)), timeoutMs);
  });
  return Promise.race([promise, deadline]).finally(() => {
    if (timeout) clearTimeout(timeout);
  });
}

export function getSlashCommandUsage(
  command: SlashCommand,
  translate: (key: string, options: { defaultValue: string }) => string,
): string {
  return translate(`ui.chat.slash.usage.${command.name}`, { defaultValue: command.usage });
}

/** A command's description in the app language; commands without a translation keep their English text. */
export function getSlashCommandDescription(
  command: SlashCommand,
  translate: (key: string, options: { defaultValue: string; skipInterpolation: boolean }) => string,
): string {
  // Descriptions mention {{user}} literally, so the translation is not interpolated.
  return translate(`ui.chat.slash.description.${command.name}`, {
    defaultValue: command.description,
    skipInterpolation: true,
  });
}

async function buildSlashHelpText(availability: SlashCommandAvailability): Promise<string> {
  const { translate } = await import("../localization/i18n");
  const availableCommands = getAvailableSlashCommands(availability);
  return [
    translate("ui.chat.slash.help.title"),
    "",
    translate("ui.chat.slash.help.arguments"),
    translate("ui.chat.slash.help.ranges"),
    "",
    ...availableCommands.map(
      (command) => `${getSlashCommandUsage(command, translate)} - ${getSlashCommandDescription(command, translate)}`,
    ),
  ].join("\n");
}

/** Impersonate, posted as your message or written into the message box as a draft. */
async function runImpersonate(
  args: string,
  ctx: SlashCommandContext,
  result: "post" | "draft",
): Promise<SlashCommandResult> {
  const direction = args.trim();
  if (result === "draft" && ctx.impersonateDraft) {
    await ctx.impersonateDraft(direction);
    return { handled: true };
  }
  const { impersonatePresetId, impersonateBlockAgents, impersonatePublicFaces, impersonatePromptTemplate } =
    useUIStore.getState();
  const trimmedPromptTemplate = impersonatePromptTemplate.trim();
  await ctx.generate({
    chatId: ctx.chatId,
    connectionId: null,
    impersonate: true,
    ...(direction ? { userMessage: direction } : {}),
    ...(impersonatePresetId ? { impersonatePresetId } : {}),
    ...(impersonateBlockAgents !== undefined ? { impersonateBlockAgents } : {}),
    ...(impersonatePublicFaces ? { impersonatePublicFaces: true } : {}),
    ...(trimmedPromptTemplate ? { impersonatePromptTemplate: trimmedPromptTemplate } : {}),
  });
  return { handled: true };
}

function parseImpersonatePromptArg(args: string): string {
  let prompt = args.trim();
  if (!prompt) return "";

  const quote = prompt[0] ?? "";
  const closeQuote = quote === "\u201c" ? "\u201d" : quote === "\u2018" ? "\u2019" : quote;
  if (quote === '"' || quote === "'" || quote === "\u201c" || quote === "\u2018") {
    prompt = prompt.slice(1);
    if (prompt.endsWith(closeQuote)) {
      prompt = prompt.slice(0, -1);
    }
  }

  return prompt.trim();
}

function parseNamedArgs(input: string): Record<string, string> {
  const values: Record<string, string> = {};
  const argPattern =
    /([A-Za-z][\w-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|\u201c([^\u201d]*)\u201d|\u2018([^\u2019]*)\u2019|([^\s]+))/g;
  let match: RegExpExecArray | null;
  while ((match = argPattern.exec(input))) {
    values[match[1]!.toLowerCase()] = (match[2] ?? match[3] ?? match[4] ?? match[5] ?? match[6] ?? "").trim();
  }
  return values;
}

export function parseCommandTokens(input: string): Array<{ value: string; quoted: boolean }> {
  const tokens: Array<{ value: string; quoted: boolean }> = [];
  const tokenPattern =
    /"([^"\\]*(?:\\.[^"\\]*)*)"|'([^'\\]*(?:\\.[^'\\]*)*)'|\u201c([^\u201d\\]*(?:\\.[^\u201d\\]*)*)\u201d|\u2018([^\u2019\\]*(?:\\.[^\u2019\\]*)*)\u2019|(\S+)/g;
  let match: RegExpExecArray | null;
  while ((match = tokenPattern.exec(input))) {
    const quoted = match[1] !== undefined || match[2] !== undefined || match[3] !== undefined || match[4] !== undefined;
    const raw = (match[1] ?? match[2] ?? match[3] ?? match[4] ?? match[5] ?? "").trim();
    if (!raw) continue;
    tokens.push({ value: raw.replace(/\\(["'\u201c\u201d\u2018\u2019\\])/g, "$1"), quoted });
  }
  return tokens;
}

function normalizeLookup(value: string): string {
  return normalizeTextForMatch(value);
}

function isAllEmoteTarget(value: string): boolean {
  const normalized = normalizeLookup(value);
  return normalized === "all" || normalized === "*";
}

export function findSceneCharacter<T extends { name: string }>(characters: T[], name: string): T | null {
  const normalized = normalizeLookup(name);
  if (!normalized) return null;
  return (
    characters.find((character) => normalizeLookup(character.name) === normalized) ??
    characters.find((character) => normalizeLookup(character.name).includes(normalized)) ??
    null
  );
}

function unescapeCommandQuotedText(value: string): string {
  return value.replace(/\\(["'\u201c\u201d\u2018\u2019\\])/g, "$1");
}

function parseLeadingQuotedSegment(input: string): { value: string; rest: string } | null {
  const trimmed = input.trimStart();
  const quotePairs: Record<string, string> = {
    '"': '"',
    "'": "'",
    "\u201c": "\u201d",
    "\u2018": "\u2019",
  };
  const quote = trimmed[0];
  const closingQuote = quote ? quotePairs[quote] : undefined;
  if (!quote || !closingQuote) return null;

  let escaped = false;
  for (let i = 1; i < trimmed.length; i += 1) {
    const char = trimmed[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (char === "\\") {
      escaped = true;
      continue;
    }
    if (char === closingQuote) {
      return {
        value: unescapeCommandQuotedText(trimmed.slice(1, i)),
        rest: trimmed.slice(i + 1).trim(),
      };
    }
  }

  return null;
}

function stripSingleWrappingQuotePair(input: string): string {
  const trimmed = input.trim();
  const quotePairs: Record<string, string> = {
    '"': '"',
    "'": "'",
    "\u201c": "\u201d",
    "\u2018": "\u2019",
  };
  const opening = trimmed[0];
  const closing = opening ? quotePairs[opening] : undefined;
  if (opening && closing && trimmed.endsWith(closing) && trimmed.length >= 2) {
    return unescapeCommandQuotedText(trimmed.slice(1, -1)).trim();
  }
  return trimmed;
}

export function resolveAsCommandTarget(
  args: string,
  characters: Array<{ id: string | null; name: string }>,
): { target: { id: string | null; name: string } | null; requestedName: string; message: string } {
  const trimmed = args.trim();
  if (!trimmed) return { target: null, requestedName: "", message: "" };

  const quotedTarget = parseLeadingQuotedSegment(trimmed);
  if (quotedTarget) {
    const target = findSceneCharacter(characters, quotedTarget.value);
    return {
      target,
      requestedName: quotedTarget.value,
      message: stripSingleWrappingQuotePair(quotedTarget.rest),
    };
  }

  const sortedCharacters = [...characters].sort((a, b) => b.name.length - a.name.length);
  for (const character of sortedCharacters) {
    const pattern = new RegExp(`^${escapeRegExp(character.name)}(?:\\s+|$)`, "iu");
    const match = trimmed.match(pattern);
    if (match) {
      return {
        target: character,
        requestedName: character.name,
        message: stripSingleWrappingQuotePair(trimmed.slice(match[0].length).trim()),
      };
    }
  }

  const tokens = parseCommandTokens(trimmed);
  for (let length = tokens.length; length >= 1; length -= 1) {
    const requestedName = tokens
      .slice(0, length)
      .map((token) => token.value)
      .join(" ")
      .trim();
    const target = findSceneCharacter(characters, requestedName);
    if (target) {
      return {
        target,
        requestedName,
        message: stripSingleWrappingQuotePair(
          tokens
            .slice(length)
            .map((token) => token.value)
            .join(" "),
        ),
      };
    }
  }

  const fallbackName = tokens[0]?.value ?? trimmed;
  return { target: null, requestedName: fallbackName, message: "" };
}

async function listSpriteExpressions(characterId: string): Promise<Array<{ expression: string; label?: string }>> {
  try {
    const sprites = await api.get<Array<{ expression: string; label?: string }>>(
      `/sprites/${encodeURIComponent(characterId)}`,
    );
    return sprites
      .filter((sprite) => sprite.expression?.trim())
      .sort((a, b) => (a.label ?? a.expression).localeCompare(b.label ?? b.expression));
  } catch {
    return [];
  }
}

async function buildEmoteListFeedback(characters: Array<{ id: string; name: string }>): Promise<string> {
  const rows = await Promise.all(
    characters.map(async (character) => {
      const expressions = await listSpriteExpressions(character.id);
      return `${character.name}: ${expressions.length > 0 ? [...new Set(expressions.map((sprite) => sprite.label ?? sprite.expression))].join(", ") : "no uploaded expression sprites"}`;
    }),
  );

  return [
    "Available Emotes:",
    "",
    ...rows,
    "",
    'Use /emote joy, /emote "Character" joy, or /emote "all" joy to switch expressions.',
  ].join("\n");
}

function matchSpriteExpression(
  expressions: Array<{ expression: string; label?: string }>,
  requested: string,
): string | null {
  const normalized = normalizeLookup(requested);
  if (!normalized) return null;
  return (
    (
      expressions.find((sprite) => normalizeLookup(sprite.label ?? sprite.expression) === normalized) ??
      expressions.find((sprite) => normalizeLookup(sprite.expression) === normalized) ??
      expressions.find((sprite) => normalizeLookup(sprite.label ?? sprite.expression).includes(normalized))
    )?.expression ?? null
  );
}

const CONVERSATION_STATUS_VALUES = ["online", "idle", "dnd", "offline"] as const;

type ConversationStatusValue = (typeof CONVERSATION_STATUS_VALUES)[number];

function isConversationStatusValue(value: string): value is ConversationStatusValue {
  return CONVERSATION_STATUS_VALUES.includes(value as ConversationStatusValue);
}

// Message index parser (for /hide and /unhide)

/**
 * Parse a message index expression into a sorted, deduplicated array of
 * 1-indexed positions. Supports: `5`, `3-8`, `2,5,9`, `2-5,8,12-14`.
 * Returns null if the expression is empty or contains invalid tokens.
 */
// No chat comes near this many messages; a larger number is a typo, and expanding it would freeze the page.
const MAX_MESSAGE_INDEX = 100_000;

function parseMessageIndices(input: string): number[] | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const indices = new Set<number>();
  const parts = trimmed.split(",");

  for (const part of parts) {
    const segment = part.trim();
    if (!segment) continue;

    // Range: N-M
    if (segment.includes("-")) {
      const range = segment.match(/^(\d+)\s*-\s*(\d+)$/u);
      if (!range) return null;
      const start = Number.parseInt(range[1]!, 10);
      const end = Number.parseInt(range[2]!, 10);
      if (!Number.isFinite(start) || !Number.isFinite(end) || start < 1 || end < 1) return null;
      if (start > MAX_MESSAGE_INDEX || end > MAX_MESSAGE_INDEX) return null;
      const lo = Math.min(start, end);
      const hi = Math.max(start, end);
      for (let i = lo; i <= hi; i++) indices.add(i);
    } else {
      // Single number
      if (!/^\d+$/u.test(segment)) return null;
      const n = Number.parseInt(segment, 10);
      if (!Number.isFinite(n) || n < 1 || n > MAX_MESSAGE_INDEX) return null;
      indices.add(n);
    }
  }

  return indices.size > 0 ? Array.from(indices).sort((a, b) => a - b) : null;
}

type TargetedHideParseResult =
  | { kind: "global"; indices: number[] }
  | { kind: "targeted"; character: { id: string; name: string }; indices: number[] }
  | { kind: "error"; reason: "usage" | "roleplay_only" | "unknown" | "ambiguous"; targetName?: string };

export function parseTargetedHideArguments(
  input: string,
  mode: SlashCommandContext["mode"],
  characters: Array<{ id: string; name: string }> = [],
): TargetedHideParseResult {
  const globalIndices = parseMessageIndices(input);
  if (globalIndices) return { kind: "global", indices: globalIndices };

  const trimmed = input.trim();
  const quoted = parseLeadingQuotedSegment(trimmed);
  const unquoted = trimmed.match(/^(\S+)\s+(.+)$/u);
  let targetName = (quoted?.value ?? unquoted?.[1] ?? "").trim();
  const indexExpression = (quoted?.rest ?? unquoted?.[2] ?? "").trim();
  let indices = parseMessageIndices(indexExpression);
  const rangeFirst = trimmed.match(/^(\d+(?:\s*-\s*\d+)?(?:\s*,\s*\d+(?:\s*-\s*\d+)?)*)\s+(.+)$/u);
  // Preserve name-first syntax, but require quotes when numeric names could
  // also be interpreted as message indices.
  const hasLegacyTarget =
    indices && characters.some((character) => normalizeLookup(character.name).includes(normalizeLookup(targetName)));
  if (rangeFirst) {
    const quotedRangeTarget = parseLeadingQuotedSegment(rangeFirst[2]!);
    const isQuotedRangeTarget = quotedRangeTarget?.rest === "";
    const rangeTargetName = isQuotedRangeTarget ? quotedRangeTarget.value.trim() : rangeFirst[2]!.trim();
    const hasRangeTarget = characters.some((character) =>
      normalizeLookup(character.name).includes(normalizeLookup(rangeTargetName)),
    );
    if (hasLegacyTarget && hasRangeTarget && !isQuotedRangeTarget) {
      return { kind: "error", reason: "ambiguous", targetName: rangeTargetName };
    }
    if (!hasLegacyTarget || isQuotedRangeTarget) {
      targetName = rangeTargetName;
      indices = parseMessageIndices(rangeFirst[1]!);
    }
  }
  if (!targetName || !indices) return { kind: "error", reason: "usage" };
  if (mode !== "roleplay") return { kind: "error", reason: "roleplay_only" };

  const normalizedTarget = normalizeLookup(targetName);
  const exact = characters.filter((character) => normalizeLookup(character.name) === normalizedTarget);
  const candidates =
    exact.length > 0
      ? exact
      : characters.filter((character) => normalizeLookup(character.name).includes(normalizedTarget));
  if (candidates.length === 0) return { kind: "error", reason: "unknown", targetName };
  if (candidates.length > 1) return { kind: "error", reason: "ambiguous", targetName };
  return { kind: "targeted", character: candidates[0]!, indices };
}

function readHiddenFromAICharacterIds(extra: unknown): string[] {
  let parsed: Record<string, unknown>;
  try {
    parsed =
      typeof extra === "string"
        ? (JSON.parse(extra) as Record<string, unknown>)
        : ((extra ?? {}) as Record<string, unknown>);
  } catch {
    parsed = {};
  }
  const value = parsed.hiddenFromAICharacterIds;
  if (!Array.isArray(value)) return [];
  return Array.from(new Set(value.filter((id): id is string => typeof id === "string" && !!id.trim())));
}

/** What /hide and /unhide answer when their arguments don't name messages, or a character they can find. */
function targetedHideFeedback(
  command: "hide" | "unhide",
  { reason, targetName }: Extract<TargetedHideParseResult, { kind: "error" }>,
): Promise<string> {
  switch (reason) {
    case "roleplay_only":
      return translateSlash(`ui.chat.slash.${command}TargetRoleplayOnly`);
    case "unknown":
      return translateSlash("ui.chat.slash.hideTargetUnknown", { name: targetName });
    case "ambiguous":
      return translateSlash(`ui.chat.slash.${command}TargetAmbiguous`, { name: targetName });
    case "usage":
      return translateSlash(`ui.chat.slash.${command}Usage`);
  }
}

/** Hides messages from one character, or shows them to that character again. Other characters keep their own hides. */
async function setHiddenFromCharacter(
  ctx: SlashCommandContext,
  messages: Array<{ id: string; extra?: unknown }>,
  character: { id: string; name: string },
  hidden: boolean,
): Promise<void> {
  // A message hidden from everyone is no one character's to hide or show.
  const targets = messages.filter(
    (message) =>
      !isMessageHidden(message) && readHiddenFromAICharacterIds(message.extra).includes(character.id) !== hidden,
  );
  const results = await Promise.all(
    targets.map((message) => {
      const others = readHiddenFromAICharacterIds(message.extra).filter((id) => id !== character.id);
      return api.patch<{ syncedStoryChatId?: string } | null>(`/chats/${ctx.chatId}/messages/${message.id}/extra`, {
        hiddenFromAICharacterIds: hidden ? [...others, character.id] : others,
      });
    }),
  );
  // A reply's "Text from" card in a Roleplay is rewritten with it.
  ctx.invalidate(results.flatMap((result) => (result?.syncedStoryChatId ? [result.syncedStoryChatId] : [])));
  toast.success(
    await translateSlash(hidden ? "ui.chat.slash.hiddenFromCharacter" : "ui.chat.slash.restoredToCharacter", {
      count: targets.length,
      name: character.name,
    }),
  );
}

// Command definitions

/** Reminders still waiting, by chat and "set" note: identical reminders in one chat share a note until the last fires. */
const pendingReminderNotes = new Map<string, number>();

const COMMANDS: SlashCommand[] = [
  {
    name: "help",
    description: "Show available slash commands",
    usage: "/help",
    local: true,
    async execute(_args, ctx) {
      return {
        handled: true,
        feedback: await buildSlashHelpText({
          mode: ctx.mode,
          availableCapabilityIds: ctx.availableCapabilityIds,
          conversationGames: ctx.conversationGames,
        }),
      };
    },
  },
  {
    name: "roll",
    aliases: ["r", "dice"],
    description: "Roll dice (e.g. 2d6, 1d20+5, 4d6kh3)",
    usage: "/roll [dice (optional)]",
    local: true,
    async execute(args, ctx) {
      const notation = args.trim() || "1d20";
      const parsed = parseDice(notation);
      if (!parsed) {
        // Only notation the shared grammar cannot read goes to extensions; an oversized 500d6 stays refused.
        const extensionRoll = parseDicePool(notation) ? null : await rollExtensionDice(notation, ctx);
        return extensionRoll ?? { handled: true, feedback: `Invalid dice notation: ${notation}` };
      }
      const { rolls, total: sum, kept } = rollParsedDice(parsed);
      const modStr = parsed.modifier > 0 ? `+${parsed.modifier}` : parsed.modifier < 0 ? `${parsed.modifier}` : "";
      const detail =
        parsed.count > 1 ? ` [${formatKeptRolls(rolls, kept)}]${modStr}` : modStr ? ` (${rolls[0]}${modStr})` : "";
      const text = `🎲 **${notation}** → **${sum}**${detail}`;
      await ctx.createMessage({
        role: "narrator",
        content: text,
        extra: {
          diceRollResult: { notation, rolls, modifier: parsed.modifier, total: sum, ...(kept ? { kept } : {}) },
        },
      });
      return { handled: true };
    },
  },
  {
    name: "games",
    aliases: ["game", "play"],
    description: "Choose a conversation game to start",
    usage: "/games",
    local: true,
    async execute(args, ctx) {
      if (ctx.mode === "roleplay") {
        return { handled: true, feedback: "Conversation games can only be played in conversation chats." };
      }

      if (args.trim()) {
        return {
          handled: true,
          feedback: "Use an installed game's own slash command, or /games to choose one.",
        };
      }

      useConversationGamesStore.getState().openPicker(ctx.chatId);
      return { handled: true };
    },
  },
  {
    name: "sys",
    aliases: ["system"],
    description: "Insert a system message",
    usage: "/sys [message]",
    local: true,
    async execute(args, ctx) {
      if (!args.trim()) return { handled: true, feedback: "Usage: /sys <message text>" };
      await ctx.createMessage({ role: "system", content: args.trim() });
      return { handled: true };
    },
  },
  {
    name: "dm",
    aliases: ["text"],
    description: "Text a character from the story, in the linked chat or with private in a 1:1 chat",
    usage: "/dm [private|group] [name] [message]",
    modes: ["roleplay"],
    local: true,
    async execute(args, ctx) {
      const usage = async () => ({ handled: true, feedback: await translateSlash("chat.slash.dm.usage") });
      if (!ctx.sendPersonaDm) return { handled: true, feedback: await translateSlash("chat.slash.dm.roleplayOnly") };
      let rest = args.trim();
      let isPrivate = false;
      // `group` (what the form writes for everyone) skips the name lookup, so a text that starts with a name stays a text.
      let everyone = false;
      const keyword = /^(private|group)(?=\s|$)/iu.exec(rest);
      if (keyword) {
        isPrivate = keyword[1]!.toLowerCase() === "private";
        everyone = !isPrivate;
        rest = rest.slice(keyword[0].length).trim();
      }
      if (!rest) return usage();
      const send = async (input: { characterId?: string; message: string }) => {
        try {
          const sent = await ctx.sendPersonaDm!({ ...input, private: isPrivate });
          // Talk in an out-of-character chat leaves no card in the Roleplay, so say where it went (#11192).
          if (sent?.outOfCharacter)
            return { handled: true, feedback: await translateSlash("chat.slash.dm.outOfCharacter") };
        } catch {
          // Thrown, not returned: the composer then gives back what you typed, with the error.
          throw new Error(await translateSlash("chat.slash.dm.failed"));
        }
        return { handled: true };
      };
      if (everyone) return send({ message: rest });
      const {
        target: who,
        requestedName,
        message,
      } = resolveAsCommandTarget(
        rest,
        (ctx.characters ?? []).map(({ id, name }) => ({ id, name })),
      );
      if (!who?.id) {
        // An unknown name stays an error: a typo must not post to the group.
        return { handled: true, feedback: await translateSlash("chat.slash.dm.notFound", { name: requestedName }) };
      }
      if (!message.trim()) return usage();
      return send({ characterId: who.id, message: message.trim() });
    },
  },
  {
    name: "send",
    description: "Post a message as your persona without triggering generation",
    usage: "/send [message]",
    local: true,
    async execute(args, ctx) {
      const content = stripSingleWrappingQuotePair(args);
      // Files with no text post on their own, as Post only posts them.
      if (!content && !ctx.hasComposerAttachments) return { handled: true, feedback: "Usage: /send <message>" };
      await ctx.createMessage({ role: "user", content: await ctx.prepareUserMessage(content), characterId: null });
      return { handled: true };
    },
  },
  {
    name: "guided",
    aliases: ["narrator", "narrate", "nar"],
    description:
      'Steer the narrative — the AI will narrate events in the direction you describe. Add "respond as" or "reply as" a character name to steer one character.',
    usage: "/guided [direction] | /guided respond as [name] [direction (optional)]",
    async execute(args, ctx) {
      if (!args.trim()) return { handled: true, feedback: "Usage: /guided <direction to steer the narrative>" };
      const characters = ctx.characters ?? [];
      const targetedResponse = resolveGuidedCharacterTarget(args, characters);
      if (targetedResponse) {
        const generationGuide = targetedResponse.guideText
          ? buildGuidedGenerationInstructionMessage(targetedResponse.guideText)
          : undefined;
        ctx.removeQueuedResponse?.(targetedResponse.character.id);
        await ctx.generate({
          chatId: ctx.chatId,
          connectionId: null,
          forCharacterId: targetedResponse.character.id,
          mentionedCharacterNames: [targetedResponse.character.name],
          ...(generationGuide ? { generationGuide, generationGuideSource: "guide" as const } : {}),
        });
        return { handled: true };
      }

      if (guidedTargetRemainder(args) !== null || ctx.requiresManualGuideTarget) {
        return { handled: true, feedback: formatGuidedTargetHelp(characters) };
      }

      await ctx.generate({
        chatId: ctx.chatId,
        connectionId: null,
        generationGuide: buildNarratorInstructionMessage(args),
        generationGuideSource: "narrator",
      });
      return { handled: true };
    },
  },
  {
    name: "continue",
    aliases: ["cont"],
    description: "Continue the AI response without sending a message",
    usage: "/continue",
    async execute(_args, ctx) {
      // Only append to the latest assistant message when it is actually the last
      // message in the chat. When the user has posted a newer message (e.g. via
      // /impersonate), there is no trailing reply to continue, so generate a
      // fresh response instead of appending to an earlier message such as the
      // scenario / first message.
      if (ctx.lastMessageRole === "assistant" && ctx.latestAssistantMessageId) {
        await ctx.generate({ chatId: ctx.chatId, connectionId: null, continueMessageId: ctx.latestAssistantMessageId });
        return { handled: true };
      }
      if (!ctx.lastMessageRole) {
        return { handled: true, feedback: "There is no assistant message to continue." };
      }
      await ctx.generate({ chatId: ctx.chatId, connectionId: null });
      return { handled: true };
    },
  },
  {
    // SillyTavern's /swipe: a new swipe of the latest reply, as the Regenerate button makes it (QC panel 6 p2-09).
    name: "swipe",
    description: "Regenerate the latest AI reply as a new swipe",
    usage: "/swipe",
    async execute(_args, ctx) {
      if (!ctx.latestAssistantMessageId) {
        return { handled: true, feedback: await translateSlash("ui.chat.slash.swipe.noReply") };
      }
      // Unguided: the command's own text was in the message box, not guidance.
      requestChatRegenerate(ctx.chatId, { unguided: true });
      return { handled: true };
    },
  },
  {
    // SillyTavern's /del [n]: deletes the last messages through the usual delete confirmation (QC panel 6 p2-09).
    name: "del",
    description: "Delete the last message, or the last [count] messages, after the usual confirmation",
    usage: "/del [count (optional)]",
    local: true,
    async execute(args, ctx) {
      const raw = args.trim();
      const count = raw ? Number.parseInt(raw, 10) : 1;
      if (!Number.isFinite(count) || count < 1 || (raw && String(count) !== raw)) {
        return { handled: true, feedback: await translateSlash("ui.chat.slash.del.usage") };
      }
      const messages = await api.get<Array<{ id: string; role: string; content?: unknown; extra?: unknown }>>(
        `/chats/${ctx.chatId}/messages`,
      );
      const ids = messages
        .filter((message) => !isMessageHiddenFromUser(message))
        .slice(-count)
        .map((message) => message.id);
      if (ids.length === 0) return { handled: true, feedback: await translateSlash("ui.chat.slash.del.empty") };
      requestChatDeleteMessages(ctx.chatId, ids);
      return { handled: true };
    },
  },
  {
    name: "as",
    aliases: ["respond"],
    takesComposerFiles: true,
    description: "Post a message as a character, or generate that character's next response",
    usage: "/as [name] [message (optional)]",
    async execute(args, ctx) {
      const characters: Array<{ id: string | null; name: string }> = [...(ctx.characters ?? [])];
      for (const name of ctx.characterNames) {
        if (!characters.some((character) => normalizeLookup(character.name) === normalizeLookup(name))) {
          characters.push({ id: null, name });
        }
      }
      const { target, requestedName, message } = resolveAsCommandTarget(args, characters);
      if (!args.trim()) return { handled: true, feedback: 'Usage: /as <character name> "message"' };
      if (!target) {
        return {
          handled: true,
          feedback: `Character "${requestedName || args.trim()}" not found. Available: ${
            characters.length > 0 ? formatAvailableCharacterList(characters) : ctx.characterNames.join(", ")
          }`,
        };
      }

      // Files attached in the box go with the character's message; with no text they post on their own, as /send does.
      if (message || ctx.hasComposerAttachments) {
        if (!target.id) {
          return {
            handled: true,
            feedback: `Character metadata for "${target.name}" is still loading. Try again in a moment.`,
          };
        }
        await ctx.createMessage({ role: "assistant", characterId: target.id, content: message, fromComposer: true });
        return { handled: true };
      }

      // No text and no files: preserve the existing shortcut that asks the model to
      // continue as the named character.
      await ctx.generate({
        chatId: ctx.chatId,
        connectionId: null,
        userMessage: `[Respond as ${target.name}]`,
      });
      return { handled: true };
    },
  },
  {
    name: "emote",
    aliases: ["emotion", "sprite"],
    description: "List or switch roleplay sprite expressions",
    usage: '/emote [expression (optional)] | /emote "[name]" [expression (optional)]',
    local: true,
    async execute(args, ctx) {
      const sceneCharacters = ctx.characters ?? [];
      if (sceneCharacters.length === 0) {
        return {
          handled: true,
          feedback: "No roleplay characters are available for /emote in this chat.",
        };
      }

      const namedArgs = parseNamedArgs(args);
      let requestedName = namedArgs.name ?? namedArgs.character ?? "";
      let requestedExpression = namedArgs.expression ?? namedArgs.emotion ?? namedArgs.sprite ?? "";
      let applyToAll = false;

      if (!args.trim() || (!requestedExpression && !requestedName)) {
        const tokens = parseCommandTokens(args);
        if (tokens.length === 0) {
          return { handled: true, feedback: await buildEmoteListFeedback(sceneCharacters) };
        }

        if (tokens.length === 1) {
          const token = tokens[0]!;
          if (isAllEmoteTarget(token.value)) {
            return { handled: true, feedback: await buildEmoteListFeedback(sceneCharacters) };
          }

          const quotedTarget = token.quoted ? findSceneCharacter(sceneCharacters, token.value) : null;
          if (quotedTarget) {
            requestedName = token.value;
          } else if (sceneCharacters.length === 1) {
            requestedExpression = token.value;
          } else {
            requestedExpression = token.value;
            applyToAll = true;
          }
        } else {
          const [targetToken, ...expressionTokens] = tokens;
          requestedExpression = expressionTokens
            .map((token) => token.value)
            .join(" ")
            .trim();
          if (targetToken && isAllEmoteTarget(targetToken.value)) {
            applyToAll = true;
          } else {
            requestedName = targetToken?.value ?? "";
          }
        }
      }

      if (requestedName && isAllEmoteTarget(requestedName)) {
        requestedName = "";
        applyToAll = true;
      }

      if (applyToAll) {
        if (!requestedExpression) {
          return { handled: true, feedback: await buildEmoteListFeedback(sceneCharacters) };
        }
        if (!ctx.setSpriteExpression) {
          return {
            handled: true,
            feedback: "Sprite switching is only available in roleplay chats with sprites enabled.",
          };
        }

        const matches = await Promise.all(
          sceneCharacters.map(async (character) => {
            const availableExpressions = await listSpriteExpressions(character.id);
            return {
              character,
              expression: matchSpriteExpression(availableExpressions, requestedExpression),
            };
          }),
        );
        const missing = matches.filter((entry) => !entry.expression);
        if (missing.length > 0) {
          return {
            handled: true,
            feedback: `Expression "${requestedExpression}" is not available for all characters. Missing: ${missing
              .map((entry) => entry.character.name)
              .join(", ")}.`,
          };
        }

        for (const match of matches) {
          await ctx.setSpriteExpression(match.character.id, match.expression!);
        }
        ctx.invalidate();
        return {
          handled: true,
          feedback: `Emote updated for ${matches.length} character${matches.length === 1 ? "" : "s"} -> ${requestedExpression}`,
        };
      }

      let target = requestedName ? findSceneCharacter(sceneCharacters, requestedName) : null;
      if (!target && !requestedName && sceneCharacters.length === 1) {
        target = sceneCharacters[0]!;
      }

      if (!target) {
        return {
          handled: true,
          feedback: `Character "${requestedName || "(missing)"}" not found. Available: ${sceneCharacters
            .map((character) => character.name)
            .join(", ")}`,
        };
      }

      const availableExpressions = await listSpriteExpressions(target.id);
      if (!requestedExpression) {
        return {
          handled: true,
          feedback: [
            `Available Emotes for ${target.name}:`,
            "",
            availableExpressions.length > 0
              ? [...new Set(availableExpressions.map((sprite) => sprite.label ?? sprite.expression))].join(", ")
              : "No uploaded expression sprites.",
            "",
            `Use /emote "${target.name}" expression to switch one manually.`,
          ].join("\n"),
        };
      }

      const expression = matchSpriteExpression(availableExpressions, requestedExpression);
      if (!expression) {
        return {
          handled: true,
          feedback:
            availableExpressions.length > 0
              ? `Expression "${requestedExpression}" not found for ${target.name}. Available: ${[...new Set(availableExpressions.map((sprite) => sprite.label ?? sprite.expression))].join(", ")}`
              : `No uploaded expression sprites found for ${target.name}.`,
        };
      }

      if (!ctx.setSpriteExpression) {
        return {
          handled: true,
          feedback: "Sprite switching is only available in roleplay chats with sprites enabled.",
        };
      }

      await ctx.setSpriteExpression(target.id, expression);
      ctx.invalidate();
      return { handled: true, feedback: `Emote updated: ${target.name} -> ${expression}` };
    },
  },
  {
    name: "status",
    description: "Set or clear a conversation status override",
    usage: "/status [online|idle|dnd|offline|clear] [name (optional)]",
    local: true,
    async execute(args, ctx) {
      if (ctx.mode !== "conversation") {
        return { handled: true, feedback: "/status is only available in conversation mode." };
      }

      const characters = ctx.characters ?? [];
      if (characters.length === 0) {
        return { handled: true, feedback: "No character metadata found for this chat." };
      }

      const tokens = parseCommandTokens(args);
      const action = normalizeLookup(tokens[0]?.value ?? "");
      if (!action) {
        return { handled: true, feedback: buildStatusCommandHelp(characters) };
      }

      const requestedName = tokens
        .slice(1)
        .map((token) => token.value)
        .join(" ")
        .trim();

      const resolveTargetCharacter = () => {
        if (requestedName) {
          return findSceneCharacter(characters, requestedName);
        }
        if (characters.length === 1) {
          return characters[0]!;
        }
        return null;
      };

      if (action === "clear") {
        const target = resolveTargetCharacter();
        if (!target) {
          return {
            handled: true,
            feedback: requestedName
              ? `Character "${requestedName}" not found. Available: ${formatAvailableCharacterList(characters)}`
              : buildStatusCommandHelp(characters),
          };
        }

        try {
          // The override belongs to the character, so it applies in every chat.
          await api.patch(`/characters/${target.id}`, {
            data: { extensions: { conversationStatusOverride: null } },
            skipVersionSnapshot: true,
          });
          ctx.invalidateCharacter?.(target.id);
          ctx.invalidate();
          return { handled: true, feedback: `Cleared ${target.name}'s status override.` };
        } catch (error) {
          const message = error instanceof Error ? error.message : "Unknown error";
          return { handled: true, feedback: `Failed to update status: ${message}` };
        }
      }

      if (!isConversationStatusValue(action)) {
        return {
          handled: true,
          feedback: `Status must be one of: online, idle, dnd, offline, clear.\n\n${buildStatusCommandHelp(characters)}`,
        };
      }

      const target = resolveTargetCharacter();
      if (!target) {
        return {
          handled: true,
          feedback: requestedName
            ? `Character "${requestedName}" not found. Available: ${formatAvailableCharacterList(characters)}`
            : buildStatusCommandHelp(characters),
        };
      }

      try {
        await api.patch(`/characters/${target.id}`, {
          data: {
            extensions: {
              conversationStatusOverride: {
                status: action,
                activity: null,
                createdAt: new Date().toISOString(),
                expiresAt: null,
              },
            },
          },
          skipVersionSnapshot: true,
        });
        ctx.invalidateCharacter?.(target.id);
        ctx.invalidate();
        return { handled: true, feedback: `Set ${target.name} to ${action}.` };
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown error";
        return { handled: true, feedback: `Failed to update status: ${message}` };
      }
    },
  },
  {
    name: "impersonate",
    aliases: ["imp"],
    description: "Generate a response as your character ({{user}}), optionally with a direction",
    usage: "/impersonate [direction (optional)]",
    async execute(args, ctx) {
      return runImpersonate(args, ctx, impersonateResultsGoToDraft() ? "draft" : "post");
    },
  },
  {
    name: "impersonate_draft",
    aliases: ["imp_draft", "impd"],
    description: "Write your character's ({{user}}) next message into the message box to edit before sending",
    usage: "/impersonate_draft [direction (optional)]",
    modes: ["roleplay"],
    async execute(args, ctx) {
      return runImpersonate(args, ctx, "draft");
    },
  },
  {
    name: "impersonate_post",
    aliases: ["imp_post", "impp"],
    description: "Generate and post your character's ({{user}}) next message right away",
    usage: "/impersonate_post [direction (optional)]",
    modes: ["roleplay"],
    async execute(args, ctx) {
      return runImpersonate(args, ctx, "post");
    },
  },
  {
    name: "impersonate_prompt",
    aliases: ["imp_prompt"],
    description: "Set the prompt prefix used by /impersonate in this chat",
    usage: "/impersonate_prompt [prompt|reset]",
    local: true,
    async execute(args, ctx) {
      const raw = args.trim();
      if (!raw) {
        return {
          handled: true,
          feedback:
            'Usage: /impersonate_prompt "You will now play as my OC:"\nUse /impersonate_prompt reset to return to the default impersonation prompt.',
        };
      }

      if (/^(reset|clear|default)$/i.test(raw)) {
        await api.patch(`/chats/${ctx.chatId}/metadata`, { impersonatePrompt: null });
        ctx.invalidate();
        return { handled: true, feedback: "Impersonate prompt reset to the default." };
      }

      const prompt = parseImpersonatePromptArg(raw);
      if (!prompt) {
        return { handled: true, feedback: "Please provide a prompt, or use /impersonate_prompt reset." };
      }

      await api.patch(`/chats/${ctx.chatId}/metadata`, { impersonatePrompt: prompt });
      ctx.invalidate();
      return { handled: true, feedback: `Impersonate prompt updated:\n${prompt}` };
    },
  },
  {
    // SillyTavern's /note: sets this chat's Author's Note (QC panel 6 p2-09).
    name: "note",
    aliases: ["authors_note"],
    description: "Set this chat's Author's Note, or show it with no text",
    usage: "/note [text (optional)]",
    modes: ["roleplay"],
    local: true,
    async execute(args, ctx) {
      const text = args.trim();
      if (!text) {
        const current = readChatMetadata(await api.get<Chat>(`/chats/${ctx.chatId}`)).authorNotes;
        return {
          handled: true,
          feedback:
            typeof current === "string" && current.trim()
              ? await translateSlash("ui.chat.slash.note.current", {
                  note: current.trim(),
                  interpolation: { escapeValue: false },
                })
              : await translateSlash("ui.chat.slash.note.empty"),
        };
      }
      await api.patch(`/chats/${ctx.chatId}/metadata`, { authorNotes: text });
      ctx.invalidate();
      return { handled: true, feedback: await translateSlash("ui.chat.slash.note.set") };
    },
  },
  {
    name: "remind",
    aliases: ["reminder", "timer"],
    description: "Set a timed reminder — the AI will message you after the specified time",
    usage: "/remind [time] [message]",
    local: true,
    async execute(args, ctx) {
      const parsed = parseReminder(args.trim());
      if (!parsed) {
        return {
          handled: true,
          feedback:
            "Usage: /remind <time> <message>\nExamples: /remind 30m hang up laundry, /remind 1h30m check the oven",
        };
      }

      const { ms, timeStr } = parsed;
      // The user's own typed words, stored as a normal send stores them, so the chat, the toast and
      // the model read the same {{random}} pick and names.
      const message = await ctx.prepareUserMessage(parsed.message);
      const chatId = ctx.chatId;
      const invalidate = ctx.invalidate;
      const dismissFeedback = ctx.dismissFeedback;
      const feedback = `⏰ Reminder set for ${timeStr} from now: "${message}"\n(Keep this tab open — the reminder lives in your browser session.)`;
      const noteKey = `${chatId}\u0000${feedback}`;
      pendingReminderNotes.set(noteKey, (pendingReminderNotes.get(noteKey) ?? 0) + 1);

      setTimeout(async () => {
        // The note that it is set is out of date once it fires, unless an identical reminder still waits.
        const waiting = (pendingReminderNotes.get(noteKey) ?? 1) - 1;
        if (waiting > 0) pendingReminderNotes.set(noteKey, waiting);
        else {
          pendingReminderNotes.delete(noteKey);
          dismissFeedback?.(feedback);
        }
        try {
          await api.post(`/chats/${chatId}/messages`, {
            role: "narrator",
            content: `⏰ **Reminder:** ${message}`,
          });
          try {
            invalidate();
          } catch {
            /* component may have unmounted */
          }
        } catch {
          /* chat may have been deleted */
        }
        toast("⏰ Reminder!", { description: message, duration: 30_000 });
      }, ms);

      return { handled: true, feedback };
    },
  },
  {
    name: "random",
    aliases: ["rand", "event"],
    description: "Introduce a random event to shake up the plot",
    usage: "/random",
    async execute(_args, ctx) {
      await ctx.generate({
        chatId: ctx.chatId,
        connectionId: null,
        userMessage:
          "[Narrator instruction — do not include a reply from {{user}}. Instead: And now, something completely different. Introduce a random, unexpected event to stir up the plot. Be creative and surprising — throw a curveball that keeps things interesting!]",
      });
      return { handled: true };
    },
  },
  {
    name: "scene",
    aliases: ["rp"],
    description: "Start a roleplay scene branching from this conversation",
    usage: "/scene [description (optional)]",
    local: true,
    async execute(args, ctx) {
      const prompt = args.trim();

      // If no prompt and no messages, guide the user
      if (!prompt) {
        const msgs = await api.get<unknown[]>(`/chats/${ctx.chatId}/messages`);
        if (!msgs || msgs.length === 0) {
          return {
            handled: true,
            feedback:
              "No conversation history to base a scene on. Provide a description or chat first: /scene <description>",
          };
        }
      }

      await startSceneWithPromptPreferences({
        chatId: ctx.chatId,
        prompt,
        initiatorCharId: null,
        connectionId: null,
        onCreated: () => {
          // Invalidate chats so the new scene appears in the sidebar.
          ctx.invalidate();
        },
      });
      return { handled: true };
    },
  },
  {
    name: "goto",
    aliases: ["jump", "scroll"],
    description: "Scroll to a specific message number (e.g. /goto 27)",
    usage: "/goto [number]",
    local: true,
    async execute(args, ctx) {
      const raw = args.trim();
      const n = Number.parseInt(raw, 10);
      if (!raw || !Number.isFinite(n) || n < 1 || String(n) !== raw) {
        return { handled: true, feedback: "Usage: /goto <positive message number> (e.g. /goto 27)" };
      }
      useChatStore.getState().requestGotoMessage(ctx.chatId, n);
      return { handled: true };
    },
  },
  {
    name: "html",
    description: "Make one in-world HTML artifact on the latest reply",
    usage: "/html <what you want, e.g. a spellbook page>",
    modes: ["roleplay"],
    local: true,
    async execute(args, ctx) {
      const prompt = args.trim();
      if (!prompt) return { handled: true, feedback: "Usage: /html <what you want, e.g. a spellbook page>" };
      if (!ctx.html) return { handled: true, feedback: "HTML artifacts are not available in this chat." };
      if (useChatStore.getState().abortControllers.has(ctx.chatId)) {
        return { handled: true, feedback: "Wait for the current generation to finish." };
      }
      await ctx.html(prompt);
      return { handled: true };
    },
  },
  {
    name: "illustrate",
    aliases: ["ill"],
    description: "Generate a gallery illustration for the current chat, optionally in another Illustrator Prompt Mode",
    usage:
      '/illustrate [what to draw (optional)] — add characters="Name, Name" to choose who is in it, range=5 to draw message 5 (range=5-8 for messages 5 to 8), or template=name for another Prompt Mode',
    requiredCapabilityId: "illustrator",
    modes: ["roleplay"],
    local: true,
    async execute(args, ctx) {
      if (!ctx.illustrate) {
        return { handled: true, feedback: "Illustrate is not available in this chat." };
      }
      if (useGalleryStore.getState().illustratingChatIds.has(ctx.chatId)) {
        return { handled: true, feedback: "Illustration generation is already running for this chat." };
      }

      // range=, characters= and template= lead, once each, in any order. The prompt starts at the first other word,
      // so an "x=y" inside it stays text.
      let prompt = args.trim();
      let rangeValue: string | undefined;
      let templateName: string | undefined;
      let charactersValue: string | undefined;
      for (;;) {
        const named = prompt.match(
          /^(range|template|characters)=(?:"([^"]*)"|'([^']*)'|\u201c([^\u201d]*)\u201d|\u2018([^\u2019]*)\u2019|(\S*))(?=\s|$)/iu,
        );
        if (!named) break;
        const key = named[1]!.toLowerCase();
        if ((key === "range" ? rangeValue : key === "template" ? templateName : charactersValue) !== undefined) break;
        const value = (named[2] ?? named[3] ?? named[4] ?? named[5] ?? named[6] ?? "").trim();
        if (key === "range") rangeValue = value;
        else if (key === "template") templateName = value;
        else charactersValue = value;
        prompt = prompt.slice(named[0].length).trim();
      }

      // characters="Raven, Beast Boy": the people in the picture; "me" is your persona. The server matches each name
      // to a card as [illustrate: characters="…"] does, so "Raven" finds "Raven Blackwood".
      const characterNames = parseIllustrateCharacterNames(charactersValue, ctx.persona?.name);
      if (characterNames === null) {
        return { handled: true, feedback: await translateSlash("chat.slash.illustrate.charactersUsage") };
      }

      // "me" is your persona, but a chat character with the same name would be picked too: name them apart.
      const personaName = ctx.persona?.name.trim().toLocaleLowerCase();
      if (
        personaName &&
        charactersValue?.split(",").some((entry) => entry.trim().toLowerCase() === "me") &&
        [...ctx.characterNames, ...(ctx.characters ?? []).map((character) => character.name)].some(
          (name) => name.trim().toLocaleLowerCase() === personaName,
        )
      ) {
        return {
          handled: true,
          feedback: await translateSlash("chat.slash.illustrate.meAmbiguous", { name: ctx.persona!.name.trim() }),
        };
      }

      let messageRange: [string, string] | undefined;
      if (rangeValue !== undefined) {
        const match = rangeValue.match(/^(\d+)(?:-(\d+))?$/u);
        const start = Number(match?.[1]);
        const end = Number(match?.[2] ?? match?.[1]);
        if (
          !match ||
          !Number.isSafeInteger(start) ||
          !Number.isSafeInteger(end) ||
          start < 1 ||
          end < start ||
          end - start >= 200
        ) {
          return { handled: true, feedback: await translateSlash("chat.slash.illustrate.rangeUsage") };
        }
        const messages = await api.get<Array<{ id: string }>>(`/chats/${ctx.chatId}/messages`);
        if (end > messages.length) {
          return {
            handled: true,
            feedback: await translateSlash("ui.chat.slash.messageOutOfRange", { index: end, total: messages.length }),
          };
        }
        messageRange = [messages[start - 1]!.id, messages[end - 1]!.id];
      }

      // template= picks one of the options the chat's Prompt Mode picker lists, for this call only.
      let promptTemplateId: string | undefined;
      if (templateName !== undefined) {
        const configs = await api.get<Array<{ type: string; settings?: unknown }>>("/agents");
        const options = getAgentPromptTemplateOptions({
          settings: mergeBuiltInAgentSettings(
            "illustrator",
            configs.findLast((config) => config.type === "illustrator")?.settings,
          ),
        });
        const templateKey = (value: string) =>
          value
            .trim()
            .toLowerCase()
            .replace(/[\s_-]+/gu, "-");
        const wanted = templateKey(templateName);
        // Ids are unique lowercase slugs, so typing one exactly picks it: "default" stays the default even if a custom
        // option is called "Default", and the ids listed for an ambiguous name always resolve it. Any looser spelling
        // gathers every option whose id or name matches, so a tie between them shows the ambiguity message.
        const exactId = options.find((option) => option.id === templateName);
        const matches = exactId
          ? [exactId]
          : options.filter((option) => templateKey(option.id) === wanted || templateKey(option.name) === wanted);
        if (matches.length === 0) {
          return {
            handled: true,
            feedback: await translateSlash("ui.chat.slash.illustrate.templateNotFound", {
              name: templateName,
              available: formatAvailableCharacterList(options),
            }),
          };
        }
        if (matches.length > 1) {
          return {
            handled: true,
            feedback: await translateSlash("ui.chat.slash.illustrate.ambiguousTemplate", {
              name: templateName,
              matches: matches.map((option) => `${option.name} (${option.id})`).join(", "),
            }),
          };
        }
        promptTemplateId = matches[0]!.id;
      }

      // Another command may have started an illustration while history was loading.
      if (useGalleryStore.getState().illustratingChatIds.has(ctx.chatId)) {
        return { handled: true, feedback: "Illustration generation is already running for this chat." };
      }
      useGalleryStore.getState().setChatIllustrating(ctx.chatId, true);
      try {
        await withSlashCommandTimeout(
          Promise.resolve(ctx.illustrate(prompt || undefined, messageRange, promptTemplateId, characterNames)),
          ILLUSTRATE_SLASH_TIMEOUT_MS,
          "Illustration generation timed out.",
        );
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Image generation failed.");
      } finally {
        useGalleryStore.getState().setChatIllustrating(ctx.chatId, false);
      }
      return { handled: true };
    },
  },
  {
    name: "photo",
    description: "Generate a picture to attach to your next message",
    usage: "/photo [what it shows (optional)]",
    requiredCapabilityId: "illustrator",
    modes: ["conversation", "roleplay"],
    local: true,
    keepsAttachments: true,
    async execute(args, ctx) {
      if (!ctx.picture) {
        return { handled: true, feedback: await translateSlash("ui.chat.slash.photo.unavailable") };
      }
      // The form opens with the description; it makes the picture and attaches it, so nothing runs here.
      ctx.picture(args.trim());
      return { handled: true };
    },
  },
  {
    name: "selfie",
    description: "Send a selfie of a character or of yourself",
    usage: '/selfie [name or me] [with="Name, Name" (optional)] [what it should show]',
    requiredCapabilityId: "illustrator",
    modes: ["conversation"],
    local: true,
    async execute(args, ctx) {
      if (!ctx.selfie) {
        return { handled: true, feedback: await translateSlash("ui.chat.slash.selfie.unavailable") };
      }
      if (useGalleryStore.getState().selfieGeneratingChatIds.has(ctx.chatId)) {
        return { handled: true, feedback: await translateSlash("ui.chat.slash.selfie.alreadyRunning") };
      }

      // A leading name, or "me", picks who is in it; the rest tells the prompt writer what it shows (#10507).
      const target = parseSelfieCommandArgs(args, ctx.characters ?? [], ctx.persona);
      if (target.kind === "no-persona") {
        return { handled: true, feedback: await translateSlash("ui.chat.slash.selfie.noPersona") };
      }
      if (target.kind === "too-many") {
        return {
          handled: true,
          feedback: await translateSlash("ui.chat.slash.selfie.withTooMany", { max: SELFIE_WITH_MAX }),
        };
      }
      if (target.kind === "ambiguous") {
        return {
          handled: true,
          feedback: await translateSlash("ui.chat.slash.selfie.ambiguousName", {
            name: target.name,
            matches: target.matches.join(", "),
          }),
        };
      }
      if (target.kind === "unknown") {
        const available = formatAvailableCharacterList([
          ...(ctx.characters ?? []),
          ...(ctx.persona ? [{ name: "me" }] : []),
        ]);
        return {
          handled: true,
          feedback: available
            ? await translateSlash("ui.chat.slash.selfie.nameNotFound", { name: target.name, available })
            : await translateSlash("ui.chat.slash.selfie.noCharacters"),
        };
      }

      useGalleryStore.getState().setChatGeneratingSelfie(ctx.chatId, true);
      try {
        await withSlashCommandTimeout(
          Promise.resolve(ctx.selfie(target.request)),
          ILLUSTRATE_SLASH_TIMEOUT_MS,
          await translateSlash("ui.chat.slash.selfie.timedOut"),
        );
      } catch (error) {
        toast.error(error instanceof Error ? error.message : await translateSlash("ui.chat.slash.selfie.failed"));
      } finally {
        useGalleryStore.getState().setChatGeneratingSelfie(ctx.chatId, false);
      }
      return { handled: true };
    },
  },
  {
    name: "video",
    description: "Have a character send you a short video message, or in Roleplay, make a clip of the scene",
    usage: "/video [name (optional)] — in Roleplay: /video [description (optional)]",
    requiredCapabilityId: "illustrator",
    modes: ["conversation", "roleplay"],
    local: true,
    async execute(args, ctx) {
      if (ctx.roleplayVideo) {
        if (useGalleryStore.getState().videoGeneratingChatIds.has(ctx.chatId)) {
          return { handled: true, feedback: await translateSlash("ui.chat.slash.video.alreadyRunning") };
        }
        useGalleryStore.getState().setChatGeneratingVideo(ctx.chatId, true);
        try {
          await withSlashCommandTimeout(
            Promise.resolve(ctx.roleplayVideo(args.trim() || undefined)),
            ILLUSTRATE_SLASH_TIMEOUT_MS,
            await translateSlash("ui.chat.slash.video.timedOut"),
          );
        } catch (error) {
          toast.error(error instanceof Error ? error.message : await translateSlash("ui.chat.slash.video.failed"));
        } finally {
          useGalleryStore.getState().setChatGeneratingVideo(ctx.chatId, false);
        }
        return { handled: true };
      }
      if (!ctx.video) {
        return { handled: true, feedback: await translateSlash("ui.chat.slash.video.unavailable") };
      }
      if (useGalleryStore.getState().videoGeneratingChatIds.has(ctx.chatId)) {
        return { handled: true, feedback: await translateSlash("ui.chat.slash.video.alreadyRunning") };
      }

      const requestedCharacter = args.trim();
      const target = requestedCharacter ? findSceneCharacter(ctx.characters ?? [], requestedCharacter) : null;
      if (requestedCharacter && !target) {
        const available = formatAvailableCharacterList(ctx.characters ?? []);
        return {
          handled: true,
          feedback: available
            ? await translateSlash("ui.chat.slash.video.characterNotFound", { name: requestedCharacter, available })
            : await translateSlash("ui.chat.slash.video.noCharacters"),
        };
      }
      // A name that fits more than one character (an exact name two share, or else a shared partial name) picks
      // no one, so a paid clip never goes to the wrong character.
      // ponytail: /video only; the other commands still take the first match. Upgrade path: make
      // findSceneCharacter itself refuse ambiguous names (changes /emote and the rest).
      if (target) {
        const requestedLookup = normalizeLookup(requestedCharacter);
        const characters = ctx.characters ?? [];
        const exact = characters.filter((character) => normalizeLookup(character.name) === requestedLookup);
        const matches =
          exact.length > 0
            ? exact
            : characters.filter((character) => normalizeLookup(character.name).includes(requestedLookup));
        if (matches.length > 1) {
          return {
            handled: true,
            feedback: await translateSlash("ui.chat.slash.video.ambiguousCharacter", {
              name: requestedCharacter,
              matches: formatAvailableCharacterList(matches),
            }),
          };
        }
      }

      useGalleryStore.getState().setChatGeneratingVideo(ctx.chatId, true);
      try {
        await withSlashCommandTimeout(
          Promise.resolve(ctx.video(target?.id)),
          ILLUSTRATE_SLASH_TIMEOUT_MS,
          await translateSlash("ui.chat.slash.video.timedOut"),
        );
      } catch (error) {
        toast.error(error instanceof Error ? error.message : await translateSlash("ui.chat.slash.video.failed"));
      } finally {
        useGalleryStore.getState().setChatGeneratingVideo(ctx.chatId, false);
      }
      return { handled: true };
    },
  },
  {
    name: "hide",
    description: "Hide messages from AI context (won't be sent to the LLM on future turns)",
    usage: "/hide [range] [name (optional)]",
    local: true,
    async execute(args, ctx) {
      const parsed = parseTargetedHideArguments(args, ctx.mode, ctx.characters);
      if (parsed.kind === "error") return { handled: true, feedback: await targetedHideFeedback("hide", parsed) };

      const messages: Array<{ id: string; extra?: unknown }> = await api.get(`/chats/${ctx.chatId}/messages`);
      const total = messages.length;
      const max = parsed.indices[parsed.indices.length - 1]!;
      if (max > total) {
        return {
          handled: true,
          feedback: await translateSlash("ui.chat.slash.messageOutOfRange", { index: max, total }),
        };
      }

      if (parsed.kind === "targeted") {
        const selected = parsed.indices.map((index) => messages[index - 1]!);
        await setHiddenFromCharacter(ctx, selected, parsed.character, true);
        return { handled: true };
      }

      // Existing index-only syntax remains a global hide.
      const targetIds = parsed.indices
        .filter((idx) => !isMessageHidden(messages[idx - 1]!))
        .map((idx) => messages[idx - 1]!.id);
      const hidden =
        targetIds.length > 0
          ? await api.patch<BulkHiddenResult>(`/chats/${ctx.chatId}/messages/bulk-hidden`, {
              messageIds: targetIds,
              hidden: true,
            })
          : null;

      ctx.invalidate(hidden?.syncedStoryChatIds);
      toast.success(`Hidden ${targetIds.length} message${targetIds.length !== 1 ? "s" : ""} from AI context`);
      return { handled: true };
    },
  },
  {
    name: "unhide",
    description: "Restore previously hidden messages back into AI context",
    usage: "/unhide [range] [name (optional)]",
    local: true,
    async execute(args, ctx) {
      const parsed = parseTargetedHideArguments(args, ctx.mode, ctx.characters);
      if (parsed.kind === "error") return { handled: true, feedback: await targetedHideFeedback("unhide", parsed) };

      const messages: Array<{ id: string; extra?: unknown }> = await api.get(`/chats/${ctx.chatId}/messages`);
      const total = messages.length;
      const max = parsed.indices[parsed.indices.length - 1]!;
      if (max > total) {
        return {
          handled: true,
          feedback: await translateSlash("ui.chat.slash.messageOutOfRange", { index: max, total }),
        };
      }

      if (parsed.kind === "targeted") {
        const selected = parsed.indices.map((index) => messages[index - 1]!);
        await setHiddenFromCharacter(ctx, selected, parsed.character, false);
        return { handled: true };
      }

      // Without a name, only messages hidden from everyone come back; characters keep their own hides.
      const targetIds = parsed.indices
        .filter((idx) => isMessageHidden(messages[idx - 1]!))
        .map((idx) => messages[idx - 1]!.id);

      const shown =
        targetIds.length > 0
          ? await api.patch<BulkHiddenResult>(`/chats/${ctx.chatId}/messages/bulk-hidden`, {
              messageIds: targetIds,
              hidden: false,
            })
          : null;

      ctx.invalidate(shown?.syncedStoryChatIds);
      toast.success(`Restored ${targetIds.length} message${targetIds.length !== 1 ? "s" : ""} to AI context`);
      return { handled: true };
    },
  },
  {
    name: "prompt",
    description: "Open the prompt preview for the current chat without sending a message",
    usage: "/prompt",
    local: true,
    async execute(_args, ctx) {
      if (!ctx.peekPrompt) return { handled: true, feedback: await translateSlash("ui.chat.slash.prompt.unavailable") };
      ctx.peekPrompt();
      return { handled: true };
    },
  },
  {
    name: "macros",
    aliases: ["macro"],
    description: "List supported prompt macros like {{user}} and {{char}}",
    usage: "/macros",
    local: true,
    async execute() {
      return { handled: true, feedback: await buildMacroHelpText() };
    },
  },
];

function buildConversationGameSlashCommands(games: readonly ConversationGameSlashContribution[] = []): SlashCommand[] {
  const reserved = new Set(
    COMMANDS.flatMap((command) => [command.name, ...(command.aliases ?? [])]).map((name) => name.toLowerCase()),
  );
  const commands: SlashCommand[] = [];
  for (const game of games) {
    const name = game.command.startsWith("/") ? game.command.slice(1).toLowerCase() : "";
    if (!/^[a-z0-9-]+$/u.test(name) || reserved.has(name)) continue;
    reserved.add(name);
    const aliases = game.aliases
      .map((alias) => alias.trim().toLowerCase())
      .filter((alias) => {
        if (!/^[a-z0-9-]+$/u.test(alias) || reserved.has(alias)) return false;
        reserved.add(alias);
        return true;
      });
    commands.push({
      name,
      aliases,
      description: `Start ${game.packageName}`,
      usage: game.command,
      requiredCapabilityId: game.packageId,
      modes: ["conversation"],
      local: true,
      async execute(args, ctx) {
        if (args.trim()) return { handled: true, feedback: `Usage: ${game.command}` };
        useConversationGamesStore.getState().openSetup(game.packageId, ctx.chatId);
        return { handled: true };
      },
    });
  }
  return commands;
}

function getAvailableSlashCommands(availability: SlashCommandAvailability = {}): SlashCommand[] {
  return [...COMMANDS, ...buildConversationGameSlashCommands(availability.conversationGames)].filter((command) =>
    isSlashCommandAvailable(command, availability),
  );
}

/** Find a matching command for the given input. */
export function matchSlashCommand(
  input: string,
  availability: SlashCommandAvailability = {},
): { command: SlashCommand; args: string } | null {
  if (!input.startsWith("/")) return null;
  const spaceIdx = input.indexOf(" ");
  const cmdName = (spaceIdx === -1 ? input.slice(1) : input.slice(1, spaceIdx)).toLowerCase();
  const args = spaceIdx === -1 ? "" : input.slice(spaceIdx + 1);

  for (const cmd of getAvailableSlashCommands(availability)) {
    if ((cmd.name === cmdName || cmd.aliases?.includes(cmdName)) && isSlashCommandAvailable(cmd, availability)) {
      return { command: cmd, args };
    }
  }
  return null;
}

/** Keep Quick Replies' Post Only action from saving a real slash command as plain chat text. */
export function shouldExecuteQuickPostAsCommand(input: string, availability: SlashCommandAvailability = {}): boolean {
  return matchSlashCommand(input.trim(), availability) !== null;
}

/** Get all commands that match a partial prefix (for autocomplete). */
export function getSlashCompletions(partial: string, availability: SlashCommandAvailability = {}): SlashCommand[] {
  if (!partial.startsWith("/")) return [];
  const rawPrefix = partial.slice(1);
  if (rawPrefix.includes(" ")) return [];
  const prefix = rawPrefix.trim().toLowerCase();
  const availableCommands = getAvailableSlashCommands(availability);
  if (!prefix) return availableCommands;
  return availableCommands.filter(
    (command) => command.name.startsWith(prefix) || command.aliases?.some((alias) => alias.startsWith(prefix)),
  );
}
