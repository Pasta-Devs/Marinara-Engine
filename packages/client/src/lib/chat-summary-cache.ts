import { replaceEqualDeep, type QueryClient } from "@tanstack/react-query";
import { chatKeys } from "./chat-keys";

type ChatLike = { id: string; metadata: unknown };

function isChatLike(value: unknown): value is ChatLike {
  return (
    !!value && typeof value === "object" && typeof (value as { id?: unknown }).id === "string" && "metadata" in value
  );
}

function readMetadata(raw: unknown): Record<string, unknown> | null {
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  return raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
}

/**
 * Keep a chat's cached summary entries through chat writes that leave them out (#10629).
 *
 * Summary entries live in their own table on the server, so only some chat replies carry them: `GET /chats/:id` and
 * the summary routes always do (`[]` when there are none), and other replies (settings saves, renames, Game and party
 * updates) leave the key out. A missing key means "not included", never "none". Without this, a reply without it would
 * empty the Summaries panel, and the panel would turn the chat's compiled `summary` into one made-up legacy entry.
 */
export function withCachedSummaryEntries(queryClient: QueryClient, previous: unknown, next: unknown): unknown {
  if (!isChatLike(next)) return next;
  const nextMetadata = readMetadata(next.metadata);
  if (!nextMetadata || Object.hasOwn(nextMetadata, "summaryEntries")) return next;
  const previousMetadata = isChatLike(previous) && previous.id === next.id ? readMetadata(previous.metadata) : null;
  if (previousMetadata && Object.hasOwn(previousMetadata, "summaryEntries")) {
    return { ...next, metadata: { ...nextMetadata, summaryEntries: previousMetadata.summaryEntries } };
  }
  // Nothing cached to keep. Only a written `summary` can turn into a made-up entry, so only then fetch the full chat.
  if (typeof nextMetadata.summary === "string" && nextMetadata.summary.trim()) {
    queueMicrotask(() => void queryClient.invalidateQueries({ queryKey: chatKeys.detail(next.id), exact: true }));
  }
  return next;
}

/** Route every write to a chat's detail query, fetched or set by hand, through {@link withCachedSummaryEntries}. */
export function keepCachedSummaryEntries(queryClient: QueryClient) {
  queryClient.setQueryDefaults([...chatKeys.all, "detail"], {
    structuralSharing: (previous: unknown, next: unknown) =>
      replaceEqualDeep(previous, withCachedSummaryEntries(queryClient, previous, next)),
  });
}
