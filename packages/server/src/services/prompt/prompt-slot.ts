import { randomUUID } from "node:crypto";

/**
 * A place a preset marker reserves for a block that generation adds later. The assembler emits the token; generation
 * fills it, and every prompt that does not use it drops it.
 */
export interface PromptSlot {
  token: string;
  /** Marks a group message whose only content is this slot, so an empty slot drops the group too. */
  markOnlyGroup(content: string): string;
  /** Puts `block` where the slot is. Returns false when the prompt has no slot. */
  fill(messages: Array<{ content: string }>, block: string): boolean;
  /** Removes an unfilled slot, and any message left with no text, images or files (#9765). */
  strip<T extends { content: string; images?: unknown[]; files?: unknown[] }>(messages: T[]): T[];
}

export function createPromptSlot(name: string): PromptSlot {
  const token = `__MARINARA_${name}_${randomUUID()}__`;
  // Around a preset group that holds nothing but the slot. Filled, the group wraps the block; empty, the whole group
  // goes, so no empty group container is sent.
  const groupNonce = randomUUID();
  const groupStart = `__MARINARA_${name}_GROUP_${groupNonce}_START__`;
  const groupEnd = `__MARINARA_${name}_GROUP_${groupNonce}_END__`;
  const groupSpan = new RegExp(`${groupStart}[\\s\\S]*?${groupEnd}`, "gu");
  const groupMarks = new RegExp(`${groupStart}|${groupEnd}`, "gu");
  return {
    token,
    markOnlyGroup: (content) => `${groupStart}${content}${groupEnd}`,
    fill(messages, block) {
      const slot = messages.find((message) => message.content.includes(token));
      if (!slot) return false;
      slot.content = slot.content.replace(token, () => block).replace(groupMarks, "");
      return true;
    },
    strip(messages) {
      if (!messages.some((message) => message.content.includes(token))) return messages;
      return messages
        .map((message) =>
          message.content.includes(token)
            ? { ...message, content: message.content.replace(groupSpan, "").split(token).join("").trim() }
            : message,
        )
        .filter((message) => message.content.length > 0 || message.images?.length || message.files?.length);
    },
  };
}

/** Where a preset's Memory Recall marker puts recalled memories. */
export const memoryRecallSlot = createPromptSlot("MEMORY_RECALL");

/**
 * #10253: where a preset's Others' Public Faces marker puts `<other characters>` in an Individual Roleplay group chat.
 * Emitted only for a turn that sends the block, and filled per responder after scoping.
 */
export const otherPublicFacesSlot = createPromptSlot("OTHER_PUBLIC_FACES");
