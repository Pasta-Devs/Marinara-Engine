import { PLACEHOLDER_BRANCH_NAME, planBranchNumbers, readBranchNumber, type Chat } from "@marinara-engine/shared";
import { translate } from "../localization/i18n";
import { queryClient } from "./query-client";

export type ChatDisplaySource = {
  name: string;
  metadata?: Chat["metadata"] | string | Record<string, unknown> | null;
};

export function parseChatMetadata(raw: unknown): Record<string, any> {
  if (!raw) return {};
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, any>) : {};
    } catch {
      return {};
    }
  }
  return typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, any>) : {};
}

/**
 * A branch nobody named is stored as "New Branch" (upstream), so every branch read the same (QC panel 2, D10). It
 * shows as "<chat name> · branch N": N is the number the branch was given when it was made, which a deleted branch
 * never changes (p5-25). A branch from before stable numbers that has none stored yet shows its place among the
 * chat's branches by creation, the original being 1 (the server stores that the first time the group changes);
 * without the loaded chat list the number is left out.
 */
function placeholderBranchLabel(chat: ChatDisplaySource): string {
  const source = chat as ChatDisplaySource & { id?: string; groupId?: string | null };
  let n = readBranchNumber(parseChatMetadata(chat.metadata).branchNumber);
  if (n === null && source.id && source.groupId) {
    const chats = queryClient.getQueryData<
      Array<{ id: string; groupId?: string | null; createdAt?: string; metadata?: unknown }>
    >(["chats", "list"]);
    const group = (chats ?? []).filter((candidate) => candidate.groupId === source.groupId);
    n =
      planBranchNumbers(
        group.map((candidate) => ({
          id: candidate.id,
          createdAt: candidate.createdAt,
          metadata: parseChatMetadata(candidate.metadata),
        })),
      ).numbers.get(source.id) ?? null;
  }
  return n === null
    ? translate("chat.branch.autoNameNoNumber", { name: chat.name })
    : translate("chat.branch.autoName", { name: chat.name, n });
}

export function getChatDisplayName(chat: ChatDisplaySource | null | undefined): string {
  if (!chat) return "";
  const metadata = parseChatMetadata(chat.metadata);
  if (typeof metadata.branchName !== "string") return chat.name;

  const branchName = metadata.branchName.trim();
  if (branchName === PLACEHOLDER_BRANCH_NAME) return placeholderBranchLabel(chat);
  // A SillyTavern group chat imports with its file's date ("2024-06-02@21h00m00s") as its branch: that is not a
  // name, so the chat's own name shows (ST-17).
  if (!branchName.replace(TRAILING_CHAT_DATE, "").trim()) return chat.name;
  return branchName;
}

/**
 * A chat's display name split so its "· branch N" end can stay visible while the name itself gives way
 * (QC panel 3, F3). `suffix` is empty for every chat that isn't an unnamed branch.
 */
export function getChatDisplayParts(chat: ChatDisplaySource | null | undefined): { base: string; suffix: string } {
  const full = getChatDisplayName(chat);
  if (!chat) return { base: full, suffix: "" };
  const metadata = parseChatMetadata(chat.metadata);
  const placeholder = typeof metadata.branchName === "string" && metadata.branchName.trim() === PLACEHOLDER_BRANCH_NAME;
  if (!placeholder || !full.startsWith(chat.name) || full === chat.name) return { base: full, suffix: "" };
  return { base: chat.name, suffix: full.slice(chat.name.length).trim() };
}

/** A search hit's chat (QC panel 4 #28): the fields the search sends, read like the chat itself. */
export type SearchHitChat = {
  chatId: string;
  chatName: string;
  chatGroupId?: string | null;
  chatBranchName?: string | null;
  chatBranchNumber?: number | null;
};

function searchHitDisplaySource(hit: SearchHitChat): ChatDisplaySource {
  const metadata: Record<string, unknown> = {};
  if (typeof hit.chatBranchName === "string") metadata.branchName = hit.chatBranchName;
  if (typeof hit.chatBranchNumber === "number") metadata.branchNumber = hit.chatBranchNumber;
  const source: ChatDisplaySource & { id: string; groupId: string | null } = {
    id: hit.chatId,
    name: hit.chatName,
    groupId: hit.chatGroupId ?? null,
    metadata,
  };
  return source;
}

/** A search hit's chat name as the chat list shows it, so a branch reads "<name> · branch 2", not its parent's name. */
export function getSearchHitChatDisplayParts(hit: SearchHitChat): { base: string; suffix: string } {
  return getChatDisplayParts(searchHitDisplaySource(hit));
}

export function getSearchHitChatDisplayName(hit: SearchHitChat): string {
  return getChatDisplayName(searchHitDisplaySource(hit));
}

/** Splits shown text at a kept-visible end (see `getChatDisplayParts`); the head is what may be cut short. */
export function splitAtDisplaySuffix(text: string, suffix: string): [head: string, tail: string] {
  const at = suffix ? text.lastIndexOf(suffix) : -1;
  if (at <= 0) return [text, ""];
  return [text.slice(0, at).trimEnd(), text.slice(at)];
}

export function getConnectedChatDisplayName(chat: ChatDisplaySource | null | undefined): string {
  if (!chat) return "";
  const metadata = parseChatMetadata(chat.metadata);
  if (typeof metadata.branchName === "string" && metadata.branchName.trim() === PLACEHOLDER_BRANCH_NAME) {
    return chat.name;
  }
  return getChatDisplayName(chat);
}

// "pancatfan - 2025-11-25@19h22m33s" (SillyTavern's chat file name, kept on import) or a plain trailing
// " - 2025-11-25" / "2025-11-25 @19h 22m 33s 123ms". Tabs show only the chat's own name.
const TRAILING_CHAT_DATE =
  /\s*(?:[-–—|·,]\s*)?\(?\d{4}-\d{1,2}-\d{1,2}(?:\s*@?\s*\d{1,2}(?:h\s*\d{1,2}m(?:\s*\d{1,2}s)?(?:\s*\d{1,3}ms)?|:\d{2}(?::\d{2})?))?\)?\s*$/u;

/** A chat's name without a date stamp on its end; the name as is when nothing else would be left. */
export function stripChatDateSuffix(name: string): string {
  const stripped = name.replace(TRAILING_CHAT_DATE, "").trim();
  return stripped || name;
}
/** A chat's character ids, from the JSON string or array the server sends (or one bare id). */
export function normalizeChatCharacterIds(value: unknown): string[] {
  const parsed = (() => {
    if (typeof value !== "string") return value;
    try {
      return JSON.parse(value);
    } catch {
      return value.trim() ? [value] : [];
    }
  })();

  return Array.isArray(parsed)
    ? parsed.filter((id): id is string => typeof id === "string" && id.trim().length > 0).map((id) => id.trim())
    : [];
}
