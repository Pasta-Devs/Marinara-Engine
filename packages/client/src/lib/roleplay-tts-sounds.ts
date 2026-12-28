// Roleplay [sound: ...] cues in a reading (#10011). While text to speech reads a reply, each sound plays at the point
// where the character wrote it instead of when its audio arrives. A reply nobody reads plays its sounds as they come.
import { getRoleplayCommandActivity, getRoleplayCommandContentOffset } from "@marinara-engine/shared";
import { parseMessageExtraRecord } from "./chat-message-extra";
import type { TTSSoundCue } from "./tts-service";

const GAME_ASSET_FILE_PREFIX = "/api/game-assets/file/";

/** A sound cue's file as audioManager.playSfx takes it, from the address the server gave it; null for any other. */
export function roleplaySoundPath(url: unknown): string | null {
  if (typeof url !== "string" || !url.startsWith(`${GAME_ASSET_FILE_PREFIX}sfx/`)) return null;
  try {
    return decodeURIComponent(url.slice(GAME_ASSET_FILE_PREFIX.length));
  } catch {
    return null;
  }
}

/** Where a cue is in the text, and its place in the message's command activity. */
type RoleplayCuePlace = { offset: number; index?: number };
export type RoleplaySoundCuePlace = RoleplayCuePlace & { description: string };
/** A line that reads the text or, with `whisper`, a whisper that is not in it, at that place (roleplay-tts-whispers). */
type RoleplayReadLine = { text: string; pauseAfterMs?: number; whisper?: Required<RoleplayCuePlace> };

/** The sound cues of a message that saved their place, each where it is in `text` (the message as read), in order. */
export function roleplaySoundCuePlaces(text: string, extra: unknown): RoleplaySoundCuePlace[] {
  return getRoleplayCommandActivity(parseMessageExtraRecord(extra))
    .flatMap((activity, index) =>
      activity.command.type === "sound" &&
      !activity.deleted &&
      !activity.error &&
      typeof activity.contentOffset === "number"
        ? [
            {
              offset: getRoleplayCommandContentOffset(text, activity),
              index,
              description: activity.command.description,
            },
          ]
        : [],
    )
    .sort((a, b) => a.offset - b.offset);
}

