/**
 * The conversation context macros a chat's prompt template can carry: which ones a template asks for, and the deferred
 * {{#if}} relocation conditions that can only be settled once every relocation value is known.
 */
import {
  resolveMacros,
  type ResolveMacroOptions,
  hasDeferredRelocationConditionals,
  collectDeferredRelocationConditionOperands,
  DEFERRED_RELOCATION_CONDITIONAL_TOKEN_RE,
  parseDeferredConditionalPayload,
  selectConditionalPayloadBranch,
  type MacroContext,
} from "@marinara-engine/shared";
import { logger } from "../../lib/logger.js";
import type { GenerationPromptMessage } from "./prompt-message-scope.js";

export type ConversationContextMacroKey =
  "context" | "commands" | "reactRules" | "replyRules" | "memories" | "lorebook" | "aboutMe";
export type ConversationRelocationMacroKey = Exclude<ConversationContextMacroKey, "aboutMe">;
export type ConversationContextMacroSlots = Record<ConversationContextMacroKey, boolean>;

const CONVERSATION_RELOCATION_MACRO_KEYS: readonly ConversationRelocationMacroKey[] = [
  "context",
  "commands",
  "reactRules",
  "replyRules",
  "memories",
  "lorebook",
];

export const EMPTY_CONVERSATION_CONTEXT_MACRO_SLOTS: ConversationContextMacroSlots = {
  context: false,
  commands: false,
  reactRules: false,
  replyRules: false,
  memories: false,
  lorebook: false,
  aboutMe: false,
};

const CONVERSATION_CONTEXT_MACRO_ALIASES: Record<ConversationContextMacroKey, string[]> = {
  context: ["context", "status"],
  commands: ["commands", "commandList"],
  reactRules: ["reactRules", "emojiReact"],
  // Relocates the custom-emoji/sticker "reply" advertisement (the parity gap
  // next to {{reactRules}}); rendered in conversation-custom-assets.ts (#3438).
  // Single macro covering both emoji and sticker reply rules — deliberately no
  // emoji-only/sticker-only aliases, since every alias renders the same block.
  replyRules: ["replyRules"],
  memories: ["memories", "memoryRecall"],
  lorebook: ["lorebook", "lore"],
  // Detection-only slot: when the preset hand-places participant bios via the
  // {{char_about}} / {{persona_about}} field macros, suppress the automatic
  // about-me block so it isn't duplicated (#3436). No placement alias — these
  // field macros are rendered by the shared macro engine's flat pass.
  aboutMe: ["char_about", "persona_about"],
};

