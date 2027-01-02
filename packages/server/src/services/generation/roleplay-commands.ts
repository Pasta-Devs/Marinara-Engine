import { currentRoomGeneration } from "../multiplayer/generation-policy.js";
import {
  normalizeCharacterLookupName,
  isRoleplayCommandEnabled,
  isRoleplayCommandAllowed,
  getRoleplayPrivateCommands,
  getRoleplayCommandActivity,
  getRoleplayWhispers,
  getRoleplayDocuments,
  getRoleplayCommandContentOffset,
  placeRoleplayMasks,
  ROLEPLAY_COMMAND_KEYS,
  ROLEPLAY_NARRATOR_NOTES_OWNER,
  normalizeChatSummaryEntries,
  readMessagePrivateNote,
  readMessagePrivateNoteRecipientId,
  type RoleplayCommandKey,
  type RoleplayCommand,
  type RoleplayCommandActivity,
  type RoleplayMask,
  type RoleplayWhisperRecipient,
  type WrapFormat,
  messageSpeakerId,
} from "@marinara-engine/shared";
import {
  directMessageSpans,
  directMessageTagStart,
  parseQuotedParam,
  QUOTE_PAIRS,
  quotedParamRange,
  readDirectMessageTag,
} from "../conversation/character-commands.js";
import { wrapContent } from "../prompt/format-engine.js";
import { parseExtra } from "./prompt-attachments.js";
import { galleryPictureListLines, type GalleryPictureOffer } from "./gallery-picture-command.js";
import {
  dropPromptHistoryMessages,
  WHISPER_ONLY_PLACEHOLDER,
  type GenerationPromptMessage,
} from "./prompt-message-scope.js";

export type { RoleplayCommand } from "@marinara-engine/shared";

const COMMAND_NAMES = [...ROLEPLAY_COMMAND_KEYS, "dismiss_notes", "dismiss_memory"];
const COMMAND_START = new RegExp(`\\[(${COMMAND_NAMES.join("|")})(?=\\s|:|\\]|$)\\s*:?\\s*`, "giu");
const PREFIXES = COMMAND_NAMES.map((name) => `[${name}`);
const MAX_COMMAND_LENGTH = 32_000;
const MASK_START = /^[\s,]*(?:show|truth|known)\s*=/iu;

/** What models read about [mask]. The command's own line, its addition in an Individual group, and the agents' line. */
const MASK_REMINDER =
  '- [mask: show="visible phrase" truth="hidden truth"] puts a phrase into your prose that hides something the user\'s character does not know yet: a name, a disguise, hidden contents or a choice you settle in advance. The user reads only show; you and the appointed narrator keep seeing the truth. Write show so that the sentence reads naturally around it, never hint at the truth outside the command, and drop the mask once the truth is out.';
const MASK_KNOWN_REMINDER =
  ' Add known="name, name" (exact chat character names) for characters who already know the truth.';
const MASK_AGENT_LINE = "In [mask: ...], use show in anything the user sees and truth only to keep track.";
/** A bare `<commands>` or `</commands>`: the prompt's block wrapper, which some models copy into the reply (#10820). */
const COMMANDS_WRAPPER = /<\/?commands\s*>/giu;

/** Whether a Game chat plays music, also while its agents are off. "youtube" is the Music DJ's old id. */
export function usesGameMusicDj(mode: string, metadata: Record<string, unknown>): boolean {
  return (
    mode === "game" &&
    (metadata.gameUseMusicDj === true ||
      metadata.gameUseSpotifyMusic === true ||
      (Array.isArray(metadata.activeAgentIds) && metadata.activeAgentIds.includes("youtube")))
  );
}

/** The agents a chat's Roleplay commands and Game music use, also while its agents are off. */
export function commandAgentIds(mode: string, metadata: Record<string, unknown>): string[] {
  if (usesGameMusicDj(mode, metadata)) return ["spotify"];
  if (mode !== "roleplay") return [];
  const ids: string[] = [];
  if (isRoleplayCommandAllowed(metadata, "illustrate", null)) ids.push("illustrator");
  if (
    isRoleplayCommandEnabled(metadata, "combat") &&
    Array.isArray(metadata.activeAgentIds) &&
    metadata.activeAgentIds.includes("combat")
  )
    ids.push("combat");
  if (isRoleplayCommandAllowed(metadata, "music", null)) ids.push("spotify");
  return ids;
}

/** Drop the wrapper from reply text, never from inside a DM's values (the DM parser reads those later). */
function stripCommandsWrapper(text: string): string {
  let out = "";
  let cursor = 0;
  for (const span of directMessageSpans(text)) {
    out += text.slice(cursor, span.start).replace(COMMANDS_WRAPPER, "") + text.slice(span.start, span.end);
    cursor = span.end;
  }
  return out + text.slice(cursor).replace(COMMANDS_WRAPPER, "");
}

export function roleplayCommandKey(command: RoleplayCommand): RoleplayCommandKey {
  if (command.type === "dismiss_notes") return "notes";
  if (command.type === "dismiss_memory") return "memory";
  return command.type;
}