const WORD_CHARACTER = /[\p{L}\p{N}\p{M}]/u;
/** Text that a line can read differently or leave out: bracketed cues and notes, tags, and text effects' names. */
const UNREAD_TEXT =
  /\[[^\]]*\]|<[^>]*>|\{(?:shake|shout|whisper|glow|pulse|wave|flicker|drip|bounce|tremble|glitch|expand):/gi;

type Words = { text: string; at: number[] };

/** The words of `value`, lower-cased, between single spaces, with where in `value` each character came from. */
function wordsOf(value: string): Words {
  const masked = value.replace(UNREAD_TEXT, (match) => " ".repeat(match.length));
  let text = " ";
  const at = [0];
  let index = 0;
  for (const character of masked) {
    if (WORD_CHARACTER.test(character)) {
      const lower = character.toLowerCase();
      text += lower;
      for (let unit = 0; unit < lower.length; unit++) at.push(index);
    } else if (!text.endsWith(" ")) {
      text += " ";
      at.push(index);
    }
    index += character.length;
  }
  if (!text.endsWith(" ")) {
    text += " ";
    at.push(masked.length);
  }
  return { text, at };
}

/** Where each line's words are in `source`, or null for a line that does not read the text word for word. */
function locateLines(source: Words, lines: readonly RoleplayReadLine[]) {
  let cursor = 0;
  return lines.map((line) => {
    if (line.whisper) return null;
    const words = wordsOf(line.text);
    if (!words.text.trim()) return null;
    // Only read dialogues can read tagged lines before the quotes around them, so a line may also come earlier.
    let found = source.text.indexOf(words.text, cursor);
    if (found < 0) found = source.text.indexOf(words.text);
    if (found < 0) return null;
    cursor = Math.max(cursor, found + words.text.length - 1);
    return { found, words };
  });
}

/**
 * Places sound cues among the lines that read `text`. A cue plays before the first line that starts at or after its
 * place, so one inside narration that is not read plays before the next line that is, and one after the last line
 * plays at the end. With `split`, a line the cue falls inside is cut in two between words at the cue, keeping its
 * voice; without it, the cue plays after that line. Returns the lines and, for each place, the line it plays before.
 */
export function placeRoleplaySoundCues<T extends RoleplayReadLine>(
  lines: readonly T[],
  text: string,
  places: readonly RoleplayCuePlace[],
  split = true,
): { lines: T[]; indexes: number[] } {
  if (!places.length) return { lines: [...lines], indexes: [] };
  const source = wordsOf(text);
  const located = locateLines(source, lines);
  const placed: T[] = [];
  const indexes = places.map(() => -1);
  lines.forEach((line, lineIndex) => {
    const { whisper } = line;
    if (whisper) {
      places.forEach((place, placeIndex) => {
        const before =
          place.offset < whisper.offset || (place.offset === whisper.offset && (place.index ?? 0) < whisper.index);
        if (before && indexes[placeIndex]! < 0) indexes[placeIndex] = placed.length;
      });
    }
    const match = located[lineIndex];
    const cuts = new Map<number, number[]>();
    if (match) {
      const start = source.at[match.found + 1]!;
      const end = match.found + match.words.text.length - 1;
      places.forEach((place, placeIndex) => {
        if (indexes[placeIndex]! >= 0) return;
        if (place.offset <= start) {
          indexes[placeIndex] = placed.length;
          return;
        }
        // The first word of this line at or after the cue.
        let word = match.found + 1;
        while (word < end && (source.text[word - 1] !== " " || source.at[word]! < place.offset)) word++;
        if (word >= end) return;
        if (!split) {
          indexes[placeIndex] = placed.length + 1;
          return;
        }
        // Cut at the first space before that word, so punctuation stays with the words before the cue and a bracketed
        // direction with the words after it.
        const wordStart = match.words.at[word - match.found]!;
        const gapStart = match.words.at[word - match.found - 1]!;
        const space = line.text.slice(gapStart, wordStart).search(/\s/u);
        const cut = space >= 0 ? gapStart + space : wordStart;
        cuts.set(cut, [...(cuts.get(cut) ?? []), placeIndex]);
      });
    }
    let from = 0;
    for (const cut of [...cuts.keys()].sort((a, b) => a - b)) {
      placed.push({ ...line, text: line.text.slice(from, cut).trim(), pauseAfterMs: undefined } as T);
      for (const placeIndex of cuts.get(cut)!) indexes[placeIndex] = placed.length;
      from = cut;
    }
    placed.push(from ? { ...line, text: line.text.slice(from).trim() } : line);
  });
  return { lines: placed, indexes: indexes.map((index) => (index < 0 ? placed.length : index)) };
}

type ReceivedSound = { name: string; path: string; held: boolean; play: (path: string) => void };
type MessageSounds = { sounds: ReceivedSound[]; failed: Set<string>; readings: number; cued: Set<string> };

const REMEMBERED_MESSAGES = 50;
const messageSounds = new Map<string, MessageSounds>();
/** The replies an open generation stream saved, whose sounds can still come, with how many streams hold each. */
const streamedReplies = new Map<string, number>();
const waiting = new Set<() => void>();

function soundsOf(messageId: string): MessageSounds {
  let entry = messageSounds.get(messageId);
  if (entry) return entry;
  entry = { sounds: [], failed: new Set(), readings: 0, cued: new Set() };
  messageSounds.set(messageId, entry);
  for (const [id, old] of messageSounds) {
    if (messageSounds.size <= REMEMBERED_MESSAGES) break;
    if (old.readings === 0 && id !== messageId) messageSounds.delete(id);
  }
  return entry;
}

function wakeWaiting(): void {
  for (const check of [...waiting]) check();
}

/** A generation stream is open: sounds still being made for the replies it saves can come until it closes. */
export function openRoleplaySoundStream(): { saved: (messageId: string) => void; close: () => void } {
  const replies = new Set<string>();
  return {
    saved: (messageId) => {
      if (replies.has(messageId)) return;
      replies.add(messageId);
      streamedReplies.set(messageId, (streamedReplies.get(messageId) ?? 0) + 1);
    },
    close: () => {
      for (const id of replies) {
        const left = (streamedReplies.get(id) ?? 1) - 1;
        if (left > 0) streamedReplies.set(id, left);
        else streamedReplies.delete(id);
      }
      replies.clear();
      wakeWaiting();
    },
  };
}

/** A sound cue's audio arrived. A reading that holds its message plays it in place; otherwise it plays now. */
export function receiveRoleplaySound(
  messageId: string,
  name: string,
  path: string,
  play: (path: string) => void,
): void {
  const entry = soundsOf(messageId);
  const held = entry.readings > 0;
  entry.sounds.push({ name, path, held, play });
  if (!held) play(path);
  wakeWaiting();
}

/** A sound cue's audio could not be made, so a reading waiting for it goes on without it. */
export function failRoleplaySound(messageId: string, name: string): void {
  soundsOf(messageId).failed.add(name);
  wakeWaiting();
}

/**
 * Holds the sounds of these messages for a reading of them, from before its lines are ready until the returned
 * release. A held sound that the reading has no place for then plays, as it would have without the reading.
 */
export function holdRoleplaySounds(messageIds: readonly string[]): () => void {
  for (const id of messageIds) soundsOf(id).readings += 1;
  let holding = true;
  return () => {
    if (!holding) return;
    holding = false;
    for (const id of messageIds) {
      const entry = messageSounds.get(id);
      if (!entry || (entry.readings = Math.max(0, entry.readings - 1)) > 0) continue;
      for (const sound of entry.sounds) {
        if (sound.held && !entry.cued.has(sound.name)) sound.play(sound.path);
        sound.held = false;
      }
      entry.cued.clear();
    }
  };
}

/** A sound's file once it has come, or null when it failed, or has not come and no open stream can still bring it. */
function soundReady(messageId: string, name: string, saved: string | null): Promise<string | null> {
  return new Promise((resolve) => {
    const check = () => {
      const entry = messageSounds.get(messageId);
      const path = entry?.sounds.find((sound) => sound.name === name)?.path ?? saved;
      if (!path && !entry?.failed.has(name) && streamedReplies.has(messageId)) return;
      waiting.delete(check);
      resolve(path);
    };
    waiting.add(check);
    check();
  });
}

/**
 * The sound cues of a message for a reading of it: `requests` are its lines, already cut at the cues by
 * placeRoleplaySoundCues, and `firstIndex` is where they start in the reading. Each cue's sound is the one saved
 * with the message or received for it; one still being made is waited for while the stream that saved the message
 * is open, unless it fails.
 */
export function roleplayTTSSoundCues(args: {
  message: { id: string; extra?: unknown };
  text: string;
  requests: readonly RoleplayReadLine[];
  firstIndex?: number;
  play: (path: string) => void;
}): TTSSoundCue[] {
  const extra = parseMessageExtraRecord(args.message.extra);
  const places = roleplaySoundCuePlaces(args.text, extra);
  if (!places.length) return [];
  const { indexes } = placeRoleplaySoundCues(args.requests, args.text, places, false);
  const attachments: unknown[] = Array.isArray(extra.attachments) ? extra.attachments : [];
  const entry = soundsOf(args.message.id);
  return places.map(({ description }, index) => {
    if (entry.readings > 0) entry.cued.add(description);
    const saved = attachments.find(
      (item): item is { url: string } =>
        !!item &&
        typeof item === "object" &&
        (item as Record<string, unknown>).roleplaySound === true &&
        (item as Record<string, unknown>).name === description &&
        roleplaySoundPath((item as Record<string, unknown>).url) !== null,
    );
    return {
      index: (args.firstIndex ?? 0) + indexes[index]!,
      ready: soundReady(args.message.id, description, saved ? roleplaySoundPath(saved.url) : null).then((path) =>
        path ? () => args.play(path) : null,
      ),
    };
  });
}
