import type { ChatMode } from "@marinara-engine/shared";

// The chat and settings profile key tables live here, away from their hooks, so other hooks (presets) can
// invalidate them without loading hooks/use-chats.ts and everything it pulls in.

export const chatKeys = {
  all: ["chats"] as const,
  list: () => [...chatKeys.all, "list"] as const,
  detail: (id: string) => [...chatKeys.all, "detail", id] as const,
  /** Under `detail`, so a chat refetch also refreshes which lorebooks packages handle. */
  lorebookClaims: (id: string) => [...chatKeys.detail(id), "lorebookClaims"] as const,
  messages: (chatId: string) => [...chatKeys.all, "messages", chatId] as const,
  /** Under `messages`, so whatever refreshes the transcript refreshes this count too. */
  summaryBacklog: (chatId: string, coverageKey: string) =>
    [...chatKeys.messages(chatId), "summaryBacklog", coverageKey] as const,
  /** Under `messages`, so an edit, swipe or delete rechecks which summaries no longer match their messages. */
  summaryStale: (chatId: string, entriesKey: string) =>
    [...chatKeys.messages(chatId), "summaryStale", entriesKey] as const,
  messageCount: (chatId: string) => [...chatKeys.all, "messageCount", chatId] as const,
  trash: (chatId: string) => [...chatKeys.all, "trash", chatId] as const,
  messagePeek: (chatId: string) => [...chatKeys.all, "messagePeek", chatId] as const,
  messageSearch: (chatId: string) => [...chatKeys.all, "messageSearch", chatId] as const,
  professorMari: () => [...chatKeys.all, "professorMari"] as const,
  personaAttributions: (chatId: string) => [...chatKeys.all, "personaAttributions", chatId] as const,
  memories: (chatId: string) => [...chatKeys.all, "memories", chatId] as const,
  notes: (chatId: string) => [...chatKeys.all, "notes", chatId] as const,
  influences: (chatId: string) => [...chatKeys.all, "influences", chatId] as const,
  group: (groupId: string) => [...chatKeys.all, "group", groupId] as const,
  /** Under `group`, so anything that invalidates a group (branching, deleting) redraws its graph too. */
  branchGraph: (groupId: string) => [...chatKeys.group(groupId), "branchGraph"] as const,
};

/** Chat settings profiles (legacy hook/route names retain "ChatPreset"). */
export const chatPresetKeys = {
  all: ["chat-presets"] as const,
  list: (mode?: ChatMode | null) => [...chatPresetKeys.all, "list", mode ?? "all"] as const,
};
