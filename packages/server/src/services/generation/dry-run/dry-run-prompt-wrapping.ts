// The extension dry run (#10605): its prompt message shape, the wrappers only it adds, and the request values only it
// reads. routes/generate/dry-run-route.ts checks the request; prepare-dry-run.ts builds the prompt.
import type { WrapFormat } from "@marinara-engine/shared";

export type DryRunPromptMessage = {
  id?: string | null;
  role: "system" | "user" | "assistant";
  content: string;
  images?: string[];
  files?: Array<{ type: string; data: string; filename?: string }>;
  contextKind?: "prompt" | "history" | "injection";
  characterId?: string | null;
  personaSnapshotName?: string | null;
  hiddenFromAICharacterIds?: string[];
  conversationStartForCharacterIds?: string[];
  whisperSourceId?: string;
  providerMetadata?: Record<string, unknown>;
};

/** Puts the messages before the first user or assistant turn, or at the end when there is none. */
export function insertBeforeFirstTurn<T extends { role: string }>(messages: T[], ...inserted: T[]): void {
  const firstTurn = messages.findIndex((message) => message.role === "user" || message.role === "assistant");
  messages.splice(firstTurn >= 0 ? firstTurn : messages.length, 0, ...inserted);
}

/** An extension's preset text as the dry run places it: wrapped as `<extension_preset>`, and `""` when blank. */
export function extensionPresetBlock(text: string, wrapFormat: WrapFormat): string {
  const trimmed = text.trim();
  if (!trimmed) return "";
  return wrapFormat === "xml"
    ? `<extension_preset>\n${trimmed}\n</extension_preset>`
    : wrapFormat === "markdown"
      ? `## Extension Preset\n${trimmed}`
      : trimmed;
}