/** What follows the quote that ends a value: the command's end, punctuation or the next key. */
const VALUE_END = /^\s*(?:$|[^\s\p{L}\p{N}"“”‘’]|\w+\s*=)/u;

/**
 * A mask's end by the quotes its fields are read with, so a bracket in its truth never ends it. -1 when no quote
 * closes a value, or when another mask starts inside one.
 */
function maskEnd(text: string, start: number): number {
  let quote = "";
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    const char = text[i]!;
    if (quote) {
      if (char === "\\") i++;
      else if (char === quote && VALUE_END.test(text.slice(i + 1))) quote = "";
      else if (char === "[" && /^\[mask\b/iu.test(text.slice(i, i + 6))) return -1;
    } else if (char in QUOTE_PAIRS && !VALUE_END.test(text.slice(i + 1))) quote = QUOTE_PAIRS[char]!;
    else if (char === "[") depth++;
    else if (char === "]" && --depth === 0) return i + 1;
  }
  return -1;
}

/**
 * A quote-aware scanner: a note or document may itself contain brackets and newlines. `whole` is false while more of
 * the text may come: a mask whose quotes don't add up ends at its bracket only once nothing more can.
 */
function commandEnd(text: string, start: number, whole = true): number {
  const mask = /^\[mask\b/iu.test(text.slice(start, start + 6));
  if (mask) {
    const end = maskEnd(text, start);
    if (end >= 0 || !whole) return end;
  }
  let quote = "";
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    const char = text[i]!;
    if (quote) {
      if (char === "\\") i++;
      else if (char === quote) quote = "";
    } else if (char === '"' || char === "“" || (mask && char === "‘")) {
      quote = QUOTE_PAIRS[char]!;
    } else if (char === "[") depth++;
    else if (char === "]" && --depth === 0) return i + 1;
  }
  return -1;
}

/** A mask's quoted values, read one after the other, so a key written inside a value is part of that value. */
function readMaskFields(body: string): { show: string; truth: string; known: string } {
  const fields: Record<string, string> = {};
  let rest = body;
  for (let key; (key = /^[\s,]*(\w+)\s*=/u.exec(rest)?.[1]);) {
    const range = quotedParamRange(rest, key);
    if (!range || rest.slice(0, range.start).replace(/[\s,]/gu, "")) break;
    fields[key.toLowerCase()] ||= parseQuotedParam(rest, key)?.trim() ?? "";
    rest = rest.slice(range.end);
  }
  const { show = "", truth = "", known = "" } = fields;
  // The phrase stands in the message, so what a missing quote or a command inside it would bring along is cut. Without
  // a truth, what follows a quote in it may be that truth, so only the text before the quote is safe.
  const safe = truth ? show : /^["“”‘]*(?:[^"“”‘’]|’(?=\p{L}))*/u.exec(show)![0];
  // With one, words such as `known=unknown` are the phrase's own, and only a key with its quote is another field.
  const phrase = safe.split(truth ? /[\s,]*\b(?:truth|known)\s*=\s*["“”‘]/iu : /[\s,]*\b(?:truth|known)\s*=/iu)[0]!;
  return { show: phrase && parseCommands(phrase).content.trim(), truth, known };
}

/** `text` with each [mask: …] in it reduced to its phrase, for text no reply parser reads, such as a rewrite. */
export function showRoleplayMasks(text: string): string {
  return /\[mask/iu.test(text) ? parseCommands(text, "masks").content : text;
}

/** An agent's parsed result with each copied [mask: …] reduced the same way: agents' results reach the user. */
export function showRoleplayMasksIn<T>(result: T): T {
  if (typeof result === "string") return showRoleplayMasks(result) as T;
  if (Array.isArray(result)) return result.map(showRoleplayMasksIn) as T;
  if (!result || typeof result !== "object") return result;
  return Object.fromEntries(
    Object.entries(result).map(([key, value]) => [showRoleplayMasks(key), showRoleplayMasksIn(value)]),
  ) as T;
}

function readCommand(type: string, body: string): RoleplayCommand | null {
  const field = (key: string, limit: number) => {
    // Another command's text can reach the user, as a document or an interrupted line does: only the phrase goes there.
    const value = showRoleplayMasks(parseQuotedParam(body, key)?.trim() ?? "");
    return value.length <= limit ? value : "";
  };
  const content = field("content", type === "notes" ? 8_000 : type === "memory" ? 1_000 : 16_000);
  // Only the Merged narrator's notes name a character; the save loop resolves it (resolveRoleplayNoteOwner).
  // An overlong name is invalid rather than unnamed, so it can't turn into the narrator's own note.
  const noteCharacter = (): { character?: string } | null => {
    const character = parseQuotedParam(body, "character")?.trim() ?? "";
    if (character.length > 200) return null;
    return character ? { character } : {};
  };
  switch (type) {
    case "notes": {
      const target = noteCharacter();
      return content && target ? { type, content, ...target } : null;
    }
    case "dismiss_notes": {
      const target = noteCharacter();
      return target ? { type, ...target } : null;
    }
    case "memory": {
      const id = field("id", 80);
      const target = noteCharacter();
      return id && content && target ? { type, id, content, ...target } : null;
    }
    case "dismiss_memory": {
      const id = field("id", 80);
      const target = noteCharacter();
      return id && target ? { type, id, ...target } : null;
    }
    case "illustrate": {
      const subject = field("subject", 4_000);
      const characters = field("characters", 2_000)
        .split(",")
        .map((name) => name.trim())
        .filter(Boolean);
      return subject ? { type, subject, ...(characters.length ? { characters } : {}) } : null;
    }
    case "video": {
      const subject = field("subject", 4_000);
      const motion = field("motion", 2_000);
      const characters = field("characters", 2_000)
        .split(",")
        .map((name) => name.trim())
        .filter(Boolean);
      return subject
        ? { type, subject, ...(motion ? { motion } : {}), ...(characters.length ? { characters } : {}) }
        : null;
    }
    case "document": {
      const title = field("title", 200);
      return title && content ? { type, title, content, documentType: field("kind", 60) || "document" } : null;
    }
    case "html": {
      const prompt = field("prompt", 2_000);
      return prompt ? { type, prompt } : null;
    }
    case "sound": {
      const description = field("description", 1_000);
      return description ? { type, description } : null;
    }
    case "music": {
      const mood = field("mood", 1_000);
      return mood ? { type, mood } : null;
    }
    case "roll": {
      const notation = field("notation", 80) || field("dice", 80);
      const character = field("character", 200);
      const attribute = field("attribute", 100);
      const numbers: { modifier?: number; dc?: number } = {};
      for (const key of ["modifier", "dc"] as const) {
        const raw = parseQuotedParam(body, key, true);
        if (raw === undefined) continue;
        if (!/^[+-]?\d+$/u.test(raw.trim()) || !Number.isSafeInteger(Number(raw))) return null;
        numbers[key] = Number(raw);
      }
      return notation
        ? {
            type,
            notation,
            reason: field("reason", 500),
            ...(character ? { character } : {}),
            ...(attribute ? { attribute } : {}),
            ...numbers,
          }
        : null;
    }
    case "combat":
      return { type };
    case "interrupt": {
      const part = field("part", 8_000);
      return part ? { type, part } : null;
    }
    case "whisper": {
      const character = field("character", 200);
      const text = field("text", 16_000);
      return character && text ? { type, character, text } : null;
    }
    case "mask": {
      const { show, truth, known } = readMaskFields(body);
      const names = known.length > 2_000 ? [] : known.split(",").flatMap((name) => name.trim() || []);
      return show && truth && show.length <= 1_000 && truth.length <= 4_000
        ? { type, show, truth, ...(names.length ? { known: names } : {}) }
        : null;
    }
    case "gallery": {
      const id = field("id", 80);
      return id ? { type, id } : null;
    }
    default:
      return null;
  }
}

/**
 * `source`: a model's reply holds every command; a person's text only whispers, notes and masks; "masks" reads those
 * alone. Outside a reply, "[mask" is a command when one of its fields follows, or anywhere with `maskOn`: a person may
 * have typed "[mask: on]" as plain text.
 */
function parseCommands(
  text: string,
  source: "reply" | "user" | "masks" = "reply",
  maskOn = false,
): {
  content: string;
  commands: RoleplayCommand[];
  activity: RoleplayCommandActivity[];
  invalid: number;
  roll?: { command: Extract<RoleplayCommand, { type: "roll" }>; start: number; end: number };
  /** Where each command was in `content`, kept apart so only whispers save a place. */
  positions: Map<RoleplayCommandActivity, number>;
} {
  const commands: RoleplayCommand[] = [];
  const activity: RoleplayCommandActivity[] = [];
  const positions = new Map<RoleplayCommandActivity, number>();
  let content = "";
  let cursor = 0;
  let invalid = 0;
  const reply = source === "reply";
  const recordInvalid = (type: string, raw: string) => {
    invalid++;
    if (source !== "user") return;
    const previous = activity.find((item) => item.error === "roleplay.commands.errors.invalidPrivate");
    if (previous) previous.raw += `\n${raw}`;
    else
      activity.push({
        command:
          type === "whisper"
            ? { type: "whisper", character: "", text: "" }
            : type === "mask"
              ? { type: "mask", show: "", truth: "" }
              : { type: "notes", content: "" },
        raw,
        error: "roleplay.commands.errors.invalidPrivate",
      });
  };
  let roll: { command: Extract<RoleplayCommand, { type: "roll" }>; start: number; end: number } | undefined;
  const starts = reply
    ? new RegExp(COMMAND_START)
    : source === "user"
      ? /\[(whisper|notes|mask)(?=\s|:|\]|$)\s*:?\s*/giu
      : /\[(mask)(?=\s|:|\]|$)\s*:?\s*/giu;
  let match: RegExpExecArray | null;
  while ((match = starts.exec(text))) {
    const type = match[1]!.toLowerCase();
    // DMs retain their existing resolver and visible fallback for invalid targets.
    if (type === "dm") continue;
    const bodyStart = match.index + match[0].length;
    if (type === "mask" && !reply && !maskOn && !MASK_START.test(text.slice(bodyStart))) continue;
    content += reply ? stripCommandsWrapper(text.slice(cursor, match.index)) : text.slice(cursor, match.index);
    const end = commandEnd(text, match.index);
    // The phrase stays in the text also when the rest of the command is missing or broken.
    const phrase = type === "mask" ? readMaskFields(text.slice(bodyStart, end < 0 ? undefined : end - 1)).show : "";
    if (end < 0) {
      recordInvalid(type, text.slice(match.index));
      content += phrase;
      cursor = text.length;
      break;
    }
    const body = text.slice(bodyStart, end - 1);
    const command = end - match.index <= MAX_COMMAND_LENGTH ? readCommand(type, body) : null;
    if (command && commands.length < 24) {
      commands.push(command);
      const item = {
        command,
        raw: text.slice(match.index, end),
        ...(command.type === "whisper" || command.type === "mask" ? { contentOffset: content.length } : {}),
      };
      activity.push(item);
      positions.set(item, content.length);
      if (command.type === "roll" && !roll) roll = { command, start: match.index, end };
    } else recordInvalid(type, text.slice(match.index, end));
    content += phrase;
    cursor = end;
    starts.lastIndex = end;
  }
  content += reply ? stripCommandsWrapper(text.slice(cursor)) : text.slice(cursor);
  const lastBracket = content.lastIndexOf("[");
  const suffix = content.slice(lastBracket).toLowerCase();
  if (
    reply &&
    lastBracket >= 0 &&
    suffix !== "[" &&
    PREFIXES.some((prefix) => prefix !== "[dm" && prefix.startsWith(suffix))
  ) {
    recordInvalid("[whisper".startsWith(suffix) ? "whisper" : "notes", content.slice(lastBracket));
    content = content.slice(0, lastBracket);
  }
  return { content, commands, activity, invalid, roll, positions };
}

export function parseRoleplayCommands(text: string) {
  return parseCommands(text);
}

/** User-authored private tags are never public, including disabled, malformed, or unfinished ones. */
export function parseRoleplayUserCommands(text: string, maskOn = false) {
  return parseCommands(text, "user", maskOn);
}

/**
 * Preserve per-swipe activities; new user tags can only write notes, mask a phrase or whisper to a current character,
 * or, with `persona` (a character's or narrator's message being edited), to the persona as that message's own can.
 */
export function prepareUserRoleplayCommands(args: {
  content: string;
  extra: Record<string, unknown>;
  metadata: Record<string, unknown>;
  characters: readonly { id: string; name: string }[];
  persona?: { id: string; name: string };
}): { content: string; extra: Record<string, unknown> } {
  const parsed = parseRoleplayUserCommands(args.content, isRoleplayCommandEnabled(args.metadata, "mask"));
  const recipientOf = (name: string) => {
    if (args.persona) return resolveRoleplayWhisperRecipient(name, args.characters, args.persona);
    const recipientName = normalizeCharacterLookupName(name);
    const matches = args.characters.filter(
      (character) => normalizeCharacterLookupName(character.name) === recipientName,
    );
    return matches.length === 1 ? ({ id: matches[0]!.id, kind: "character" } as const) : null;
  };
  if (!parsed.activity.length) return { content: parsed.content, extra: args.extra };
  for (const activity of parsed.activity) {
    if (activity.error) continue;
    if (!isRoleplayCommandEnabled(args.metadata, roleplayCommandKey(activity.command))) {
      activity.error = "roleplay.commands.errors.disabled";
    } else if (activity.command.type === "whisper") {
      const recipient = recipientOf(activity.command.character);
      if (recipient) activity.whisperRecipient = recipient;
      else activity.error = "roleplay.commands.errors.whisperRecipient";
    } else if (activity.command.type === "mask") {
      activity.maskKnownBy = resolveRoleplayMaskKnownBy(activity.command, recipientOf);
    }
    if (activity.command.type === "whisper" || activity.command.type === "mask") {
      const offset = activity.contentOffset ?? parsed.content.length;
      activity.contentAnchor =
        offset === 0 ? parsed.content.slice(0, 80) : parsed.content.slice(Math.max(0, offset - 80), offset);
    }
  }
  return {
    content: parsed.content,
    extra: {
      ...args.extra,
      roleplayCommandActivity: [...getRoleplayCommandActivity(args.extra), ...parsed.activity],
      roleplayPrivateCommands: null,
      roleplayDocuments: null,
    },
  };
}

/**
 * `<`, `<d`, `<dm` or the start of `<commands>` / `</commands>` at the end of a chunk: the next one may make it a
 * tag-form DM command or the copied block wrapper.
 */
function isHeldTagPrefix(text: string): boolean {
  const lower = text.toLowerCase();
  if (!lower) return false;
  if ("<dm".startsWith(lower)) return true;
  const trimmed = lower.trimEnd();
  return ["<commands", "</commands"].some((tag) => tag.startsWith(lower) || trimmed === tag);
}

/** Hold possible prefixes across chunks so private command text never flashes in the chat. */
export class RoleplayCommandStreamFilter {
  private pending = "";
  private dropping = false;
  rollRequested = false;
  constructor(private stopAtRoll = false) {}

  push(chunk: string): string {
    if (this.dropping) return "";
    this.pending += chunk;
    let visible = "";
    while (this.pending) {
      const match = new RegExp(COMMAND_START).exec(this.pending);
      // A DM written as a tag (`<dm: … />`, #10820) is hidden like `[dm: …]`; a `<dm …>` without a
      // character or message is prose and passes through.
      const tagStart = directMessageTagStart(this.pending);
      COMMANDS_WRAPPER.lastIndex = 0;
      const wrapper = COMMANDS_WRAPPER.exec(this.pending);
      if (wrapper && (!match || wrapper.index < match.index) && (tagStart < 0 || wrapper.index < tagStart)) {
        visible += this.pending.slice(0, wrapper.index);
        this.pending = this.pending.slice(wrapper.index + wrapper[0].length);
        continue;
      }
      if (tagStart >= 0 && (!match || tagStart < match.index)) {
        visible += this.pending.slice(0, tagStart);
        this.pending = this.pending.slice(tagStart);
        const tag = readDirectMessageTag(this.pending, 0, false);
        if (tag === "incomplete") {
          if (this.pending.length > MAX_COMMAND_LENGTH) {
            this.dropping = true;
            this.pending = "";
          }
          return visible;
        }
        const end = tag ? tag.end : 1;
        if (!tag?.isCommand) visible += this.pending.slice(0, end);
        this.pending = this.pending.slice(end);
        continue;
      }
      if (match) {
        visible += this.pending.slice(0, match.index);
        this.pending = this.pending.slice(match.index);
        const end = commandEnd(this.pending, 0, false);
        if (end < 0) {
          if (this.pending.length > MAX_COMMAND_LENGTH) {
            this.dropping = true;
            this.pending = "";
          }
          return visible;
        }
        if (match[1]!.toLowerCase() === "mask")
          visible += readMaskFields(this.pending.slice(match[0].length, end - 1)).show;
        this.pending = this.pending.slice(end);
        if (this.stopAtRoll && match[1]!.toLowerCase() === "roll") {
          this.rollRequested = true;
          this.dropping = true;
          this.pending = "";
          return visible;
        }
      } else {
        const lastBracket = this.pending.lastIndexOf("[");
        const suffix = this.pending.slice(lastBracket).toLowerCase();
        const keep =
          lastBracket >= 0 &&
          PREFIXES.some(
            (prefix) =>
              prefix.startsWith(suffix) || (suffix.startsWith(prefix) && /^\s*$/.test(suffix.slice(prefix.length))),
          );
        const lastAngle = this.pending.lastIndexOf("<");
        const keepAngle = lastAngle >= 0 && isHeldTagPrefix(this.pending.slice(lastAngle));
        const holdFrom = Math.min(keep ? lastBracket : Infinity, keepAngle ? lastAngle : Infinity);
        if (holdFrom !== Infinity) {
          visible += this.pending.slice(0, holdFrom);
          this.pending = this.pending.slice(holdFrom);
        } else {
          visible += this.pending;
          this.pending = "";
        }
        break;
      }
    }
    return visible;
  }

  flush(): string {
    // A `<dm …>` still waiting for its `</dm>` ends at its `>` once the reply is over, and the prose held after it
    // is let through (the multiplayer room view runs a finished message through push and flush, #10820).
    if (!this.dropping && directMessageTagStart(this.pending) === 0) {
      const tag = readDirectMessageTag(this.pending, 0, true);
      if (tag && tag !== "incomplete") {
        const head = tag.isCommand ? "" : this.pending.slice(0, tag.end);
        const rest = this.pending.slice(tag.end);
        this.pending = "";
        return head + this.push(rest) + this.flush();
      }
    }
    // An incomplete reserved command is private too, except the phrase a cut-off or broken mask already shows.
    const mask = /^\[mask(?=\s|:)\s*:?\s*/iu.exec(this.pending);
    if (mask) {
      const end = commandEnd(this.pending, 0);
      const { show } = readMaskFields(this.pending.slice(mask[0].length, end < 0 ? undefined : end - 1));
      const rest = end < 0 ? "" : this.pending.slice(end);
      this.pending = "";
      return show + (rest && this.push(rest) + this.flush());
    }
    const visible = this.pending === "[" || isHeldTagPrefix(this.pending) ? this.pending : "";
    this.pending = "";
    return visible;
  }
}

const USER_NOTES_OWNER = Symbol("user personal notes");

type PersonalState = { notes: string; reminders: Map<string, string> };
type HistoryMessage = { id?: unknown; role?: unknown; characterId?: unknown; content?: unknown; extra?: unknown };

/**
 * Who a Merged narrator's note or reminder belongs to: the one chat character it names, or the narrator's own notepad
 * when it names none. Null when the name matches no single character.
 */
export function resolveRoleplayNoteOwner(
  command: { character?: string },
  characters: readonly { id: string; name: string }[],
): string | null {
  const name = typeof command.character === "string" ? command.character.trim() : "";
  if (!name) return ROLEPLAY_NARRATOR_NOTES_OWNER;
  const key = normalizeCharacterLookupName(name);
  const matches = characters.filter((character) => normalizeCharacterLookupName(character.name) === key);
  return matches.length === 1 ? matches[0]!.id : null;
}

/** The characters a Merged narrator's notes can belong to: the active cast, whose notes the narrator reads back. */
export function activeRoleplayNoteCharacters<T extends { id: string }>(
  characters: readonly T[],
  metadata: Record<string, unknown>,
): T[] {
  const inactive = new Set(Array.isArray(metadata.inactiveCharacterIds) ? metadata.inactiveCharacterIds : []);
  return characters.filter((character) => !inactive.has(character.id));
}

export function resolveRoleplayWhisperRecipient(
  name: string,
  characters: readonly { id: string; name: string }[],
  persona: { id: string; name: string },
): RoleplayWhisperRecipient | null {
  const room = currentRoomGeneration();
  const personas = room
    ? room.participants.map((participant) => ({ id: participant.id, name: participant.persona.name }))
    : [persona];
  const participants = [
    ...characters
      .filter((character) => !personas.some((person) => person.id === character.id))
      .map((character) => ({ ...character, kind: "character" as const })),
    ...personas.map((person) => ({ ...person, kind: "persona" as const })),
  ];
  const matches = participants.filter(
    (participant) => normalizeCharacterLookupName(participant.name) === normalizeCharacterLookupName(name),
  );
  const match = matches.length === 1 ? matches[0] : undefined;
  return match ? { id: match.id, kind: match.kind } : null;
}

/**
 * A mask in the ending that was cut off a reply goes with it, not to an earlier mention of its phrase. Mentions are
 * counted from the end, as the cleanup may also take the speaker's name in front: `raw` is the reply the prefixes are
 * from, `whole` the cleaned one and `trimmed` the same without its ending.
 */
export function dropCutRoleplayMasks(
  prefixes: ReadonlyMap<RoleplayCommandActivity, string>,
  raw: string,
  whole: string,
  trimmed: string,
): void {
  for (const [activity, prefix] of prefixes) {
    if (activity.command.type !== "mask") continue;
    const { show } = activity.command;
    const mentions = (text: string) => text.split(show).length;
    if (mentions(raw) - mentions(prefix) <= mentions(whole) - mentions(trimmed)) activity.deleted = true;
  }
}

/** The characters a mask's `known` names. A name that fits nobody, more than one or the persona is left out. */
export function resolveRoleplayMaskKnownBy(
  command: { known?: string[] },
  recipientOf: (name: string) => RoleplayWhisperRecipient | null,
): string[] {
  return [
    ...new Set(
      (command.known ?? []).flatMap((name) => {
        const recipient = recipientOf(name);
        return recipient?.kind === "character" ? [recipient.id] : [];
      }),
    ),
  ];
}

/**
 * Messages hidden from this character through its own hide list that still carry a whisper to it.
 * A whisper always reaches its recipient; hiding from everyone still removes it (#7191).
 */
export function roleplayHiddenWhisperMessageIds(
  history: readonly HistoryMessage[],
  characterId: string | null,
): Set<string> {
  const ids = new Set<string>();
  if (!characterId) return ids;
  for (const message of history) {
    const extra = parseExtra(message.extra);
    if (
      typeof message.id === "string" &&
      (message.role === "assistant" || message.role === "user") &&
      extra.hiddenFromAI !== true &&
      Array.isArray(extra.hiddenFromAICharacterIds) &&
      extra.hiddenFromAICharacterIds.includes(characterId) &&
      getRoleplayWhispers(extra).some(({ recipient }) => recipient.kind === "character" && recipient.id === characterId)
    )
      ids.add(message.id);
  }
  return ids;
}

/** A message's visible text, without private tags the user may have typed into it. */
function visibleBody(message: HistoryMessage): string {
  const content = typeof message.content === "string" ? message.content : "";
  return message.role === "user" ? parseRoleplayUserCommands(content).content : content;
}

/**
 * Messages that hold only a whisper, with no text or attachment. Advanced Memory keeps no empty message,
 * so it adds these to its window separately (see selectAdvancedMemoryWhisperOnlyIds).
 */
export function roleplayWhisperOnlyMessageIds(history: readonly HistoryMessage[]): Set<string> {
  const ids = new Set<string>();
  for (const message of history) {
    const extra = parseExtra(message.extra);
    if (
      typeof message.id === "string" &&
      (message.role === "assistant" || message.role === "user") &&
      extra.hiddenFromAI !== true &&
      extra.commandOnly !== true &&
      !visibleBody(message).trim() &&
      !(Array.isArray(extra.attachments) && extra.attachments.length > 0) &&
      !getRoleplayDocuments(extra).length &&
      getRoleplayWhispers(extra).length > 0
    )
      ids.add(message.id);
  }
  return ids;
}

/** The latest user turn's text for macros and searches. A turn that is only a whisper has none to share. */
export function latestRoleplayUserInput(
  messages: readonly { role: string; content: string }[],
  history: readonly HistoryMessage[],
): string | undefined {
  const message = [...messages].reverse().find((candidate) => candidate.role === "user");
  const id = (message as { id?: unknown } | undefined)?.id;
  return typeof id === "string" && roleplayWhisperOnlyMessageIds(history.filter((source) => source.id === id)).has(id)
    ? ""
    : message?.content;
}

type RoleplayWhisper = ReturnType<typeof getRoleplayWhispers>[number];

/**
 * Where each whisper goes in `text`, a prompt body built from `source`, earliest first. History wrappers shift
 * saved offsets, so the unchanged source body comes first, then edit anchors. A stand-in's body, like a
 * whisper-only message's, is its placeholder, and its whispers follow the placeholder, since their saved offsets
 * point into text the prompt does not show.
 */
function placeRoleplayWhispers(
  text: string,
  source: HistoryMessage,
  whispers: readonly RoleplayWhisper[],
  standIn: boolean,
): Array<RoleplayWhisper & { offset: number }> {
  const placeholder = standIn || !visibleBody(source).trim();
  const sourceText = placeholder ? WHISPER_ONLY_PLACEHOLDER : typeof source.content === "string" ? source.content : "";
  const sourceStart = sourceText ? text.indexOf(sourceText) : -1;
  const hasSource = sourceStart >= 0 && sourceStart === text.lastIndexOf(sourceText);
  return whispers
    .map((whisper) => ({
      ...whisper,
      offset: placeholder
        ? hasSource
          ? sourceStart + sourceText.length
          : text.length
        : (hasSource ? sourceStart : 0) +
          getRoleplayCommandContentOffset(hasSource ? sourceText : text, whisper.activity),
    }))
    .sort((a, b) => a.offset - b.offset || a.index - b.index);
}

/** The command as a reader who knows the truth gets it, in the form the model writes it. */
function maskCommandText(show: string, truth: string): string {
  const quoted = (value: string) => `"${value.replace(/["\\]/gu, "\\$&").replace(/\r?\n/gu, "\\n")}"`;
  return `[mask: show=${quoted(show)} truth=${quoted(truth)}]`;
}

/** `content` may depend on the text around its place. */
type PromptEdit = { start: number; end: number; content: string | ((before: string, after: string) => string) };

/**
 * The masks of `source` that `sees` lets through, each as a replacement of its phrase in `text`, a prompt body built
 * from `source`. A phrase that a macro or a regex script changed there gets its command after the text instead.
 */
function maskEdits(text: string, source: HistoryMessage, sees: (mask: RoleplayMask) => boolean): PromptEdit[] {
  const body = visibleBody(source);
  // The masks' own record decides which still count: those whose phrase stands in the saved message.
  const live = placeRoleplayMasks(body, getRoleplayCommandActivity(parseExtra(source.extra))).filter(sees);
  if (!live.length) return [];
  const bodyStart = text.indexOf(body);
  const unchanged = bodyStart >= 0 && bodyStart === text.lastIndexOf(body);
  const inText = unchanged
    ? live.map((mask) => ({ ...mask, start: mask.start + bodyStart, end: mask.end + bodyStart }))
    : placeRoleplayMasks(
        text,
        live.map((mask) => mask.activity),
      );
  return live.map(({ activity, command }) => {
    const place = inText.find((mask) => mask.activity === activity);
    return place
      ? {
          start: place.start,
          end: place.end,
          content: maskCommandText(text.slice(place.start, place.end), command.truth),
        }
      : { start: text.length, end: text.length, content: ` ${maskCommandText(command.show, command.truth)}` };
  });
}

/** Whispers go in at their place and masks over their phrase, from the end so earlier places stay true. */
function applyPromptEdits(text: string, edits: readonly PromptEdit[]): string {
  const ordered = edits
    .map((edit) => {
      // A whisper placed inside a masked phrase follows the phrase.
      const around = edits.find(
        (other) => edit.start === edit.end && edit.start > other.start && edit.start < other.end,
      );
      return around ? { ...edit, start: around.end, end: around.end } : edit;
    })
    .sort((a, b) => a.start - b.start || a.end - b.end);
  return ordered.reduceRight((result, { start, end, content }) => {
    const before = result.slice(0, start);
    const after = result.slice(end);
    return before + (typeof content === "string" ? content : content(before, after)) + after;
  }, text);
}

/** Insert secrets at their saved positions in the final viewer's retained history, after copying shared prompts. */
export function appendRoleplayWhispers(
  prompt: GenerationPromptMessage[],
  history: readonly HistoryMessage[],
  viewer: RoleplayWhisperRecipient | null,
  narratorId: string | null,
  /** A solo or Merged reply, whose one voice knows what is behind every mask. */
  seesEveryMask = false,
): boolean {
  const sources = new Map(history.map((message) => [message.id, message]));
  // A whisper-only stand-in delivers only the viewer's own whispers, never the narrator's or sender's view.
  const whispersFor = (message: GenerationPromptMessage) => {
    const source = sources.get(message.whisperSourceId ?? message.id);
    if (!viewer || (source?.role !== "assistant" && source?.role !== "user")) return [];
    const narrates = viewer.kind === "character" && viewer.id === narratorId;
    const sentIt =
      source.role === "assistant"
        ? viewer.kind === "character" && messageSpeakerId(source) === viewer.id
        : viewer.kind === "persona"; // the user's own whisper, while impersonating
    const sees = !message.whisperSourceId && (narrates || sentIt);
    return getRoleplayWhispers(parseExtra(source.extra)).filter(
      ({ recipient }) => sees || (viewer.kind === recipient.kind && viewer.id === recipient.id),
    );
  };
  // A message that is only a whisper is not there at all for anyone it does not reach, unless the user shared
  // a private note on it with them.
  const whisperOnly = roleplayWhisperOnlyMessageIds(history);
  dropPromptHistoryMessages(
    prompt,
    (message) =>
      !!message.id &&
      whisperOnly.has(message.id) &&
      !whispersFor(message).length &&
      !(
        viewer?.kind === "character" && readMessagePrivateNoteRecipientId(sources.get(message.id)?.extra) === viewer.id
      ),
  );
  let added = false;
  for (const message of prompt) {
    if (message.contextKind !== "history") continue;
    const source = sources.get(message.whisperSourceId ?? message.id);
    if (!source) continue;
    const whispers = whispersFor(message);
    // A character's own masks, the narrator's view of all, and those that name the viewer. The persona gets none.
    const masks =
      message.whisperSourceId || (source.role !== "assistant" && source.role !== "user")
        ? []
        : maskEdits(
            message.content,
            source,
            ({ activity }) =>
              seesEveryMask ||
              (viewer?.kind === "character" &&
                (viewer.id === narratorId ||
                  (source.role === "assistant" && messageSpeakerId(source) === viewer.id) ||
                  !!activity.maskKnownBy?.includes(viewer.id))),
          );
    if (!whispers.length && !masks.length) continue;
    const positioned = whispers.length
      ? placeRoleplayWhispers(message.content, source, whispers, !!message.whisperSourceId)
      : [];
    message.content = applyPromptEdits(message.content, [
      ...positioned.map(({ command, offset }) => ({
        start: offset,
        end: offset,
        content: `\n\n[Private whisper to ${command.character} (known only to its sender, this recipient and the appointed narrator)]\n${command.text}\n[End of private whisper]\n\n`,
      })),
      ...masks,
    ]);
    added = true;
  }
  return added;
}

/**
 * Agents read every live whisper in Roleplay (#7430), but not in a multiplayer room: there every human
 * participant sees agent output, and a whisper to one of them must stay theirs. Room generation runs inside
 * currentRoomGeneration(). For agent runs started outside it, any room data that is not an ended room, including
 * data that can't be read, counts as a room.
 */
export function roleplayAgentsSeeWhispers(chatMode: unknown, metadata: Record<string, unknown>): boolean {
  const room = metadata.multiplayer;
  return (
    chatMode === "roleplay" &&
    !currentRoomGeneration() &&
    (room === undefined || room === null || parseExtra(room).status === "ended")
  );
}

/**
 * Where a command sits in the saved `reply`, from `prefix`, the reply text before it when parsed: after the prefix,
 * else after its longest ending (80 to 12 characters) found exactly once, since cleanup such as a stripped
 * "Name:" can change the start. Null when neither is found.
 */
export function placeAfterPrefix(reply: string, prefix: string): number | null {
  const start = reply.indexOf(prefix);
  if (start >= 0) return start + prefix.length;
  for (let length = Math.min(80, prefix.length); length >= 12; length--) {
    const anchor = prefix.slice(-length);
    const found = reply.indexOf(anchor);
    if (found >= 0 && found === reply.lastIndexOf(anchor)) return found + length;
  }
  return null;
}

/**
 * Give each command of a reply split at scene breaks to the part its text was in, so a whisper or document keeps
 * that part's audience. `parts` say where each starts in the whole reply and `placeOf` where a command was in it.
 * Saved inline places move into their part. A command with no place goes to the last part, and so does an
 * interruption, which is committed with the last part.
 */
export function placeRoleplayActivityInParts(
  parts: readonly { content: string; start: number }[],
  activity: readonly RoleplayCommandActivity[],
  placeOf: (item: RoleplayCommandActivity) => number | null,
): RoleplayCommandActivity[][] {
  const placed = parts.map((): RoleplayCommandActivity[] => []);
  for (const item of activity) {
    const place = item.command.type === "interrupt" ? null : placeOf(item);
    // A mask stands for the text after its place, so one that opens a part belongs to it.
    const offset = place !== null && item.command.type === "mask" ? place + 1 : place;
    let index = parts.length - 1;
    if (offset !== null) {
      index = 0;
      while (index + 1 < parts.length && parts[index + 1]!.start < offset) index++;
    }
    const part = parts[index]!;
    if (typeof item.contentOffset !== "number") {
      placed[index]!.push(item);
      continue;
    }
    const contentOffset = Math.min(Math.max(0, item.contentOffset - part.start), part.content.length);
    placed[index]!.push({
      ...item,
      contentOffset,
      contentAnchor:
        contentOffset === 0
          ? part.content.slice(0, 80)
          : part.content.slice(Math.max(0, contentOffset - 80), contentOffset),
    });
  }
  return placed;
}

/**
 * A message as agents read it: `text`, the agent-facing body built from `source`, with each live whisper at its
 * saved place, marked as private with its recipient's name from `names`. A whisper-only message, or a `standIn`,
 * reads as its whispers alone. `names` is null where agents do not read whispers (see roleplayAgentsSeeWhispers).
 * A masked phrase reads as its command, truth included.
 * Character responders never get this text; their whispers come from appendRoleplayWhispers.
 */
export function roleplayAgentText(
  text: string,
  source: HistoryMessage | null | undefined,
  names: ReadonlyMap<string, string> | null,
  standIn = false,
): string {
  if (!names || (source?.role !== "user" && source?.role !== "assistant")) return text;
  const whispers = getRoleplayWhispers(parseExtra(source.extra));
  const masks = standIn ? [] : maskEdits(text, source, () => true);
  if (!whispers.length && !masks.length) return text;
  let result = text;
  let positioned: Array<RoleplayWhisper & { offset: number }>;
  if (standIn || !visibleBody(source).trim()) {
    // The placeholder only stands in for these whispers, so they take its place: the first one, since the
    // message's body comes before any document text, or the end when the text has none.
    const start = text.indexOf(WHISPER_ONLY_PLACEHOLDER);
    if (start >= 0) result = text.slice(0, start) + text.slice(start + WHISPER_ONLY_PLACEHOLDER.length);
    positioned = whispers.map((whisper) => ({ ...whisper, offset: start >= 0 ? start : text.length }));
  } else positioned = placeRoleplayWhispers(text, source, whispers, false);
  return applyPromptEdits(result, [
    ...positioned.map(({ command, recipient, offset }) => ({
      start: offset,
      end: offset,
      content: (before: string, after: string) =>
        `${/\S$/u.test(before) ? " " : ""}[Private whisper to ${names.get(recipient.id) ?? command.character}: ${command.text}]${/^\S/u.test(after) ? " " : ""}`,
    })),
    ...masks,
  ]);
}

/**
 * The text a continue just added to `source`, as agents read it: only the whispers written with it, the ones after
 * the message's `earlier` activity records, each at its saved place. They are placed in the whole message, since
 * their saved places point into it, and the earlier text is then cut off.
 */
export function roleplayAgentContinuation(
  continuation: string,
  source: HistoryMessage | null | undefined,
  earlier: number,
  names: ReadonlyMap<string, string> | null,
): string {
  if (!names || !source) return continuation;
  const extra = parseExtra(source.extra);
  const added = {
    ...source,
    extra: { ...extra, roleplayCommandActivity: getRoleplayCommandActivity(extra).slice(earlier) },
  };
  const body = typeof source.content === "string" ? source.content : "";
  const start = continuation.trim() ? body.lastIndexOf(continuation.trim()) : -1;
  const whole = start >= 0 ? roleplayAgentText(body, added, names) : "";
  return start >= 0 && whole.startsWith(body.slice(0, start))
    ? whole.slice(start).trim()
    : roleplayAgentText(continuation, added, names);
}

/** Agents' copy of a prompt, each history message read as roleplayAgentText. The prompt itself is unchanged. */
export function roleplayAgentPrompt<T extends GenerationPromptMessage>(
  prompt: T[],
  history: readonly HistoryMessage[],
  names: ReadonlyMap<string, string> | null,
): T[] {
  if (!names) return prompt;
  const sources = new Map(history.map((message) => [message.id, message]));
  return prompt.map((message) => {
    if (message.contextKind !== "history") return message;
    const source = sources.get(message.whisperSourceId ?? message.id);
    const content = roleplayAgentText(message.content, source, names, !!message.whisperSourceId);
    return content === message.content ? message : { ...message, content };
  });
}

/** An agent's request with the line on how to read masks, when one stands in what the agent reads. */
export function withRoleplayMaskLine<T extends { role: string; content: string }>(messages: T[]): T[] {
  if (
    !messages.some((message) => message.content.includes('[mask: show="')) ||
    messages.some((message) => message.content.includes(MASK_AGENT_LINE))
  )
    return messages;
  const index = Math.max(
    0,
    messages.findIndex((message) => message.role === "system"),
  );
  return messages.map((message, at) =>
    at !== index
      ? message
      : {
          ...message,
          content:
            message.role === "system"
              ? `${message.content}\n\n${MASK_AGENT_LINE}`
              : `${MASK_AGENT_LINE}\n\n${message.content}`,
        },
  );
}

/** Attach a message's private note for the one character the user shared it with. */
export function appendRoleplayMessageNotes(
  prompt: Array<{ id?: string | null; contextKind?: string; content: string }>,
  history: readonly HistoryMessage[],
  viewer: RoleplayWhisperRecipient | null,
): boolean {
  if (viewer?.kind !== "character") return false;
  const sources = new Map(history.map((message) => [message.id, message]));
  let added = false;
  for (const message of prompt) {
    if (!message.id || message.contextKind !== "history") continue;
    const source = sources.get(message.id);
    const note = readMessagePrivateNote(source?.extra);
    if (!note || readMessagePrivateNoteRecipientId(source?.extra) !== viewer.id) continue;
    message.content += `\n\n[The user's private note on this message, shown only to you]\n${note}\n[End of private note]`;
    added = true;
  }
  return added;
}

export function readRoleplayPersonalState(
  messages: readonly HistoryMessage[],
  audienceCharacterId?: string,
  summaryHiddenIds: ReadonlySet<string> = new Set(),
  /** The selected narrator: the Merged narrator's own notepad is read as its notes. */
  narratorId?: string | null,
): Map<string | symbol, PersonalState> {
  const states = new Map<string | symbol, PersonalState>();
  for (const message of messages) {
    let extra = message.extra;
    if (typeof extra === "string") {
      try {
        extra = JSON.parse(extra);
      } catch {
        continue;
      }
    }
    if (!extra || typeof extra !== "object") continue;
    const metadata = extra as Record<string, unknown>;
    // Summarizing old narration must not erase outstanding private intentions.
    if (metadata.hiddenFromAI === true && !(typeof message.id === "string" && summaryHiddenIds.has(message.id)))
      continue;
    if (
      audienceCharacterId &&
      Array.isArray(metadata.conversationStartForCharacterIds) &&
      metadata.conversationStartForCharacterIds.includes(audienceCharacterId)
    )
      states.clear();
    if (
      audienceCharacterId &&
      Array.isArray(metadata.hiddenFromAICharacterIds) &&
      metadata.hiddenFromAICharacterIds.includes(audienceCharacterId)
    )
      continue;
    const messageOwner = message.role === "user" ? USER_NOTES_OWNER : message.characterId;
    if (
      (message.role !== "assistant" && message.role !== "user") ||
      (typeof messageOwner !== "string" && messageOwner !== USER_NOTES_OWNER)
    )
      continue;
    const commands = getRoleplayPrivateCommands(metadata).filter(
      (command) => message.role !== "user" || command.type === "notes" || command.type === "dismiss_notes",
    );
    if (message.role === "user" && !commands.length) continue;
    if (!states.has(messageOwner)) states.set(messageOwner, { notes: "", reminders: new Map<string, string>() });
    for (const command of commands) {
      if (!command || typeof command !== "object") continue;
      // A Merged narrator's command carries its owner; the user's notes are always the user's own.
      const named = message.role === "user" ? messageOwner : (command.owner ?? messageOwner);
      const owner = named === ROLEPLAY_NARRATOR_NOTES_OWNER && narratorId ? narratorId : named;
      const state = states.get(owner) ?? { notes: "", reminders: new Map<string, string>() };
      states.set(owner, state);
      if (command.type === "notes" && typeof command.content === "string" && command.content.length <= 8_000)
        state.notes = command.content;
      if (command.type === "dismiss_notes") state.notes = "";
      if (
        command.type === "memory" &&
        typeof command.id === "string" &&
        command.id.length <= 80 &&
        typeof command.content === "string" &&
        command.content.length <= 1_000
      ) {
        state.reminders.set(command.id, command.content);
        if (state.reminders.size > 3) state.reminders.delete(state.reminders.keys().next().value!);
      }
      if (command.type === "dismiss_memory" && typeof command.id === "string") state.reminders.delete(command.id);
    }
  }
  return states;
}

/**
 * The private notes and reminders a reply may read. A solo or Individual character reads its own (the selected
 * narrator reads everyone's); the Merged narrator voices everyone, so it reads every note, each marked with who
 * knows it, plus its own narrator notes.
 */
export function buildRoleplayPersonalContext(args: {
  messages: readonly HistoryMessage[];
  metadata: Record<string, unknown>;
  characters: readonly { id: string; name: string }[];
  characterId: string | null;
  individual: boolean;
  /**
   * A Merged group reply, as the caller reads it from the roster: a cast whose cards don't all resolve
   * (`characters` shorter than the roster) is still Merged.
   */
  merged: boolean;
  format: WrapFormat;
}): string {
  const merged = args.merged && !args.individual;
  if (!merged && !args.characterId) return "";
  const activeCharacters = activeRoleplayNoteCharacters(args.characters, args.metadata);
  const narratorId = args.metadata.roleplayCommandNarratorId;
  const narrator =
    (merged || args.individual) &&
    typeof narratorId === "string" &&
    activeCharacters.some((character) => character.id === narratorId)
      ? narratorId
      : null;
  const summaryHiddenIds = new Set(
    normalizeChatSummaryEntries(args.metadata.summaryEntries).flatMap((entry) => entry.hiddenMessageIds ?? []),
  );
  const states = readRoleplayPersonalState(
    args.messages,
    merged ? undefined : args.characterId!,
    summaryHiddenIds,
    narrator,
  );
  const notesEnabled = isRoleplayCommandEnabled(args.metadata, "notes");
  const memoryEnabled = isRoleplayCommandEnabled(args.metadata, "memory");
  const blocks: string[] = [];
  const addBlock = (name: string, state: PersonalState | undefined, withReminders = true, knownOnlyTo?: string) => {
    const lines: string[] = [];
    if (notesEnabled && state?.notes) lines.push(state.notes);
    if (withReminders && memoryEnabled && state?.reminders.size)
      lines.push(
        "Pending reminders:\n" + [...state.reminders].map(([id, content]) => `- ${id}: ${content}`).join("\n"),
      );
    if (!lines.length) return;
    if (knownOnlyTo) lines.unshift(`Known only to ${knownOnlyTo}.`);
    blocks.push(
      args.format === "none"
        ? `${name}:\n${lines.join("\n\n")}`
        : args.format === "markdown"
          ? `### ${name}\n${lines.join("\n\n")}`
          : wrapContent(lines.join("\n\n"), name, args.format, 1),
    );
  };
  const userNotes = states.get(USER_NOTES_OWNER);
  if (merged) {
    addBlock("Narrator's Personal Notes", states.get(narrator ?? ROLEPLAY_NARRATOR_NOTES_OWNER));
    for (const character of activeCharacters) {
      if (character.id === narrator) continue;
      addBlock(`${character.name}'s Personal Notes`, states.get(character.id), true, character.name);
    }
    addBlock("User's Personal Notes", userNotes, false, "the user");
    if (!blocks.length) return "";
    return [
      "Private notes. You narrate and voice every character, so you see all of their notes, but each is known only to whoever it names. Do not reveal them to the reader, and let a character act only on their own notes and what they have learned in the story. Narrator's Personal Notes are your own. Use those intentions to create plausible opportunities, obstacles, and consequences. Do not guarantee success, control the players' choices, or expose secrets without in-world discovery.",
      ...blocks,
    ].join("\n\n");
  }
  for (const character of activeCharacters) {
    if (character.id !== args.characterId && args.characterId !== narrator) continue;
    addBlock(`${character.name}'s Personal Notes`, states.get(character.id));
  }
  if (args.characterId === narrator) addBlock("User's Personal Notes", userNotes, false);
  if (!blocks.length) return "";
  return [
    "Private character state, do not reveal those notes to the reader or treat them as knowledge other characters posses." +
      (args.characterId === narrator
        ? " You are the selected narrator. Use those intentions to create plausible opportunities, obstacles, and consequences. Do not guarantee success, control the players' choices, or expose secrets without in-world discovery. Only change your own notes and reminders."
        : ""),
    ...blocks,
  ].join("\n\n");
}

export function buildRoleplayCommandsReminder(args: {
  metadata: Record<string, unknown>;
  privateAvailable: boolean;
  /** A Merged group reply: its narrator keeps notes and reminders for itself and for the characters it voices. */
  mergedNarrator?: boolean;
  availableAgentIds: ReadonlySet<string>;
  format: WrapFormat;
  characterNames: string[];
  /** The cast a Merged narrator may keep notes for; inactive members are left out, as the notes reader skips them. */
  noteCharacters?: readonly { id: string; name: string }[];
  /**
   * The linked Conversation and its characters: only they text there, anyone else texts privately. Null: no linked
   * chat, every text is private. Undefined: unknown (not passed, or the read failed), so where texts go is left out.
   */
  linkedChat?: { name: string; characterNames: string[] } | null;
  characterId?: string | null;
  interruptAvailable?: boolean;
  /** Set when a clip may be made now: a video connection exists and the Video Run Interval has passed. */
  video?: { instructions: string } | null;
  /** The Gallery pictures the reply's characters can send (see loadGalleryPictureOffers). */
  gallery?: readonly GalleryPictureOffer[];
}): string {
  const lines: string[] = [];
  const enabled = (key: RoleplayCommandKey) => isRoleplayCommandAllowed(args.metadata, key, args.characterId);
  if (enabled("illustrate") && args.availableAgentIds.has("illustrator"))
    lines.push(
      '- [illustrate: subject="the moment, object, or interaction to depict" characters="names of involved characters, separated by commas"] requests an image using this chat\'s Illustrator settings and the named characters\' avatars. Use it to surprise the user or capture an important moment.' +
        (args.metadata.roleplayIllustrateInline === true
          ? " The image appears exactly where you write the command, so place it where the picture belongs: at the start, between paragraphs, or at the end."
          : ""),
    );
  if (args.video && enabled("video") && args.availableAgentIds.has("illustrator")) {
    lines.push(
      '- [video: subject="the moment to show" motion="what moves and how the camera moves, in one or two present-tense sentences" characters="names of involved characters, separated by commas"] requests a short video clip instead of a still image. Use [video] rather than [illustrate] when the moment is about motion: action, violence, a chase, dancing, something breaking or falling.',
    );
    if (args.video.instructions)
      lines.push(
        `  Write motion following these video-model instructions; they are guidance, not text to copy: ${args.video.instructions}`,
      );
  }
  if (enabled("gallery") && args.gallery?.length)
    lines.push(
      '- [gallery: id="picture id"] shows the user a picture that is already in a character\'s Gallery, chosen from the list below by its description. Use it when a listed picture fits the moment, at most once per reply.',
      ...galleryPictureListLines(args.gallery, "  "),
    );
  if (enabled("document"))
    lines.push(
      '- [document: kind="note|letter|journal|report|poster|terminal" title="title" content="full text"] creates an in-world document. Supply plain text only; the Engine applies the built-in style for that kind. Do not generate HTML or CSS or repeat the document contents in narration.',
    );
  if (enabled("html"))
    lines.push(
      '- [html: prompt="the artifact you want, in your own words"] creates one bespoke in-world artifact where you place the command: a spellbook page, a sign, a letter with a sketch, a terminal readout. Use it only when a specific prop matters to the scene, never as decoration or on every reply, and at most 3 times in a reply. The Engine makes it after your reply and you will see its text next turn as an "Artifact:" line. Do not write HTML or CSS, do not write that line yourself, and do not repeat the artifact in your narration.',
    );
  if (enabled("sound")) lines.push('- [sound: description="a brief sound effect"] plays a sound cue. Use sparingly.');
  if (enabled("music") && args.availableAgentIds.has("spotify"))
    lines.push(
      '- [music: mood="scene mood and musical direction"] asks Music DJ to change the soundtrack when the scene calls for it.',
    );
  // The exact names, as [dm] lists them: a title ("Captain Mara") names no one, and the note is dropped.
  const noteNames =
    activeRoleplayNoteCharacters(args.noteCharacters ?? [], args.metadata)
      .map((character) => character.name.replace(/"/g, "'"))
      .join(" | ") || "name";
  if (args.mergedNarrator && !args.privateAvailable && enabled("notes"))
    lines.push(
      `- [notes: content="brief private state and plans"] keeps your own narrator notes that guide future turns: open threads, planned twists, pacing, things to bring back later. Add character="${noteNames}" (one exact name) to keep one character's private state instead: their unspoken thoughts, changed attitudes, secrets, and pending plans, known only to that character. Do not recap scenes or repeat chat history. Each owner has one set of notes; to edit them, send their full updated contents (with the same character, if any) to replace the previous ones. Keep only still-relevant details in 1–3 short bullets, under 80 words per set. [dismiss_notes] clears your own notes, [dismiss_notes: character="name"] a character's, when no longer needed.`,
    );
  if (args.privateAvailable && enabled("notes"))
    lines.push(
      '- [notes: content="brief private state and plans"] keeps private state that should guide future turns: reasoning decisions you want to pass to future turns, unspoken thoughts, changed attitudes, secrets, and pending plans. Do not recap scenes or repeat chat history. To edit existing notes, send their full updated contents to replace the previous ones. Keep only still-relevant details in 1–3 short bullets, under 80 words total. Notes are available to you and the narrator alone. [dismiss_notes] clears them when no longer needed.',
    );
  if (args.mergedNarrator && !args.privateAvailable && enabled("memory"))
    lines.push(
      `- [memory: id="short-stable-id" content="what to revisit and when"] adds or updates one of your own reminders; add character="${noteNames}" (one exact name) for a reminder that only that character knows about. Keep it short; each owner can have up to three reminders at the same time; if you create more, their oldest one will be removed. [dismiss_memory: id="id"] (with the same character, if any) removes it when fulfilled or no longer relevant.`,
    );
  if (args.privateAvailable && enabled("memory"))
    lines.push(
      '- [memory: id="short-stable-id" content="what to revisit and when"] adds or updates a reminder, available to you and narrator alone. Keep it short; only up to three reminders can exist at the same time; if you create more, the oldest one will be removed. [dismiss_memory: id="id"] removes it when fulfilled or no longer relevant.',
    );
  if (args.privateAvailable && enabled("whisper"))
    lines.push(
      '- [whisper: character="name" text="text hidden from anyone but the specified character"] Hides a part of the message and makes it available only to a selected character. No one else will be able to access it, except for you (the sender) and the appointed narrator. This can be used to whisper secrets, show visions, etc. Name exactly one chat character or the user\'s persona. Put the command where the secret belongs in the message, and do not repeat its text in public narration. The text may span several lines and quote dialogue as is, for example text=""I love you."".',
    );
  if (enabled("mask"))
    lines.push(MASK_REMINDER + (args.privateAvailable && args.characterNames.length > 1 ? MASK_KNOWN_REMINDER : ""));
  if (enabled("roll"))
    lines.push(
      // A chat played by a ruleset rolls its checks off the character sheets (the ruleset block below),
      // so [roll] is left for dice those rules do not cover, and never stands in for a check.
      args.metadata.gameRuleset != null
        ? '- [roll: notation="2d6" reason="what the dice decide"] requests plain dice the ruleset does not cover (a random table, a number of hours). An attempt by a character is a check from the RULESET block, never a roll. Stop after the command and wait for the result before narrating the outcome. Never invent results or reroll.'
        : '- [roll: character="participant name" notation="1d20" attribute="Strength" modifier="+2" dc="15" reason="action being attempted"] requests a real roll; use roll_dice with the same fields when available. You may target any chat participant, including the user\'s persona by name. Attribute is optional; the engine adds the assigned attribute modifier, so do not add it yourself. Optional modifier adds a situational bonus/penalty once; optional dc sets the total needed to succeed. Keep DCs and modifiers in command/tool fields, not narration. Stop after the command and wait for the result before narrating the outcome. Never invent results or reroll an action.',
    );
  if (enabled("combat") && args.availableAgentIds.has("combat"))
    lines.push("- [combat] asks the Combat agent to start an encounter when the scene turns to combat.");
  if (args.interruptAvailable === true && enabled("interrupt"))
    lines.push(
      '- [interrupt: part="at least three words quoted verbatim through the interruption point"] cuts off only the latest user or other-character message at that point, either dialogue or action. Use only when your character can plausibly intervene with the abilities and freedom they currently have, example: you interrupt a spiraling monologue by hushing someone. Continue from the cut; the removed continuation has not happened.',
    );
  if (enabled("dm"))
    lines.push(
      `- [dm: character="${args.characterNames.map((name) => name.replace(/"/g, "'")).join(" | ")}" message="short text"] sends the user an in-world direct message from a listed character. Use an appropriate phone, letter or terminal; do not repeat the message in narration.${roleplayDmRouting(args.linkedChat)}`,
    );
  if (!lines.length) return "";
  const body = [
    'Optional, user-hidden commands you may include in your response, if appropriate. Put text values in double quotes; escape embedded quotes as \\" and newlines as \\n. Write each command exactly in the square-bracket form shown, never as an XML or HTML tag. You may issue one, many, or no commands.',
    ...lines,
  ].join("\n");
  return args.format === "none" ? `Commands:\n${body}` : wrapContent(body, "Commands", args.format);
}

/** Where the narrator's text lands: the shared chat for its own members, a private 1:1 chat for everyone else. */
function roleplayDmRouting(linkedChat: { name: string; characterNames: string[] } | null | undefined): string {
  if (linkedChat === undefined) return "";
  if (linkedChat === null) return " It arrives in a private 1:1 chat with that character.";
  const quote = (value: string) => value.replace(/"/g, "'");
  const members = linkedChat.characterNames.length ? linkedChat.characterNames.map(quote).join(", ") : "no characters";
  return ` It arrives in the shared chat "${quote(linkedChat.name)}" if the character is in it (${members}); a text from anyone else arrives in a private 1:1 chat with them. Add to="private" for a private 1:1 chat even with a member.`;
}

export function appendRoleplayPromptTail(
  messages: Array<{ role: string; content: string; contextKind?: string }>,
  personal: string,
  commands: string,
  format: WrapFormat,
): void {
  if (!personal && !commands) return;
  if (personal) {
    // Trackers are an earlier injection, not necessarily the last user message.
    // Personal notes and reminders are added only here, after the agents' copy of the prompt was made:
    // agents read whispers (#7430), never these.
    const contextPattern = format === "markdown" ? /^#{1,2}[ \t]*Context[ \t]*$/mu : /^Context:[ \t]*$/mu;
    const contextMessage = [...messages].reverse().find((candidate) => {
      if (candidate.role !== "user" || candidate.contextKind === "history") return false;
      if (format !== "xml") return contextPattern.test(candidate.content);
      const start = candidate.content.indexOf("<context>");
      return start >= 0 && candidate.content.indexOf("</context>", start + "<context>".length) >= 0;
    });
    if (contextMessage) {
      if (format === "xml") {
        const end = contextMessage.content.indexOf(
          "</context>",
          contextMessage.content.indexOf("<context>") + "<context>".length,
        );
        contextMessage.content = `${contextMessage.content.slice(0, end)}${personal}\n${contextMessage.content.slice(end)}`;
      } else contextMessage.content += `\n\n${personal}`;
      personal = "";
    } else
      personal =
        format === "xml"
          ? `<context>\n${personal}\n</context>`
          : format === "markdown"
            ? `# Context\n${personal}`
            : `Context:\n${personal}`;
  }
  const tail = [personal, commands].filter(Boolean).join("\n\n");
  if (!tail) return;
  let index = messages.length - 1;
  while (index >= 0 && messages[index]!.role !== "user") index--;
  if (index < 0 || messages[index]!.contextKind === "history") {
    // Live instructions must survive history filtering. Keep an explicit
    // assistant prefill last, but never attach these instructions to history.
    index = messages.length;
    const last = messages.at(-1);
    if (last?.role === "assistant" && last.contextKind !== "history") index--;
    messages.splice(index, 0, { role: "user", content: "", contextKind: "injection" });
  }
  messages[index]!.content += `\n\n${tail}`;
}