function conversationContextMacroPattern(key: ConversationContextMacroKey): RegExp {
  const aliases = CONVERSATION_CONTEXT_MACRO_ALIASES[key].map((alias) => alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(`\\{\\{\\s*(?:${aliases.join("|")})\\s*\\}\\}`, "gi");
}

// Maps a {{#if}} operand (bare `memories` or braced `{{memories}}`) back to its
// relocation key, or null. A quoted literal (`"memories"`) or a dotted/prefixed
// operand (`user.status`) is NOT a reference; About-me fields are excluded (they
// are engine-resolved convo fields, not route-filled). Drives BOTH the defer
// predicate and the token-based slot detection so the two can never disagree —
// which a loose {{#if}}-body regex could not guarantee (#3449).
export function relocationKeyForOperand(operand: string): ConversationRelocationMacroKey | null {
  const normalized = operand
    .trim()
    .replace(/^\{\{\s*|\s*\}\}$/g, "")
    .replace(/^@/, "")
    .trim()
    .toLowerCase();
  if (!normalized) return null;
  for (const key of CONVERSATION_RELOCATION_MACRO_KEYS) {
    if (CONVERSATION_CONTEXT_MACRO_ALIASES[key].some((alias) => alias.toLowerCase() === normalized)) return key;
  }
  return null;
}

export function isRelocationConditionOperand(operand: string): boolean {
  return relocationKeyForOperand(operand) !== null;
}

// Bare-placeholder detection only. Conditional references are OR'd in afterward
// from the ACTUAL deferred tokens (collectDeferredRelocationConditionOperands +
// relocationKeyForOperand), so slot detection stays in lock-step with the defer
// decision — the previous loose regex over `{{#if …}}` bodies over-matched a
// relocation word inside a quoted literal / dotted operand and dropped the
// underlying retrieval (#3449).
export function resolveConversationContextMacroSlots(template: string): ConversationContextMacroSlots {
  const slots: ConversationContextMacroSlots = { ...EMPTY_CONVERSATION_CONTEXT_MACRO_SLOTS };
  for (const key of Object.keys(CONVERSATION_CONTEXT_MACRO_ALIASES) as ConversationContextMacroKey[]) {
    slots[key] = conversationContextMacroPattern(key).test(template);
  }
  return slots;
}

/**
 * Evaluate deferred relocation {{#if}} tokens (encoded during the conversation
 * prompt pass, #3448) now that every relocation value is known, substituting
 * the inner relocation macros ({{memories}} etc.) from the same value map. The
 * values are seeded as variables under every alias spelling so bare and braced
 * operands both resolve. Mutates `messages` in place.
 */
export function decodeDeferredRelocationConditionals(
  messages: GenerationPromptMessage[],
  relocationValues: Partial<Record<ConversationRelocationMacroKey, string>>,
  baseContext: MacroContext,
  options: {
    preserveKeys?: ReadonlySet<ConversationRelocationMacroKey>;
    /** Keeps a block whose condition reads an operand this accepts, such as an Outlet scanned per responder. */
    preserveOperand?: (operand: string) => boolean;
    /** Passed to the selected branch's render, e.g. to keep `{{char}}` for the responder pass in Individual groups. */
    resolveOptions?: Pick<ResolveMacroOptions, "deferCharacterMacros">;
  } = {},
): void {
  if (!messages.some((message) => hasDeferredRelocationConditionals(message.content))) return;

  const relocationVariables: Record<string, string> = {};
  for (const key of CONVERSATION_RELOCATION_MACRO_KEYS) {
    const value = (relocationValues[key] ?? "").trim();
    for (const alias of CONVERSATION_CONTEXT_MACRO_ALIASES[key]) {
      relocationVariables[alias] = value;
      relocationVariables[alias.toLowerCase()] = value;
    }
  }
  const evalContext: MacroContext = {
    ...baseContext,
    variables: { ...baseContext.variables, ...relocationVariables },
    localVariables: { ...baseContext.localVariables },
  };

  for (let index = 0; index < messages.length; index += 1) {
    const message = messages[index]!;
    if (!hasDeferredRelocationConditionals(message.content)) continue;
    messages[index] = {
      ...message,
      content: message.content.replace(DEFERRED_RELOCATION_CONDITIONAL_TOKEN_RE, (match, encoded: string) => {
        const payload = parseDeferredConditionalPayload(encoded);
        if (!payload) {
          logger.error("[generate/conversation] Malformed deferred relocation conditional token; dropping block");
          return "";
        }
        const preserved = collectDeferredRelocationConditionOperands(match).some((operand) => {
          if (options.preserveOperand?.(operand)) return true;
          const key = relocationKeyForOperand(operand);
          return key ? options.preserveKeys?.has(key) === true : false;
        });
        if (preserved) return match;
        const selected = selectConditionalPayloadBranch(payload, evalContext, { trimResult: false });
        return resolveMacros(selected, evalContext, { ...options.resolveOptions, trimResult: false });
      }),
    };
  }
}

export function replaceConversationContextMacro(
  messages: GenerationPromptMessage[],
  key: ConversationContextMacroKey,
  content: string | null | undefined,
): boolean {
  const pattern = conversationContextMacroPattern(key);
  let replaced = false;
  const replacement = content?.trim() ?? "";
  for (let index = 0; index < messages.length; index += 1) {
    const message = messages[index]!;
    pattern.lastIndex = 0;
    if (!pattern.test(message.content)) continue;
    pattern.lastIndex = 0;
    messages[index] = {
      ...message,
      content: message.content.replace(pattern, replacement).trim(),
    };
    replaced = true;
  }
  return replaced;
}
