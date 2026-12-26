// The chats whose characters may write first in the background, and when to ask the server for them.
import type { QueryClient } from "@tanstack/react-query";
import { api, ApiError } from "../lib/api-client";
import { shouldSuppressAutonomousMessages } from "../lib/user-status";
import { useUIStore } from "../stores/ui.store";
import { chatListQuery } from "./use-chats";

export interface RawChat {
  id: string;
  name: string;
  mode?: string;
  metadata?: string | Record<string, unknown>;
}

/**
 * Parse chat metadata safely from either a JSON string or an object.
 */
export function parseMeta(chat: RawChat): Record<string, unknown> {
  const raw = chat.metadata;
  if (!raw) return {};
  return typeof raw === "string" ? JSON.parse(raw) : raw;
}

/** A Conversation chat with check-ins on, Professor Mari's own chat left out, as the server picks them. */
function hasCheckInsOn(chat: RawChat): boolean {
  if (chat.mode !== "conversation") return false;
  try {
    const meta = parseMeta(chat);
    return meta.internalAssistant !== "professor-mari" && !!meta.autonomousMessages;
  } catch {
    return false;
  }
}

/** Whether the app holds a chat list, not one marked out of date, in which no chat has check-ins on. */
function knowsOfNoCheckIns(qc: QueryClient): boolean {
  const list = qc.getQueryState<RawChat[]>(chatListQuery.queryKey);
  return !!list?.data && !list.isInvalidated && !list.data.some(hasCheckInsOn);
}

// A chat that got check-ins on another device changes only the server's list, and nothing refetches the held one while
// the window is left alone. So the server is still asked this often, and on every tick while it names a chat.
const CANDIDATES_RECHECK_MS = 5 * 60_000;
let askAnywayAt = CANDIDATES_RECHECK_MS;

/** The poll's candidates. Without a chat that has check-ins on there is nothing to ask the server for. */
export async function pollAutonomousCandidates(
  qc: QueryClient,
  now = performance.now(),
): Promise<Array<{ id: string }>> {
  // On Do Not Disturb every tick asks: the server hears of it only from the poll's report for each chat it names, and
  // would send its own check-in in a chat that another device switched on.
  const doNotDisturb = shouldSuppressAutonomousMessages(useUIStore.getState().userStatus);
  if (!doNotDisturb && now < askAnywayAt && knowsOfNoCheckIns(qc)) return [];
  const candidates = await fetchAutonomousCandidates(qc);
  askAnywayAt = candidates.length > 0 ? 0 : now + CANDIDATES_RECHECK_MS;
  return candidates;
}

/**
 * Fetch the ids of chats eligible for background autonomous messaging.
 *
 * Prefers the lightweight server-filtered endpoint (#4704). Falls back to the
 * app's cached chat list with local filtering when the endpoint is missing or
 * returns an unexpected shape (an older server routes the path to GET /:id),
 * so a new client against an old server keeps working instead of going
 * silently dead. A definitive 404 latches the fallback for the session so we
 * don't pay a guaranteed-404 round-trip on every tick; transient errors keep
 * retrying, and a page reload after a server upgrade resets the latch.
 */
let candidatesEndpointUnavailable = false;

async function fetchAutonomousCandidates(qc: QueryClient): Promise<Array<{ id: string }>> {
  if (!candidatesEndpointUnavailable) {
    try {
      const candidates = await api.get<Array<{ id: string }>>("/chats/autonomous-candidates");
      if (Array.isArray(candidates) && candidates.every((entry) => entry && typeof entry.id === "string")) {
        return candidates;
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        candidatesEndpointUnavailable = true;
        console.debug(
          "[background-autonomous] Server predates /chats/autonomous-candidates; using legacy chat-list polling",
        );
      }
      // Fall through to the legacy path either way.
    }
  }
  const allChats: RawChat[] = await qc.fetchQuery({ ...chatListQuery, retry: false });
  return allChats.filter((chat) => {
    if (!hasCheckInsOn(chat)) return false;
    const meta = parseMeta(chat);
    return !meta.multiplayerSetup && !meta.multiplayer;
  });
}
