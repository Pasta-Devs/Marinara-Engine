import type { SessionSummary, MultiplayerStoredRoom } from "@marinara-engine/shared";
import { hostsLiveRoom, assertSoloGameSettled } from "../multiplayer/generation-policy.js";
import { normalizeStoredSessionSummaries } from "./session-conclusion.js";
import { trimmedStringOrNull } from "../../utils/large-json.js";
import { type StoredChatRecord, parseMeta } from "./game-chat-records.js";

function normalizeRecapBeat(text: string | null | undefined): string {
  if (!text) return "";

  return text
    .replace(/\[(?:\/)?[^\]]+\]/g, "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/\*(.*?)\*/g, "$1")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Create a "Previously on..." recap narration prompt for the GM
 * when starting a new session.
 */
export function buildRecapPrompt(summaries: SessionSummary[], latestEndingBeat?: string | null): string {
  const latest = summaries[summaries.length - 1];
  if (!latest) return "";

  const cleanedEndingBeat = normalizeRecapBeat(latestEndingBeat);

  return [
    `Write a dramatic "Previously on..." recap for the players.`,
    `Base it on this session summary:`,
    ``,
    latest.summary,
    ``,
    ...(latest.resumePoint ? [`Resume point: ${latest.resumePoint}`] : []),
    `Party dynamics: ${latest.partyDynamics}`,
    `Party state: ${latest.partyState}`,
    `Key discoveries: ${latest.keyDiscoveries.join(", ")}`,
    ...(latest.characterMoments?.length ? [`Character moments: ${latest.characterMoments.join("; ")}`] : []),
    ...(latest.littleDetails?.length ? [`Little details to recall: ${latest.littleDetails.join("; ")}`] : []),
    ...(latest.npcUpdates?.length ? [`NPC updates: ${latest.npcUpdates.join("; ")}`] : []),
    ...(latest.nextSessionRequest ? [`Player request for the next session: ${latest.nextSessionRequest}`] : []),
    ...(latest.statsSnapshot && Object.keys(latest.statsSnapshot).length > 0
      ? [`Stats snapshot: ${JSON.stringify(latest.statsSnapshot)}`]
      : []),
    ...(cleanedEndingBeat
      ? [
          ``,
          `The final narrated beat immediately before the session ended was:`,
          cleanedEndingBeat,
          `Use that ending beat to anchor the opening situation precisely so the new session starts from the right place.`,
        ]
      : []),
    ``,
    `Write 2–3 paragraphs of engaging recap narration. End with a hook that transitions into the new session.`,
  ].join("\n");
}

// Check again under the write queue: a move may have arrived while the GM was summarizing.
export const assertRoundFinished = (
  metadata: Record<string, unknown>,
  source = metadata,
  repairRoundId?: string | null,
) => {
  const room = hostsLiveRoom(metadata) ? (metadata.multiplayer as MultiplayerStoredRoom) : undefined;
  if (repairRoundId !== undefined && repairRoundId !== (room?.round?.id ?? null))
    throw Object.assign(new Error("The shared round changed. Generate a new session summary."), { statusCode: 409 });
  if (!hostsLiveRoom(source)) return;
  const previous = source.multiplayer as MultiplayerStoredRoom;
  if (
    !room ||
    metadata.gameActiveState === "combat" ||
    room.generation !== "idle" ||
    room.round?.phase !== "collecting" ||
    room.round.id !== previous.round?.id ||
    Object.keys(room.round.submissions).length > 0 ||
    metadata.multiplayerGamePending
  )
    throw Object.assign(new Error("Finish the shared round before ending this session."), { statusCode: 409 });
  if (metadata !== source && JSON.stringify(metadata.gameCharacterCards) !== JSON.stringify(source.gameCharacterCards))
    throw Object.assign(new Error("A character sheet changed. Try ending the session again."), { statusCode: 409 });
  return room;
};

export const findSessionSummaryForNumber = (
  summaries: SessionSummary[],
  sessionNumber: number,
): SessionSummary | null => summaries.find((summary) => summary.sessionNumber === sessionNumber) ?? null;

export const getAlreadyConcludedSummary = (meta: Record<string, unknown>): SessionSummary | null => {
  if (meta.gameSessionStatus !== "concluded") return null;
  const summaries = normalizeStoredSessionSummaries(meta.gamePreviousSessionSummaries);
  const sessionNumber = typeof meta.gameSessionNumber === "number" ? meta.gameSessionNumber : summaries.length;
  return findSessionSummaryForNumber(summaries, sessionNumber) ?? summaries.at(-1) ?? null;
};

const isGameSessionBranch = (meta: Record<string, unknown>): boolean => trimmedStringOrNull(meta.branchName) !== null;

const gameSessionNumberFromMeta = (meta: Record<string, unknown>): number =>
  typeof meta.gameSessionNumber === "number" && Number.isFinite(meta.gameSessionNumber) ? meta.gameSessionNumber : 0;

const compareGameSessions = (a: NonNullable<StoredChatRecord>, b: NonNullable<StoredChatRecord>): number => {
  const ma = parseMeta(a.metadata);
  const mb = parseMeta(b.metadata);
  const sessionDiff = gameSessionNumberFromMeta(ma) - gameSessionNumberFromMeta(mb);
  if (sessionDiff !== 0) return sessionDiff;
  const updatedA = Date.parse(String(a.updatedAt ?? "")) || 0;
  const updatedB = Date.parse(String(b.updatedAt ?? "")) || 0;
  return updatedA - updatedB;
};

export const selectSessionForNextStart = (
  sessions: NonNullable<StoredChatRecord>[],
  sourceChatId?: string,
): NonNullable<StoredChatRecord> | null => {
  const gameSessions = sessions.filter((c) => (c.mode as string) === "game");
  let sourceSession = sourceChatId ? gameSessions.find((session) => session.id === sourceChatId) : null;
  if (sourceChatId && !sourceSession) {
    throw new Error("Requested source session was not found in this game");
  }
  // Follow this party on a retry, even if a separate solo session has a higher session number.
  const sourceMeta = sourceSession ? parseMeta(sourceSession.metadata) : {};
  const sourceRoom = sourceMeta.multiplayer as MultiplayerStoredRoom | undefined;
  let soloOrigin = sourceMeta.gameSoloOriginChatId;
  if (sourceSession && sourceRoom?.role === "host") {
    if (sourceRoom.status !== "ended") return sourceSession;
    // Stopping the room ends every binding, but a retry still belongs to the newest session in that party.
    const party = gameSessions.filter((session) => {
      const meta = parseMeta(session.metadata);
      const room = meta.multiplayer as MultiplayerStoredRoom | undefined;
      return (
        room?.role === "host" &&
        room.roomId === sourceRoom.roomId &&
        room.epoch === sourceRoom.epoch &&
        !isGameSessionBranch(meta)
      );
    });
    sourceSession = party.sort(compareGameSessions).at(-1) ?? sourceSession;
    const latest = parseMeta(sourceSession.metadata);
    if (hostsLiveRoom(latest)) return sourceSession;
    assertSoloGameSettled(latest);
    soloOrigin = sourceSession.id;
  } else if (sourceSession && (sourceRoom || sourceMeta.multiplayerSetup)) {
    return sourceSession;
  }

  // A settled host may continue alone. Keep its retries separate from unrelated solo chats in this group.
  const candidates = sourceSession
    ? gameSessions.filter((session) => {
        const meta = parseMeta(session.metadata);
        return !meta.multiplayer && !meta.multiplayerSetup && meta.gameSoloOriginChatId === soloOrigin;
      })
    : gameSessions;
  const canonicalSessions = candidates.filter((session) => !isGameSessionBranch(parseMeta(session.metadata)));
  const orderedSessions = (canonicalSessions.length > 0 ? canonicalSessions : candidates).sort(compareGameSessions);
  let selected = orderedSessions.at(-1) ?? sourceSession ?? null;

  if (sourceSession) {
    const sourceNumber = gameSessionNumberFromMeta(parseMeta(sourceSession.metadata));
    const selectedNumber = selected ? gameSessionNumberFromMeta(parseMeta(selected.metadata)) : 0;
    if (!selected || sourceNumber >= selectedNumber) {
      selected = sourceSession;
    }
  }

  return selected;
};
