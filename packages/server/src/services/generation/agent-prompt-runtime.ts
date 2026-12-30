import type { ChatMessage } from "../llm/base-provider.js";

export function resolveCustomWritableLorebookIds(settings: Record<string, unknown>): string[] | null {
  const ids: string[] = [];
  for (const key of ["writableLorebookId", "targetLorebookId"]) {
    const value = settings[key];
    if (typeof value === "string" && value.trim()) ids.push(value.trim());
  }
  const arrayValue = settings.writableLorebookIds;
  if (Array.isArray(arrayValue)) {
    for (const value of arrayValue) {
      if (typeof value === "string" && value.trim()) ids.push(value.trim());
    }
  }
  return ids.length > 0 ? Array.from(new Set(ids)) : null;
}

/** The writer's prompt for an agent that may edit it, whole: the context fit shortens it on a window that is too small. */
export function promptPreviewForAgents(messages: ChatMessage[]): string {
  return messages
    .map(
      (message, index) =>
        `<message index="${index}" role="${message.role}">\n${String(message.content ?? "")}\n</message>`,
    )
    .join("\n\n");
}
