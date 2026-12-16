/**
 * Lorebook Outlets for the Conversation prompt.
 *
 * A Conversation prompt is rendered before its lorebook scan runs, and in an Individual group chat each responder is
 * scanned later still, so `{{outlet::name}}` cannot read the scan's Outlets while the prompt renders. The prompt is
 * rendered with a placeholder for each Outlet it reads instead, and the placeholders are filled once the scan is
 * known (#10934). Outlet text is put in after every macro pass, as the macro engine does, so an Outlet entry can
 * never call another Outlet.
 */
import type { MacroContext } from "@marinara-engine/shared";

export type ConversationOutlets = {
  /** The macro context to render the Conversation prompt with: it answers every `{{outlet::…}}` with a placeholder. */
  macroContext: MacroContext;
  /** Replaces every placeholder in `content` with its Outlet's text, or nothing for an Outlet with no active entry. */
  fill(content: string, outlets: Readonly<Record<string, string>> | undefined): string;
  /**
   * The text of the Outlets the prompt did not place, joined in the scan's order. It goes into the Lore block, so a
   * Conversation prompt without the macro still gets the entries.
   */
  unplaced(outlets: Readonly<Record<string, string>> | undefined): string;
};

export function deferConversationOutlets(context: MacroContext): ConversationOutlets {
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
  const pattern = new RegExp(`__MARINARA_OUTLET_${nonce}_(\\d+)__`, "g");
  // The macro engine checks an Outlet with hasOwnProperty, then reads it, so both answer for any name.
  const outlets = new Proxy({} as Record<string, string>, {
    get: (_target, key) => (typeof key === "string" ? placeholder(key) : undefined),
    getOwnPropertyDescriptor: (_target, key) =>
      typeof key === "string"
        ? { value: placeholder(key), writable: false, enumerable: true, configurable: true }
        : undefined,
  });

  return {
    macroContext: { ...context, outlets },
    fill: (content, scanned) =>
      content.replace(pattern, (_match, index: string) => {
        const name = names[Number(index)];
        return name !== undefined && scanned && Object.hasOwn(scanned, name) ? scanned[name]! : "";
      }),
    unplaced: (scanned) =>
      Object.entries(scanned ?? {})
        .filter(([name, text]) => !indexes.has(name) && text.trim())
        .map(([, text]) => text)
        .join("\n"),
  };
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
 * Every Outlet entry ends up in a Conversation prompt, at its macro or in the Lore block, so its reference images go
 * too. (Preset chats send them only for an Outlet the prompt used.)
 */
export function markConversationOutletImagesUsed<T extends { position: number; outletUsed?: boolean }>(
  entries: T[] | undefined,
): T[] | undefined {
  return entries?.map((entry) => (entry.position === 7 ? { ...entry, outletUsed: true } : entry));
}
