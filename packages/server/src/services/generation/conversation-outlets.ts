/**
 * Lorebook Outlets for the Conversation prompt.
 *
 * A Conversation prompt is rendered before its lorebook scan runs, and in an Individual group chat each responder is
 * scanned later still, so `{{outlet::name}}` cannot read the scan's Outlets while the prompt renders. The prompt is
 * rendered with a placeholder for each Outlet instead, and the placeholders are filled once the scan is known
 * (#10934). Outlet text is put in after every macro pass, as the macro engine does, so an Outlet entry can never call
 * another Outlet. An `{{#if}}` that tests an Outlet is deferred (`isOutletConditionOperand`) and decoded with
 * `scannedContext`, because a placeholder is never empty.
 */
import type { MacroContext } from "@marinara-engine/shared";

export type ConversationOutlets = {
  /** `context` for a render of the Conversation prompt: it answers every `{{outlet::…}}` with a placeholder. */
  macroContext(context: MacroContext): MacroContext;
  /** `context` for a pass after the scan, such as the deferred `{{#if}}` decode: Outlets read as their scanned text. */
  scannedContext(context: MacroContext, outlets: Readonly<Record<string, string>> | undefined): MacroContext;
  /**
   * Fills the placeholders a `{{setvar}}` stored in `context`'s variables, in place, so none is saved with the chat:
   * the next request's placeholders differ.
   */
  settleVariables(context: MacroContext, outlets: Readonly<Record<string, string>> | undefined): void;
  /** Replaces every placeholder in `content` with its Outlet's text, or nothing for an Outlet with no active entry. */
  fill(content: string, outlets: Readonly<Record<string, string>> | undefined): string;
  /**
   * The text of the Outlets the prompt never names, joined in the scan's order. It goes into the Lore block, so a
   * Conversation prompt without the macro still gets the entries.
   */
  unplaced(outlets: Readonly<Record<string, string>> | undefined): string;
};

/**
 * `template` is the Conversation prompt as written. An Outlet it names counts as placed even inside an `{{#if}}` that
 * turns out false, as in a preset section, so only an Outlet the prompt never mentions falls back into Lore. An Outlet
 * a macro pulls in, such as one in a persona description, counts once the render reads it.
 */
export function deferConversationOutlets(template: string): ConversationOutlets {
  // Only has to differ from text a person could type, so no crypto (server files avoid Node for the phone app).
  const nonce = Math.random().toString(36).slice(2, 12).padEnd(10, "0");
  const names: string[] = [];
  const indexes = new Map<string, number>();
  const placeholder = (name: string) => {
    let index = indexes.get(name);
    if (index === undefined) {
      index = names.push(name) - 1;
      indexes.set(name, index);
    }
    return `__MARINARA_OUTLET_${nonce}_${index}__`;
  };
  // The same names the preset assembler reads from a section (`assembler.ts`), trimmed as the macro engine trims them.
  for (const match of template.matchAll(/\{\{outlet::([^{}]+?)\}\}/gi)) {
    const name = match[1]!.trim();
    if (name) placeholder(name);
  }
  const pattern = new RegExp(`__MARINARA_OUTLET_${nonce}_(\\d+)__`, "g");
  const scannedText = (name: string, scanned: Readonly<Record<string, string>> | undefined) =>
    scanned && Object.hasOwn(scanned, name) ? scanned[name]! : "";
  // The macro engine checks an Outlet with hasOwnProperty, then reads it, so both answer for any name. Every read
  // counts the name as placed.
  const outletsAnswering = (answer: (name: string) => string) =>
    new Proxy({} as Record<string, string>, {
      get: (_target, key) => (typeof key === "string" ? answer(key) : undefined),
      getOwnPropertyDescriptor: (_target, key) =>
        typeof key === "string"
          ? { value: answer(key), writable: false, enumerable: true, configurable: true }
          : undefined,
    });
  const outlets = outletsAnswering(placeholder);
  const fill = (content: string, scanned: Readonly<Record<string, string>> | undefined) =>
    content.replace(pattern, (_match, index: string) => {
      const name = names[Number(index)];
      return name === undefined ? "" : scannedText(name, scanned);
    });

  return {
    macroContext: (context) => ({ ...context, outlets }),
    scannedContext: (context, scanned) => ({
      ...context,
      outlets: outletsAnswering((name) => {
        placeholder(name);
        return scannedText(name, scanned);
      }),
    }),
    settleVariables: (context, scanned) => {
      for (const variables of new Set([context.variables, context.localVariables])) {
        if (!variables) continue;
        for (const [key, value] of Object.entries(variables)) {
          if (typeof value === "string" && value.includes("__MARINARA_OUTLET_")) variables[key] = fill(value, scanned);
        }
      }
    },
    fill,
    unplaced: (scanned) =>
      Object.entries(scanned ?? {})
        .filter(([name, text]) => !indexes.has(name) && text.trim())
        .map(([, text]) => text)
        .join("\n"),
  };
}

/** Whether an `{{#if}}` operand reads an Outlet: `{{outlet::name}}` or a bare `outlet::name`. */
export function isOutletConditionOperand(operand: string): boolean {
  return /^(?:\{\{\s*)?outlet::/i.test(operand.trim());
}

/** Fills the Outlet placeholders in every message, leaving untouched messages as they were. */
export function fillConversationOutletMessages<T extends { content: string }>(
  messages: T[],
  deferred: ConversationOutlets | null,
  outlets: Readonly<Record<string, string>> | undefined,
): T[] {
  if (!deferred) return messages;
  return messages.map((message) => {
    const content = deferred.fill(message.content, outlets);
    return content === message.content ? message : { ...message, content };
  });
}

/**
 * An Outlet entry reaches a Conversation prompt at its macro or in the Lore block, so its reference images go too.
 * (Preset chats send them only for an Outlet the prompt used.)
 * ponytail: an Outlet named only inside an `{{#if}}` that turns out false still sends its images; track the filled
 * placeholders if that matters.
 */
export function markConversationOutletImagesUsed<T extends { position: number; outletUsed?: boolean }>(
  entries: T[] | undefined,
): T[] | undefined {
  return entries?.map((entry) => (entry.position === 7 ? { ...entry, outletUsed: true } : entry));
}