export function wrapConversationHistoryAndLastMessageInPlace(
  messages: DryRunPromptMessage[],
  wrapFormat: WrapFormat,
  opts?: { excludeTrailingImpersonationInstruction?: boolean },
): DryRunPromptMessage[] {
  if (wrapFormat === "none") return messages;

  // NOTE: This function is a dry-run-only compatibility shim for extensions.
  // - In preset mode, the real prompt pipeline may already apply <chat_history>/<last_message>.
  // - Extensions sometimes need the final assistant message wrapped too.
  // So we:
  //   1) Only apply <chat_history>/<last_message> if they are not already present.
  //   2) Additionally wrap the final assistant message (if present) as <last_assistant_message>.
  const hasPresetWrapping = (() => {
    for (const m of messages) {
      const c = m.content ?? "";
      if (wrapFormat === "xml") {
        if (
          c.includes("<last_message>") ||
          c.includes("</last_message>") ||
          c.includes("<chat_history>") ||
          c.includes("</chat_history>") ||
          c.includes("<recent_history>")
        ) {
          return true;
        }
      } else {
        if (c.includes("## Last Message") || c.includes("## Chat History") || c.includes("## Recent History"))
          return true;
      }
    }
    return false;
  })();

  const lastNonInstructionIdx = (() => {
    // Exclude the impersonation instruction (if present) from "conversation" selection.
    // This should be driven by explicit route state, not content sniffing.
    if (opts?.excludeTrailingImpersonationInstruction && messages.length > 0) {
      return messages.length - 2;
    }
    // No special exclusion requested: treat full array as the conversation candidate.
    return messages.length - 1;
  })();

  const historyIndexes = messages
    .map((message, index) => (message.contextKind === "history" ? index : -1))
    .filter((index) => index >= 0);
  const convoStart = historyIndexes[0] ?? messages.findIndex((m) => m.role === "user" || m.role === "assistant");
  if (convoStart < 0 || lastNonInstructionIdx < convoStart) return messages;

  const convoEnd = (() => {
    if (historyIndexes.length > 0) return historyIndexes[historyIndexes.length - 1]!;
    for (let i = lastNonInstructionIdx; i >= convoStart; i--) {
      const r = messages[i]!.role;
      if (r === "user" || r === "assistant") return i;
    }
    return -1;
  })();
  if (convoEnd < 0) return messages;

  // Copy so we can modify message contents in-place (aligns with marker-expander behavior).
  const out = messages.map((m) => ({ ...m }));

  const convoLen = convoEnd - convoStart + 1;
  if (convoLen <= 0) return messages;

  // Replicate the preset marker-expander behavior:
  // - Find the final message in the conversation slice
  // - Wrap everything before that as chat_history
  // - Wrap that final message as last_message
  const lastMessageIdx = convoEnd;
  const historyStartIdx = convoStart;
  const historyEndIdx = lastMessageIdx - 1;

  // 1) Only apply the normal preset-style wrapping if it's not already present.
  if (!hasPresetWrapping) {
    if (wrapFormat === "xml") {
      if (historyEndIdx >= historyStartIdx) {
        out[historyStartIdx] = {
          ...out[historyStartIdx]!,
          content: `<chat_history>\n${out[historyStartIdx]!.content}`,
        };
        out[historyEndIdx] = { ...out[historyEndIdx]!, content: `${out[historyEndIdx]!.content}\n</chat_history>` };
      }
      out[lastMessageIdx] = {
        ...out[lastMessageIdx]!,
        content: `<last_message>\n${out[lastMessageIdx]!.content}\n</last_message>`,
      };
    } else if (wrapFormat === "markdown") {
      if (historyEndIdx >= historyStartIdx) {
        out[historyStartIdx] = {
          ...out[historyStartIdx]!,
          content: `## Chat History\n${out[historyStartIdx]!.content}`,
        };
      }
      out[lastMessageIdx] = { ...out[lastMessageIdx]!, content: `## Last Message\n${out[lastMessageIdx]!.content}` };
    }
  }

  // 2) Additionally wrap the final assistant turn (if the conversation ends with assistant).
  // This is extension-oriented and intentionally NOT part of the standard preset pipeline.
  const lastMessageMarkerIdx = (() => {
    for (let i = convoStart; i <= convoEnd; i++) {
      const c = out[i]!.content ?? "";
      if (wrapFormat === "xml") {
        if (c.includes("<last_message>") || c.includes("</last_message>")) return i;
      } else {
        if (c.includes("## Last Message")) return i;
      }
    }
    return -1;
  })();

  const assistantToWrapIdx = (() => {
    // Older preset mode wrapped the last user message, leaving assistant replies unwrapped.
    // Prefer wrapping any assistant after an existing last_message marker for compatibility.
    if (lastMessageMarkerIdx >= 0) {
      for (let i = convoEnd; i > lastMessageMarkerIdx; i--) {
        if (out[i]!.role === "assistant") return i;
      }
      return -1;
    }

    // Fallback: if there is no last_message marker, just wrap the final assistant turn.
    if (out[convoEnd]!.role === "assistant") return convoEnd;
    return -1;
  })();

  if (assistantToWrapIdx >= 0) {
    // Pin the assistant message we intend to wrap, because we may reorder messages.
    const assistantMessageRef = out[assistantToWrapIdx]!;

    // If tracker context ended up *after* the assistant we want to tag, move it
    // before the assistant so the final assistant tag remains the tail of convo.
    //
    // This is a dry-run-only shim for extension previews. Tracker context is an
    // injection outside chat history, not part of the conversation slice.
    const isTrackerContextMessage = (m: DryRunPromptMessage): boolean => {
      if (m.contextKind !== "injection" && m.role !== "system") return false;
      const c = (m.content ?? "").trimStart();
      if (wrapFormat === "xml") return c.startsWith("<context>") || c.includes("\n</context>");
      return c.startsWith("# Context\n*(Established state as of the last message.");
    };

    const trackerIndicesAfter: number[] = [];
    for (let i = assistantToWrapIdx + 1; i < out.length; i++) {
      if (isTrackerContextMessage(out[i]!)) trackerIndicesAfter.push(i);
    }
    if (trackerIndicesAfter.length > 0) {
      const trackerMessages = trackerIndicesAfter.map((i) => out[i]!);
      for (let i = trackerIndicesAfter.length - 1; i >= 0; i--) {
        out.splice(trackerIndicesAfter[i]!, 1);
      }
      out.splice(assistantToWrapIdx, 0, ...trackerMessages);
    }

    const effectiveAssistantIdx = out.indexOf(assistantMessageRef);
    if (effectiveAssistantIdx < 0) return out;

    const c = out[effectiveAssistantIdx]!.content ?? "";
    const alreadyHasLastAssistant =
      wrapFormat === "xml"
        ? c.includes("<last_assistant_message>") || c.includes("</last_assistant_message>")
        : c.includes("## Last Assistant Message");
    if (!alreadyHasLastAssistant) {
      out[effectiveAssistantIdx] =
        wrapFormat === "xml"
          ? { ...out[effectiveAssistantIdx]!, content: `<last_assistant_message>\n${c}\n</last_assistant_message>` }
          : { ...out[effectiveAssistantIdx]!, content: `## Last Assistant Message\n${c}` };
    }
  }

  return out;
}

export function parsePresetChoices(value: unknown): Record<string, string | string[]> | null {
  if (!value) return null;
  try {
    const parsed = typeof value === "string" ? JSON.parse(value) : value;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const out: Record<string, string | string[]> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === "string") out[k] = v;
      else if (Array.isArray(v) && v.every((x) => typeof x === "string")) out[k] = v as string[];
    }
    return out;
  } catch {
    return null;
  }
}
