import { getRoleplayWhispers, stripEngineResultBlocks } from "@marinara-engine/shared";
import { parseMessageExtraRecord } from "./chat-message-extra";

export type TTSAutoplayMessage = {
  id: string;
  role: string;
  content: string;
  characterId?: string | null;
  activeSwipeIndex?: number | null;
  extra?: unknown;
};

export const TTS_AUTOPLAY_MESSAGE_READY_EVENT = "marinara:tts-autoplay-message-ready";

export type TTSAutoplayMessageReadyDetail = {
  chatId: string;
  message: TTSAutoplayMessage;
  /** The parts before `message` of a reply split at scene breaks (#7481), read first and in order. */
  earlierMessages?: TTSAutoplayMessage[];
};

export function isTTSUserMessageReady(message: TTSAutoplayMessage, mode?: string): boolean {
  return (
    message.role === "user" &&
    Boolean(message.content.trim()) &&
    parseMessageExtraRecord(message.extra).hiddenFromUser !== true &&
    (mode !== "game" || stripEngineResultBlocks(message.content) === message.content)
  );
}

/** Only a newly committed visible user row is eligible, never a history refresh. */
export function notifyTTSUserMessageReady(chatId: string, message: TTSAutoplayMessage): void {
  if (!isTTSUserMessageReady(message)) return;
  window.dispatchEvent(
    new CustomEvent<TTSAutoplayMessageReadyDetail>(TTS_AUTOPLAY_MESSAGE_READY_EVENT, { detail: { chatId, message } }),
  );
}

/** Auto-play is reading a reply (`pending: true`, sent before the voice loads) or has stopped reading it (`pending:
 *  false`, sent however it ended: played, failed, had no lines, was stopped or superseded). Avatars wait for it. */
export const TTS_AUTOPLAY_VOICE_EVENT = "marinara:tts-autoplay-voice";

export type TTSAutoplayVoiceDetail = {
  chatId: string;
  messageId: string;
  /** One per reading: a regenerated swipe keeps its message id, so the end of the reading it replaced is not its own. */
  readingId: string;
  pending: boolean;
};

let ttsAutoplayReadings = 0;
export const nextTTSAutoplayReadingId = () => `tts-reading-${(ttsAutoplayReadings += 1)}`;

export function findLatestTTSAutoplayMessage<T extends TTSAutoplayMessage>(messages: readonly T[]): T | undefined {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const candidate = messages[index];
    if (candidate && (candidate.role === "assistant" || candidate.role === "narrator")) return candidate;
  }
  return undefined;
}

/** The earlier parts, in order, of a reply split at scene breaks (#7481) whose last part is `last`. */
export function findSplitReplyEarlierParts<T extends TTSAutoplayMessage & { extra?: unknown }>(
  messages: readonly T[],
  last: TTSAutoplayMessage,
): T[] {
  const parts: T[] = [];
  for (let index = messages.findIndex((message) => message.id === last.id) - 1; index >= 0; index -= 1) {
    const candidate = messages[index]!;
    let extra = candidate.extra;
    try {
      if (typeof extra === "string") extra = JSON.parse(extra);
    } catch {
      extra = null;
    }
    if (
      candidate.role !== last.role ||
      candidate.characterId !== last.characterId ||
      (extra as { continuesAfterSceneBreak?: unknown } | null)?.continuesAfterSceneBreak !== true
    )
      break;
    parts.unshift(candidate);
  }
  return parts;
}

export function getTTSAutoplayRevision(message?: TTSAutoplayMessage | null): string | null {
  if (!message) return null;
  // Whispers to the user's persona are read too, and may be all a reply has (#11880).
  const whispers = getRoleplayWhispers(parseMessageExtraRecord(message.extra)).flatMap(({ command, recipient }) =>
    recipient.kind === "persona" ? [command.text] : [],
  );
  if (!message.content.trim() && !whispers.length) return null;
  return JSON.stringify([message.id, message.activeSwipeIndex ?? 0, message.content, ...whispers]);
}

/** Read only a take that is still in the group transcript and is not being replaced. */
export function isCurrentGroupTTSReply(
  queued: readonly TTSAutoplayMessage[],
  pages: readonly (readonly TTSAutoplayMessage[])[] | undefined,
  replacementId?: string,
  hiddenIds?: ReadonlySet<string>,
): boolean {
  if (!pages) return false;
  return queued.every((part) => {
    if (part.id === replacementId || hiddenIds?.has(part.id)) return false;
    for (const page of pages) {
      const current = page.find((row) => row.id === part.id);
      if (current)
        return (
          current.role === part.role &&
          parseMessageExtraRecord(current.extra).hiddenFromUser !== true &&
          getTTSAutoplayRevision(current) === getTTSAutoplayRevision(part)
        );
    }
    return false;
  });
}

export function shouldAutoplayGeneratedTTS(args: {
  beforeRevision: string | null;
  message?: TTSAutoplayMessage | null;
  generationFailed: boolean;
}): boolean {
  if (args.generationFailed) return false;
  const afterRevision = getTTSAutoplayRevision(args.message);
  return afterRevision !== null && afterRevision !== args.beforeRevision;
}

/** Start only the first reply behind a persona early. Even a skipped or failed
 * reply must leave later readings behind the original playback barrier. */
export async function queueTTSReading(
  previous: Promise<void>,
  overlap: boolean,
  read: (waitForTurn?: Promise<void>) => Promise<void>,
) {
  if (!overlap) return previous.then(() => read());
  try {
    await Promise.resolve().then(() => read(previous));
  } finally {
    await previous;
  }
}

/** Warm one clip at a time until playback takes over the same cache keys.
 * Never block the first clip on a later one, or fail playback on a cache miss. */
export async function prepareTTSBeforeTurn<T>(
  previous: Promise<void>,
  lines: readonly T[],
  limit: number,
  prepare: (line: T) => Promise<boolean>,
) {
  let waiting = true;
  const turn = previous.then(() => {
    waiting = false;
  });
  const warm = async () => {
    for (const line of lines.slice(0, limit)) {
      if (!waiting || !(await prepare(line))) break;
    }
  };
  void warm().catch(() => {
    // Normal playback retries a failed speculative request.
  });
  await turn;
}
