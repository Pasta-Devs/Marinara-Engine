// Service: Character Commands
// Parses hidden commands from character messages in Conversation mode.
// Commands are embedded by the LLM in the response and stripped before
// the message is shown to the user.
//
// Supported commands:
// - [schedule_update: status="online", activity="free time"]
// - [cross_post: target="group"] or [cross_post: target="CharName"]
// - [selfie], [selfie: context="description of the selfie"], [selfie: "description"], or [selfie: description]
// - [memory: target="CharName", summary="description of the memory"]
// - [scene: scenario="...", background="...", plan="..."] (initiate a mini-roleplay scene)
// - [call] or [call: reason="..."] (ring the user for an audio call; Conversation mode)
// - [uno] (start a game of UNO at the table; Conversation mode)
// - [chess] (start a one-on-one chess game against the user; Conversation mode)
// - [poker] (start a game of Texas Hold'em poker at the table; Conversation mode)
// - [eightball] (start a one-on-one 8-ball pool game against the user; Conversation mode)
// - [tic_tac_toe] (start a one-on-one tic-tac-toe game against the user; Conversation mode)
// - [rock_paper_scissors] (start a one-on-one rock-paper-scissors match against the user; Conversation mode)
// - [spotify: title="Song title", artist="Artist"] (play a song on the user's active Spotify player)
// - [youtube: query="Song title Artist"] (play a song on the user's active YouTube player)
// - [react: emoji="😂"] or [react: emoji=":custom_name:"] (react to the user's latest message; Conversation mode)
//   with optional `to "Character Name"` suffix to react to that character's most recent part instead
// - [haptic: action="vibrate", intensity=0.5, duration=3] (haptic device feedback)
// - [gallery: id="…"] (send a picture already in the character's own Gallery; opt-in)
// - <influence>text</influence> (OOC influence for connected roleplay, one-shot)
// - <note>text</note> (durable note for connected roleplay, persists until cleared)
// - [dm: character="CharName", message="text"] (Roleplay-only: open a direct-message conversation)
//
// Assistant commands (Professor Mari):
// - [create_persona: name="...", description="...", personality="...", appearance="...", about_me="..."]
// - [create_character: name="...", description="...", personality="...", first_message="...", scenario="...", backstory="...", appearance="...", about_me="...", mes_example="...", creator_notes="...", system_prompt="...", post_history_instructions="...", creator="...", character_version="...", tags="tag1, tag2", alternate_greetings="hello || hi", talkativeness=0.5, fav=true, world="...", depth_prompt="...", depth_prompt_depth=4, depth_prompt_role="system"]
// - [update_character: name="...", description="...", personality="...", first_message="...", scenario="...", backstory="...", appearance="...", about_me="...", mes_example="...", creator_notes="...", system_prompt="...", post_history_instructions="...", creator="...", character_version="...", tags="tag1, tag2", alternate_greetings="hello || hi", talkativeness=0.5, fav=true, world="...", depth_prompt="...", depth_prompt_depth=4, depth_prompt_role="system"]
// - [update_persona: name="...", description="...", personality="...", appearance="...", scenario="...", backstory="...", about_me="..."]
// - <create_lorebook>{"name":"...","folders":["Characters/Ada"],"entries":[{"name":"...","path":"Characters/Ada","content":"..."}]}</create_lorebook>
// - <update_lorebook>{"name":"Existing","folders":["Places/Arcadia"],"entries":[{"name":"Entry","path":"Places/Arcadia","content":"refined content"}]}</update_lorebook>
// - <create_preset>{"name":"...","description":"...","sections":[{"name":"...","content":"...","role":"system"}],"choiceBlocks":[{"variableName":"...","question":"...","options":[{"label":"...","value":"..."}]}]}</create_preset>
// - <suggestions>[{"label":"...","prompt":"...","entity":"characters"}]</suggestions>
// - [create_chat: character="...", mode="conversation|roleplay"]
// - [navigate: panel="...", tab="..."]
// - [fetch: type="character|persona|lorebook|chat|preset", name="..."]

import {
  decodeEncodedSpeakerTags,
  normalizeHapticAction,
  normalizeHapticPattern,
  normalizeTextForMatch,
  parseNamePrefixFormat,
  parseSpeakerTags,
  stripLeadingMessageTimestamps,
  type HapticDeviceAction,
  type HapticFeedbackPattern,
  type SpeakerSegment,
} from "@marinara-engine/shared";

import { stripConversationPromptTimestamps } from "./transcript-sanitize.js";
import {
  parseCapabilityConversationCommands,
  stripCapabilityConversationCommands,
} from "../capability-packages/capability-command-registry.service.js";

export interface ScheduleUpdateCommand {
  type: "schedule_update";
  status?: "online" | "idle" | "dnd" | "offline";
  activity?: string;
  duration?: string;
}

export interface CrossPostCommand {
  type: "cross_post";
  /** "group" to post in a group chat, or a character/chat name for DM */
  target: string;
}

export interface SelfieCommand {
  type: "selfie";
  /** Optional context hint from the character about the selfie */
  context?: string;
  /** Other characters it names to be in the selfie (`with="A, B"`); used only where Character Exchanges is on. */
  withNames?: string[];
}

export interface VideoCommand {
  type: "video";
  /** Optional hint from the character about what the clip shows */
  context?: string;
}

export interface MemoryCommand {
  type: "memory";
  /** Target character name */
  target: string;
  /** Short description of the memory */
  summary: string;
}

export interface SceneCommand {
  type: "scene";
  /** Description of the scene/scenario the character wants to play out */
  scenario: string;
  /** Optional background suggestion */
  background?: string;
  /** Optional plot plan / outline for how the scene unfolds */
  plan?: string;
}

export interface CallCommand {
  /** Ring the user for a Conversation-mode audio call. Param-less or optional reason/greeting. */
  type: "call";
  reason?: string;
  /** Optional first thing to say after the user answers. */
  greeting?: string;
}

export interface UnoCommand {
  /** Start a game of UNO at the table. Param-less; the system deals + runs the game. */
  type: "uno";
}

export interface ChessCommand {
  /** Start a one-on-one chess game against the user. Param-less; the system sets up + runs the board. */
  type: "chess";
}

export interface PokerCommand {
  /** Start a game of Texas Hold'em poker at the table. Param-less; the system seats + runs the game. */
  type: "poker";
}

export interface EightballCommand {
  /** Start a one-on-one 8-ball pool game against the user. Param-less; the system racks + runs the table. */
  type: "eightball";
}

export interface TicTacToeCommand {
  /** Start a one-on-one tic-tac-toe game against the user. Param-less; the system sets up + runs the board. */
  type: "tic_tac_toe";
}

export interface RockPaperScissorsCommand {
  /** Start a one-on-one rock-paper-scissors match against the user. Param-less; the system sets up + runs the match. */
  type: "rock_paper_scissors";
}

export interface CapabilityConversationCommand {
  type: "capability";
  commandType: string;
  payload: string | null;
}

export interface InfluenceCommand {
  type: "influence";
  /** The OOC influence text to inject into the connected roleplay */
  content: string;
}

export interface NoteCommand {
  type: "note";
  /** The durable note text to persist in the connected roleplay's prompt until cleared */
  content: string;
}

export interface DirectMessageCommand {
  type: "dm";
  /** Target character name or ID */
  character: string;
  /** Text the character sends in the generated conversation DM */
  message: string;
  /** `private`: a 1:1 chat with the character even when the Roleplay has a linked Conversation (#10937). */
  to?: "private";
  /** Original command text, used to strip or visible-fallback individual commands. */
  raw?: string;
  /** Resolved by the generation route once the target is verified as a real character card. */
  resolvedCharacterId?: string;
  resolvedCharacterName?: string;
  /** Which saved Roleplay activity this DM is, set once the reply is saved, so its delivery is written back there. */
  roleplayActivityTarget?: { messageId: string; swipeIndex: number; activityIndex: number };
}

export interface HapticCommand {
  type: "haptic";
  action: HapticDeviceAction;
  /** Intensity / speed (0.0-1.0) */
  intensity?: number;
  /** Duration in seconds */
  duration?: number;
  /** Named output pattern. */
  pattern?: HapticFeedbackPattern;
}

export interface GalleryPictureCommand {
  /** Send a picture already in a character's Gallery, by the id the prompt listed it under (#10889). */
  type: "gallery";
  id: string;
  /** Whose Galleries the id may come from. Unset: only the character the command is credited to. */
  ownerIds?: string[];
}

export interface SpotifyCommand {
  type: "spotify";
  /** Exact song title to play */
  title: string;
  /** Artist name to disambiguate the track */
  artist: string;
}

export interface YouTubeCommand {
  type: "youtube";
  /** YouTube search query to resolve on the client player */
  query: string;
}

export interface ReactCommand {
  type: "react";
  /** The reaction token: a unicode emoji (e.g. "😂") or a custom-emoji ref `:name:`. */
  emoji: string;
  /**
   * Optional target character name (`[react: 😂 to "Name"]`): react to that
   * character's most recent part instead of the user's latest message. Resolved
   * against chat characters at execution time; unresolvable names fall back to
   * the default user-message target.
   */
  targetCharacter?: string;
}

// Assistant commands (Professor Mari)

export interface CreatePersonaCommand {
  type: "create_persona";
  name: string;
  description?: string;
  personality?: string;
  appearance?: string;
  aboutMe?: string;
}

export interface CreateCharacterCommand {
  type: "create_character";
  name: string;
  summary?: string;
  description?: string;
  personality?: string;
  firstMessage?: string;
  scenario?: string;
  backstory?: string;
  appearance?: string;
  aboutMe?: string;
  mesExample?: string;
  creatorNotes?: string;
  systemPrompt?: string;
  postHistoryInstructions?: string;
  creator?: string;
  characterVersion?: string;
  tags?: string[];
  alternateGreetings?: string[];
  talkativeness?: number;
  fav?: boolean;
  world?: string;
  depthPrompt?: string;
  depthPromptDepth?: number;
  depthPromptRole?: "system" | "user" | "assistant";
}

export interface UpdateCharacterCommand {
  type: "update_character";
  name: string;
  summary?: string;
  description?: string;
  personality?: string;
  firstMessage?: string;
  scenario?: string;
  backstory?: string;
  appearance?: string;
  aboutMe?: string;
  mesExample?: string;
  creatorNotes?: string;
  systemPrompt?: string;
  postHistoryInstructions?: string;
  creator?: string;
  characterVersion?: string;
  tags?: string[];
  alternateGreetings?: string[];
  talkativeness?: number;
  fav?: boolean;
  world?: string;
  depthPrompt?: string;
  depthPromptDepth?: number;
  depthPromptRole?: "system" | "user" | "assistant";
}

export interface UpdatePersonaCommand {
  type: "update_persona";
  name: string;
  description?: string;
  personality?: string;
  appearance?: string;
  scenario?: string;
  backstory?: string;
  aboutMe?: string;
}

export interface CreateLorebookEntryCommand {
  name: string;
  /** Forward-slash folder path inside the lorebook. Missing folders are created. */
  path?: string;
  content?: string;
  description?: string;
  keys?: string[];
  secondaryKeys?: string[];
  tag?: string;
  constant?: boolean;
  selective?: boolean;
}

export interface UpdateLorebookEntryCommand extends CreateLorebookEntryCommand {
  /** Existing entry name to match when renaming or disambiguating. Defaults to name. */
  matchName?: string;
}

export interface CreateLorebookCommand {
  type: "create_lorebook";
  name: string;
  description?: string;
  category?: string;
  tags?: string[];
  folders?: string[];
  entries?: CreateLorebookEntryCommand[];
}

export interface UpdateLorebookCommand {
  type: "update_lorebook";
  /** Existing lorebook name to update. */
  name: string;
  /** Optional new display name for the lorebook. */
  newName?: string;
  description?: string;
  category?: string;
  tags?: string[];
  folders?: string[];
  entries?: UpdateLorebookEntryCommand[];
}

export interface CreatePresetSectionCommand {
  name: string;
  content?: string;
  identifier?: string;
  role?: "system" | "user" | "assistant";
  enabled?: boolean;
  groupName?: string;
  injectionPosition?: "ordered" | "depth";
  injectionDepth?: number;
  injectionOrder?: number;
  forbidOverrides?: boolean;
  skipWrap?: boolean;
}

export interface CreatePresetGroupCommand {
  name: string;
  parentGroupName?: string;
  order?: number;
  enabled?: boolean;
}

export interface CreatePresetChoiceOptionCommand {
  id?: string;
  label: string;
  value: string;
}

export interface CreatePresetChoiceBlockCommand {
  variableName: string;
  question: string;
  options: CreatePresetChoiceOptionCommand[];
  multiSelect?: boolean;
  separator?: string;
  randomPick?: boolean;
  displayMode?: "auto" | "buttons" | "listbox";
  optionSort?: "manual" | "alphabetical";
}

export interface CreatePresetCommand {
  type: "create_preset";
  name: string;
  description?: string;
  wrapFormat?: "xml" | "markdown" | "none";
  author?: string;
  groups?: CreatePresetGroupCommand[];
  sections?: CreatePresetSectionCommand[];
  choiceBlocks?: CreatePresetChoiceBlockCommand[];
}

export interface CreateChatCommand {
  type: "create_chat";
  character: string;
  mode?: "conversation" | "roleplay";
}

export interface NavigateCommand {
  type: "navigate";
  panel: string;
  tab?: string;
}

export interface FetchCommand {
  type: "fetch";
  /** What kind of item to fetch */
  fetchType: "character" | "persona" | "lorebook" | "chat" | "preset";
  /** Name of the item to retrieve */
  name: string;
}

export interface SuggestionsCommand {
  type: "suggestions";
  suggestions: unknown;
}

export interface PlanCommand {
  type: "plan";
  plan: unknown;
}

export type AssistantCommand =
  | CreatePersonaCommand
  | CreateCharacterCommand
  | UpdateCharacterCommand
  | UpdatePersonaCommand
  | CreateLorebookCommand
  | UpdateLorebookCommand
  | CreatePresetCommand
  | CreateChatCommand
  | NavigateCommand
  | FetchCommand
  | SuggestionsCommand
  | PlanCommand;

export type CharacterCommand =
  | ScheduleUpdateCommand
  | CrossPostCommand
  | SelfieCommand
  | VideoCommand
  | MemoryCommand
  | SceneCommand
  | CallCommand
  | UnoCommand
  | ChessCommand
  | PokerCommand
  | EightballCommand
  | TicTacToeCommand
  | RockPaperScissorsCommand
  | CapabilityConversationCommand
  | InfluenceCommand
  | NoteCommand
  | DirectMessageCommand
  | HapticCommand
  | SpotifyCommand
  | YouTubeCommand
  | ReactCommand
  | GalleryPictureCommand
  | AssistantCommand;

// Param block matcher: any char that isn't `"` or `]`, OR a complete
// double-quoted string (with `\"`-style escapes). Lets a `]` inside a
// quoted parameter value (e.g. `description="Status: [VIP]"`) sit inside
// the command instead of terminating it early. The inner alternative
// excludes `\\` so backslash is only consumed by the escape branch —
// otherwise an escape-heavy value can trigger catastrophic backtracking.
const QUOTED_PARAM_BLOCK = '(?:[^"\\]]|"(?:\\\\.|[^"\\\\])*")*';

const INFLUENCE_OPEN_TAG = "<influence>";
const INFLUENCE_CLOSE_TAG = "</influence>";
const INFLUENCE_OPEN_BRACKET = "[influence:";

/**
 * The history line for something a reply passed on (formatSentInfluenceLine). Its text may hold two levels of brackets.
 * The name is limited and deeper brackets end the text, so a reply full of openers stays cheap (#11182).
 */
const COPIED_PASSED_ON = String.raw`\[Passed to (?:"[^\n]{1,200}?"|the roleplay): (?:[^[\]]|\[(?:[^[\]]|\[[^[\]]*\])*\])*\]`;
// A line of its own goes whole. Within a line the line break stays: the next line may be another speaker's.
const COPIED_PASSED_ON_RE = new RegExp(`^[ \\t]*${COPIED_PASSED_ON}[ \\t]*(?:\\n|$)|${COPIED_PASSED_ON}`, "gim");

/**
 * A reply without the "[Passed to …]" lines a model copied from its history (#11182). The line only reports an earlier
 * `[influence]`, so a copy passes nothing on.
 */
export function stripCopiedPassedOnLines(text: string): string {
  const stripped = text.replace(COPIED_PASSED_ON_RE, "");
  return stripped === text ? text : stripped.trim();
}

/**
 * Where `needle` (lowercase ASCII) next starts in `text` at or after `from`, ignoring ASCII case, or -1. The offsets are
 * the text's own: lowercasing the whole text first would shift them past a character such as "İ".
 */
function indexOfAsciiCaseless(text: string, needle: string, from: number): number {
  outer: for (let index = Math.max(0, from); index + needle.length <= text.length; index++) {
    for (let offset = 0; offset < needle.length; offset++) {
      let code = text.charCodeAt(index + offset);
      if (code >= 65 && code <= 90) code += 32;
      if (code !== needle.charCodeAt(offset)) continue outer;
    }
    return index;
  }
  return -1;
}

/**
 * A reply's text without its influence commands, read as the parser reads them: `<influence>…</influence>` and
 * `[influence: …]`, where a quoted value may hold a `]`. No backtracking regex, since it runs on model output (#10961):
 * each search goes on from where the last one ended. A command that never closes stays as written, and the search goes
 * on past it for the complete ones after it.
 * ponytail: a bracket command ends at the next command's opener even inside its quotes, which keeps the scan linear; a
 * quoted value that holds a whole "<influence>" or "[influence:" is left in place (the parser would take it).
 */
export function stripInfluenceCommands(text: string): string {
  let out = "";
  let at = 0;
  let tag = indexOfAsciiCaseless(text, INFLUENCE_OPEN_TAG, 0);
  let bracket = indexOfAsciiCaseless(text, INFLUENCE_OPEN_BRACKET, 0);
  // The next closing tag at or after the current one; -2 until looked up, -1 once there is none left.
  let close = -2;
  while (tag >= 0 || bracket >= 0) {
    const isTag = tag >= 0 && (bracket < 0 || tag < bracket);
    const start = isTag ? tag : bracket;
    let end = -1;
    let nextBracket = -1;
    if (isTag) {
      if (close === -2 || (close >= 0 && close < start)) close = indexOfAsciiCaseless(text, INFLUENCE_CLOSE_TAG, start);
      if (close >= 0) end = close + INFLUENCE_CLOSE_TAG.length;
      // No closing tag anywhere after it: no later tag closes either.
      else tag = -1;
    } else {
      nextBracket = indexOfAsciiCaseless(text, INFLUENCE_OPEN_BRACKET, start + 1);
      const limit = Math.min(tag >= 0 ? tag : text.length, nextBracket >= 0 ? nextBracket : text.length);
      let quoted = false;
      for (let index = start + INFLUENCE_OPEN_BRACKET.length; index < limit; index++) {
        const char = text[index];
        if (quoted && char === "\\") index++;
        else if (char === '"') quoted = !quoted;
        else if (!quoted && char === "]") {
          end = index + 1;
          break;
        }
      }
      if (end < 0) bracket = nextBracket;
    }
    if (end < 0) continue;
    out += text.slice(at, start);
    at = end;
    if (tag >= 0 && tag < end) tag = indexOfAsciiCaseless(text, INFLUENCE_OPEN_TAG, end);
    if (bracket >= 0 && bracket < end) {
      bracket = nextBracket >= end ? nextBracket : indexOfAsciiCaseless(text, INFLUENCE_OPEN_BRACKET, end);
    }
  }
  return out + text.slice(at);
}

/** Regex patterns for each command type */
const SCHEDULE_UPDATE_RE = new RegExp(`\\[schedule_update:\\s*(${QUOTED_PARAM_BLOCK})\\]`, "gi");
const CROSS_POST_RE = /\[cross_post:\s*target="([^"]+)"\]/gi;
// [selfie], [selfie: context="…"], [selfie: "…"], [selfie: …] and [selfie: with="A, B" context="…"] (either order).
const SELFIE_RE =
  /\[selfie(?::\s*(?:with="([^"]*)"(?:\s*,?\s*context="([^"]*)")?|context="([^"]*)"(?:\s*,?\s*with="([^"]*)")?|"([^"]*)"|([^\]\r\n"]+)))?\]/gi;
/** The most people `with=` adds to the one sending the selfie. */
const SELFIE_WITH_MAX = 6;
// Free text may quote dialogue or on-screen text, wrap lines and hold brackets of its own ("[Shot 1]"), so it runs
// to the "]" that closes the tag. Free text has no length cap: a long description is shortened by the Prompt Model
// when the clip is made.
const VIDEO_TAG_START_RE = /\[video(?=\s*[:\]])/giu;

/**
 * Every `[video]` tag, read with its brackets balanced. `context` is null for a tag that never closes: it makes no
 * clip and is hidden to the end of its line, so it cannot swallow the rest of the reply.
 */
function readVideoTags(content: string): Array<{ start: number; end: number; context: string | undefined | null }> {
  const tags: Array<{ start: number; end: number; context: string | undefined | null }> = [];
  // Every "[" is paired with its closing "]" in one pass, so unclosed tags never rescan the rest of the reply.
  const closeOf = new Map<number, number>();
  const open: number[] = [];
  for (let i = 0; i < content.length; i++) {
    if (content[i] === "[") open.push(i);
    else if (content[i] === "]" && open.length > 0) closeOf.set(open.pop()!, i);
  }
  VIDEO_TAG_START_RE.lastIndex = 0;
  for (let match = VIDEO_TAG_START_RE.exec(content); match; match = VIDEO_TAG_START_RE.exec(content)) {
    const close = closeOf.get(match.index);
    let end = close === undefined ? -1 : close + 1;
    if (end < 0) {
      const lineEnd = content.indexOf("\n", match.index);
      end = lineEnd < 0 ? content.length : lineEnd;
      tags.push({ start: match.index, end, context: null });
    } else {
      const body = content
        .slice(match.index + "[video".length, end - 1)
        .replace(/^\s*:?\s*/u, "")
        .trim();
      const quoted = body.match(/^(?:context=)?"([\s\S]*)"$/u)?.[1];
      tags.push({ start: match.index, end, context: (quoted ?? body).trim() || undefined });
    }
    VIDEO_TAG_START_RE.lastIndex = end;
  }
  return tags;
}

function stripVideoTags(content: string): string {
  let out = "";
  let from = 0;
  for (const tag of readVideoTags(content)) {
    out += content.slice(from, tag.start);
    from = tag.end;
  }
  return out + content.slice(from);
}
const GALLERY_RE = new RegExp(`\\[gallery:\\s*(${QUOTED_PARAM_BLOCK})\\]`, "gi");
/**
 * A reply's text without its [gallery] tags, also those that name no picture, tidied as parseCharacterCommands does;
 * a text without one comes back unchanged.
 */
export function stripGalleryTags(content: string): string {
  const stripped = content.replace(GALLERY_RE, "");
  return stripped === content ? content : stripped.replace(/\n{3,}/g, "\n\n").trim();
}
const MEMORY_RE = /\[memory:\s*target="([^"]+)"\s*,\s*summary="([^"]+)"\]/gi;
const SCENE_RE = new RegExp(`\\[scene:\\s*(${QUOTED_PARAM_BLOCK})\\]`, "gi");
const CALL_RE = new RegExp(`\\[call(?::\\s*(${QUOTED_PARAM_BLOCK}))?\\]`, "gi");
const HAPTIC_RE = new RegExp(`\\[haptic:\\s*(${QUOTED_PARAM_BLOCK})\\]`, "gi");
const SPOTIFY_RE = new RegExp(`\\[spotify:\\s*(${QUOTED_PARAM_BLOCK})\\]`, "gi");
const YOUTUBE_RE = new RegExp(`\\[youtube:\\s*(${QUOTED_PARAM_BLOCK})\\]`, "gi");
// React with an emoji. Accepts [react: emoji="😂"], [react: "😂"], or [react: 😂]
// — and likewise for a custom emoji ref :name:. An optional trailing
// `to "Character Name"` (quotes optional) aims the reaction at that character's
// most recent part instead of the user's latest message.
// Deliberately a single-quantifier capture of the whole bracket body: a
// suffix-aware regex with overlapping whitespace quantifiers is super-linear on
// degenerate inputs (ReDoS), so the short captured body is split
// deterministically in parseReactBody instead.
const REACT_RE = /\[react:([^\]\r\n]+)\]/gi;

/** Split a `[react: ...]` body into its emoji token + optional `to "Name"` target. */
function parseReactBody(body: string): { emoji: string; targetCharacter?: string } | null {
  const trimmed = body.trim();
  // Tolerate spaces around '=' — a common model malformation of the advertised
  // emoji="…" syntax.
  const keyForm = trimmed.match(/^emoji\s*=\s*"/i);
  let emoji: string;
  let rest: string;
  let quotedForm = false;
  if (keyForm) {
    quotedForm = true;
    const close = trimmed.indexOf('"', keyForm[0].length);
    if (close === -1) return null;
    emoji = trimmed.slice(keyForm[0].length, close).trim();
    rest = trimmed.slice(close + 1);
  } else if (trimmed.startsWith('"')) {
    quotedForm = true;
    const close = trimmed.indexOf('"', 1);
    if (close === -1) return null;
    emoji = trimmed.slice(1, close).trim();
    rest = trimmed.slice(close + 1);
  } else {
    const ws = trimmed.search(/\s/);
    emoji = ws === -1 ? trimmed : trimmed.slice(0, ws);
    rest = ws === -1 ? "" : trimmed.slice(ws);
  }
  if (!emoji || /^to$/i.test(emoji)) return null;
  const suffix = rest.trim();
  if (suffix) {
    const toMatch = suffix.match(/^to\s+(.+)$/i);
    if (toMatch) {
      let target = toMatch[1]!.trim();
      if (target.startsWith('"')) {
        // Take the quoted name, tolerating junk after (or a missing) closing quote.
        const close = target.indexOf('"', 1);
        target = (close > 0 ? target.slice(1, close) : target.slice(1)).trim();
      }
      return target ? { emoji, targetCharacter: target } : { emoji };
    }
    // No recognizable target marker after a bare token — keep the old grammar's
    // behavior where the whole body was the (possibly junk) emoji token. Bodies
    // containing quotes were unreachable under the old grammar (prose asides
    // like `[react: she said "hi"]`) — reject them rather than minting a junk
    // text chip.
    if (!quotedForm) return trimmed.includes('"') ? null : { emoji: trimmed };
  }
  return emoji.includes('"') ? null : { emoji };
}
const DIRECT_MESSAGE_RE = new RegExp(`\\[dm:\\s*(${QUOTED_PARAM_BLOCK})\\]`, "gi");
const INFLUENCE_RE = /<influence>([\s\S]*?)<\/influence>/gi;
const NOTE_RE = /<note>([\s\S]*?)<\/note>/gi;
const INFLUENCE_BRACKET_RE = new RegExp(`\\[influence:\\s*(${QUOTED_PARAM_BLOCK})\\]`, "gi");
const NOTE_BRACKET_RE = new RegExp(`\\[note:\\s*(${QUOTED_PARAM_BLOCK})\\]`, "gi");

// Assistant command regexes
const CREATE_PERSONA_RE = new RegExp(`\\[create_persona:\\s*(${QUOTED_PARAM_BLOCK})\\]`, "gi");
const CREATE_CHARACTER_RE = new RegExp(`\\[create_character:\\s*(${QUOTED_PARAM_BLOCK})\\]`, "gi");
const UPDATE_CHARACTER_RE = new RegExp(`\\[update_character:\\s*(${QUOTED_PARAM_BLOCK})\\]`, "gi");
const UPDATE_PERSONA_RE = new RegExp(`\\[update_persona:\\s*(${QUOTED_PARAM_BLOCK})\\]`, "gi");
const CREATE_LOREBOOK_RE = new RegExp(`\\[create_lorebook:\\s*(${QUOTED_PARAM_BLOCK})\\]`, "gi");
const CREATE_LOREBOOK_BLOCK_RE = /<create_lorebook>([\s\S]*?)<\/create_lorebook>/gi;
const UPDATE_LOREBOOK_BLOCK_RE = /<update_lorebook>([\s\S]*?)<\/update_lorebook>/gi;
const CREATE_PRESET_BLOCK_RE = /<create_preset>([\s\S]*?)<\/create_preset>/gi;
const SUGGESTIONS_BLOCK_RE = /<suggestions>([\s\S]*?)<\/suggestions>/gi;
const PLAN_BLOCK_RE = /<plan>([\s\S]*?)<\/plan>/gi;
const CREATE_CHAT_RE = new RegExp(`\\[create_chat:\\s*(${QUOTED_PARAM_BLOCK})\\]`, "gi");
const NAVIGATE_RE = new RegExp(`\\[navigate:\\s*(${QUOTED_PARAM_BLOCK})\\]`, "gi");
const FETCH_RE = new RegExp(`\\[fetch:\\s*(${QUOTED_PARAM_BLOCK})\\]`, "gi");

function decodeQuotedParamValue(value: string): string {
  return value.replace(/\\(["\\nrt])/g, (_match, escaped: string) => {
    switch (escaped) {
      case "n":
        return "\n";
      case "r":
        return "\r";
      case "t":
        return "\t";
      default:
        return escaped;
    }
  });
}

const QUOTE_PAIRS: Record<string, string> = {
  '"': '"',
  "\u201c": "\u201d",
  "\u201d": "\u201d",
  "\u2018": "\u2019",
  "\u2019": "\u2019",
};

export function parseQuotedParam(params: string, key: string, allowEmpty = false): string | undefined {
  const range = quotedParamRange(params, key);
  if (!range) return undefined;
  const value = decodeQuotedParamValue(range.rawValue);
  if (!allowEmpty && value.length === 0) return undefined;
  return value;
}

/** Where a quoted `key="…"` sits: from the key to its closing quote, which is followed by the end, a comma or a key. */
function quotedParamRange(params: string, key: string): { start: number; end: number; rawValue: string } | undefined {
  const match = params.match(new RegExp(`${key}\\s*=\\s*(["\u201c\u201d\u2018\u2019])`));
  if (!match || match.index === undefined) return undefined;

  const openingQuote = match[1] ?? '"';
  const closingQuote = QUOTE_PAIRS[openingQuote] ?? openingQuote;
  let rawValue = "";
  let index = match.index + match[0].length;

  while (index < params.length) {
    const char = params[index] ?? "";
    const nextChar = params[index + 1];

    if (char === "\\" && nextChar !== undefined) {
      rawValue += char + nextChar;
      index += 2;
      continue;
    }

    const remainder = params.slice(index + 1).trimStart();
    if (
      char === closingQuote &&
      (remainder.length === 0 || remainder.startsWith(",") || /^[A-Za-z_][A-Za-z0-9_]*\s*=/.test(remainder))
    ) {
      break;
    }

    rawValue += char;
    index += 1;
  }

  if (index >= params.length) return undefined;
  return { start: match.index, end: index + 1, rawValue };
}

function parseCommandTextParam(params: string, keys: string[]): string {
  for (const key of keys) {
    const value = parseQuotedParam(params, key);
    if (value !== undefined) return value;
  }
  return params
    .trim()
    .replace(/^["“”‘’]\s*/, "")
    .replace(/\s*["“”‘’]$/, "")
    .trim();
}

function parseStringList(value: string | undefined): string[] | undefined {
  if (value === undefined) return undefined;
  if (value.trim().length === 0) return [];
  const delimiter = value.includes("||") ? "||" : ",";
  return value
    .split(delimiter)
    .map((item) => item.trim())
    .filter(Boolean);
}

function parseBooleanParam(params: string, key: string): boolean | undefined {
  const match = params.match(new RegExp(`${key}=(true|false)`, "i"));
  if (!match) return undefined;
  return match[1]?.toLowerCase() === "true";
}

function parseUnknownStringList(raw: unknown): string[] | undefined {
  if (Array.isArray(raw)) {
    const values = raw.map((value) => String(value).trim()).filter(Boolean);
    return values.length ? values : undefined;
  }
  if (typeof raw !== "string") return undefined;
  const values = parseStringList(raw);
  return values && values.length ? values : undefined;
}

function parseFolderPathList(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const values = raw
    .filter((value): value is string => typeof value === "string")
    .map((value) => value.trim())
    .filter(Boolean);
  return values.length ? values : undefined;
}

function parseLorebookEntriesParam(raw: string): CreateLorebookEntryCommand[] | undefined {
  const entries = raw
    .split(/\s*\|\|\s*/)
    .map((chunk): CreateLorebookEntryCommand | null => {
      const [name, keys, content, description] = chunk.split(/\s*\|\s*/);
      const entryName = name?.trim();
      if (!entryName) return null;
      return {
        name: entryName,
        keys: parseUnknownStringList(keys),
        content: content?.trim() || "",
        description: description?.trim() || undefined,
      } satisfies CreateLorebookEntryCommand;
    })
    .filter((entry): entry is CreateLorebookEntryCommand => entry !== null);
  return entries.length ? entries : undefined;
}

function stripJsonFence(raw: string): string {
  return raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

function parseJsonValue(raw: string): unknown | null {
  try {
    return JSON.parse(stripJsonFence(raw)) as unknown;
  } catch {
    return null;
  }
}

/**
 * Suggestion-chip payloads come from free-form model output, which commonly drifts from
 * strict JSON (trailing commas, single-quoted strings, smart quotes from a "helpful"
 * autocorrect). A single stray comma would otherwise silently drop the whole chip set with
 * no visible symptom other than "Mari said she had suggestions but none appeared" - so this
 * repairs the common near-miss cases before giving up.
 */
function parseLenientJsonValue(raw: string): unknown | null {
  const direct = parseJsonValue(raw);
  if (direct !== null) return direct;
  const repaired = raw
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/,\s*([\]}])/g, "$1")
    .replace(/'([^'\\]*)'/g, (_match, inner: string) => `"${inner.replace(/"/g, '\\"')}"`);
  return parseJsonValue(repaired);
}

function findBracketJsonCommandBlocks(content: string, commandName: string): string[] {
  const blocks: string[] = [];
  const marker = `[${commandName}:`;
  let cursor = 0;
  while (cursor < content.length) {
    const start = content.toLowerCase().indexOf(marker, cursor);
    if (start === -1) break;
    let index = start + marker.length;
    while (/\s/.test(content[index] ?? "")) index += 1;
    const opening = content[index];
    const closing = opening === "[" ? "]" : opening === "{" ? "}" : null;
    if (!closing) {
      cursor = start + marker.length;
      continue;
    }
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (; index < content.length; index += 1) {
      const char = content[index] ?? "";
      if (inString) {
        if (escaped) escaped = false;
        else if (char === "\\") escaped = true;
        else if (char === '"') inString = false;
        continue;
      }
      if (char === '"') {
        inString = true;
        continue;
      }
      if (char === opening) depth += 1;
      else if (char === closing) {
        depth -= 1;
        if (depth === 0 && content[index + 1] === "]") {
          blocks.push(content.slice(start + marker.length, index + 1).trim());
          cursor = index + 2;
          break;
        }
      }
    }
    if (index >= content.length) cursor = start + marker.length;
  }
  return blocks;
}

function stripBracketJsonCommandBlocks(content: string, commandName: string): string {
  const marker = `[${commandName}:`;
  let result = "";
  let cursor = 0;
  while (cursor < content.length) {
    const start = content.toLowerCase().indexOf(marker, cursor);
    if (start === -1) break;
    let index = start + marker.length;
    while (/\s/.test(content[index] ?? "")) index += 1;
    const opening = content[index];
    const closing = opening === "[" ? "]" : opening === "{" ? "}" : null;
    if (!closing) {
      cursor = start + marker.length;
      continue;
    }
    let depth = 0;
    let inString = false;
    let escaped = false;
    let end = -1;
    for (; index < content.length; index += 1) {
      const char = content[index] ?? "";
      if (inString) {
        if (escaped) escaped = false;
        else if (char === "\\") escaped = true;
        else if (char === '"') inString = false;
        continue;
      }
      if (char === '"') {
        inString = true;
        continue;
      }
      if (char === opening) depth += 1;
      else if (char === closing) {
        depth -= 1;
        if (depth === 0 && content[index + 1] === "]") {
          end = index + 2;
          break;
        }
      }
    }
    if (end === -1) {
      cursor = start + marker.length;
      continue;
    }
    result += content.slice(cursor, start);
    cursor = end;
  }
  return result + content.slice(cursor);
}

function parseLorebookBlock(raw: string): CreateLorebookCommand | null {
  try {
    const parsed = JSON.parse(stripJsonFence(raw)) as Record<string, unknown>;
    const name = typeof parsed.name === "string" ? parsed.name.trim() : "";
    if (!name) return null;

    const rawEntries = Array.isArray(parsed.entries) ? parsed.entries : [];
    const entries = rawEntries
      .map((entry): CreateLorebookEntryCommand | null => {
        if (!entry || typeof entry !== "object") return null;
        const data = entry as Record<string, unknown>;
        const entryName = typeof data.name === "string" ? data.name.trim() : "";
        if (!entryName) return null;
        return {
          name: entryName,
          path: typeof data.path === "string" ? data.path.trim() : undefined,
          content: typeof data.content === "string" ? data.content : "",
          description: typeof data.description === "string" ? data.description : undefined,
          keys: parseUnknownStringList(data.keys),
          secondaryKeys: parseUnknownStringList(data.secondaryKeys),
          tag: typeof data.tag === "string" ? data.tag : undefined,
          constant: typeof data.constant === "boolean" ? data.constant : undefined,
          selective: typeof data.selective === "boolean" ? data.selective : undefined,
        } satisfies CreateLorebookEntryCommand;
      })
      .filter((entry): entry is CreateLorebookEntryCommand => entry !== null);

    return {
      type: "create_lorebook",
      name,
      description: typeof parsed.description === "string" ? parsed.description : undefined,
      category: typeof parsed.category === "string" ? parsed.category : undefined,
      tags: parseUnknownStringList(parsed.tags),
      folders: parseFolderPathList(parsed.folders),
      entries: entries.length ? entries : undefined,
    };
  } catch {
    return null;
  }
}

function parseUpdateLorebookBlock(raw: string): UpdateLorebookCommand | null {
  try {
    const parsed = JSON.parse(stripJsonFence(raw)) as Record<string, unknown>;
    const name = typeof parsed.name === "string" ? parsed.name.trim() : "";
    if (!name) return null;

    const rawEntries = Array.isArray(parsed.entries) ? parsed.entries : [];
    const entries = rawEntries
      .map((entry): UpdateLorebookEntryCommand | null => {
        if (!entry || typeof entry !== "object") return null;
        const data = entry as Record<string, unknown>;
        const nestedEntry = data.entry && typeof data.entry === "object" ? (data.entry as Record<string, unknown>) : {};
        const entryName =
          typeof data.name === "string"
            ? data.name.trim()
            : typeof nestedEntry.name === "string"
              ? nestedEntry.name.trim()
              : "";
        if (!entryName) return null;
        return {
          name: entryName,
          matchName: typeof data.matchName === "string" ? data.matchName.trim() : undefined,
          path:
            typeof data.path === "string"
              ? data.path.trim()
              : typeof nestedEntry.path === "string"
                ? nestedEntry.path.trim()
                : undefined,
          content:
            typeof data.content === "string"
              ? data.content
              : typeof nestedEntry.content === "string"
                ? nestedEntry.content
                : undefined,
          description:
            typeof data.description === "string"
              ? data.description
              : typeof nestedEntry.description === "string"
                ? nestedEntry.description
                : undefined,
          keys: parseUnknownStringList(data.keys ?? nestedEntry.keys),
          secondaryKeys: parseUnknownStringList(data.secondaryKeys ?? nestedEntry.secondaryKeys),
          tag:
            typeof data.tag === "string" ? data.tag : typeof nestedEntry.tag === "string" ? nestedEntry.tag : undefined,
          constant:
            typeof data.constant === "boolean"
              ? data.constant
              : typeof nestedEntry.constant === "boolean"
                ? nestedEntry.constant
                : undefined,
          selective:
            typeof data.selective === "boolean"
              ? data.selective
              : typeof nestedEntry.selective === "boolean"
                ? nestedEntry.selective
                : undefined,
        } satisfies UpdateLorebookEntryCommand;
      })
      .filter((entry): entry is UpdateLorebookEntryCommand => entry !== null);

    return {
      type: "update_lorebook",
      name,
      newName: typeof parsed.newName === "string" ? parsed.newName.trim() : undefined,
      description: typeof parsed.description === "string" ? parsed.description : undefined,
      category: typeof parsed.category === "string" ? parsed.category : undefined,
      tags: parseUnknownStringList(parsed.tags),
      folders: parseFolderPathList(parsed.folders),
      entries: entries.length ? entries : undefined,
    };
  } catch {
    return null;
  }
}

function parsePresetRole(raw: unknown): CreatePresetSectionCommand["role"] | undefined {
  if (raw !== "system" && raw !== "user" && raw !== "assistant") return undefined;
  return raw;
}

function parsePresetWrapFormat(raw: unknown): CreatePresetCommand["wrapFormat"] | undefined {
  if (raw !== "xml" && raw !== "markdown" && raw !== "none") return undefined;
  return raw;
}

function parsePresetInjectionPosition(raw: unknown): CreatePresetSectionCommand["injectionPosition"] | undefined {
  if (raw !== "ordered" && raw !== "depth") return undefined;
  return raw;
}

function parseOptionalInteger(raw: unknown): number | undefined {
  if (typeof raw !== "number") return undefined;
  if (!Number.isSafeInteger(raw)) return undefined;
  if (raw < 0) return undefined;
  return raw;
}

function parseCreatePresetBlock(raw: string): CreatePresetCommand | null {
  try {
    const parsed = JSON.parse(stripJsonFence(raw)) as Record<string, unknown>;
    const name = typeof parsed.name === "string" ? parsed.name.trim() : "";
    if (!name) return null;

    const rawGroups = Array.isArray(parsed.groups) ? parsed.groups : [];
    const groups = rawGroups
      .map((group): CreatePresetGroupCommand | null => {
        if (!group || typeof group !== "object") return null;
        const data = group as Record<string, unknown>;
        const groupName = typeof data.name === "string" ? data.name.trim() : "";
        if (!groupName) return null;
        return {
          name: groupName,
          parentGroupName: typeof data.parentGroupName === "string" ? data.parentGroupName.trim() : undefined,
          order: parseOptionalInteger(data.order),
          enabled: typeof data.enabled === "boolean" ? data.enabled : undefined,
        };
      })
      .filter((group): group is CreatePresetGroupCommand => group !== null);

    const rawSections = Array.isArray(parsed.sections) ? parsed.sections : [];
    const sections = rawSections
      .map((section): CreatePresetSectionCommand | null => {
        if (!section || typeof section !== "object") return null;
        const data = section as Record<string, unknown>;
        const sectionName = typeof data.name === "string" ? data.name.trim() : "";
        if (!sectionName) return null;
        return {
          name: sectionName,
          content: typeof data.content === "string" ? data.content : "",
          identifier: typeof data.identifier === "string" ? data.identifier.trim() : undefined,
          role: parsePresetRole(data.role),
          enabled: typeof data.enabled === "boolean" ? data.enabled : undefined,
          groupName:
            typeof data.groupName === "string"
              ? data.groupName.trim()
              : typeof data.group === "string"
                ? data.group.trim()
                : undefined,
          injectionPosition: parsePresetInjectionPosition(data.injectionPosition),
          injectionDepth: parseOptionalInteger(data.injectionDepth),
          injectionOrder: parseOptionalInteger(data.injectionOrder),
          forbidOverrides: typeof data.forbidOverrides === "boolean" ? data.forbidOverrides : undefined,
          skipWrap: typeof data.skipWrap === "boolean" ? data.skipWrap : undefined,
        } satisfies CreatePresetSectionCommand;
      })
      .filter((section): section is CreatePresetSectionCommand => section !== null);

    const rawChoiceBlocks = Array.isArray(parsed.choiceBlocks)
      ? parsed.choiceBlocks
      : Array.isArray(parsed.choices)
        ? parsed.choices
        : [];
    const choiceBlocks = rawChoiceBlocks
      .map((choiceBlock): CreatePresetChoiceBlockCommand | null => {
        if (!choiceBlock || typeof choiceBlock !== "object") return null;
        const data = choiceBlock as Record<string, unknown>;
        const variableName =
          typeof data.variableName === "string"
            ? data.variableName.trim()
            : typeof data.variable === "string"
              ? data.variable.trim()
              : typeof data.name === "string"
                ? data.name.trim()
                : typeof data.key === "string"
                  ? data.key.trim()
                  : "";
        const question =
          typeof data.question === "string"
            ? data.question.trim()
            : typeof data.prompt === "string"
              ? data.prompt.trim()
              : typeof data.label === "string"
                ? data.label.trim()
                : "";
        const rawOptions = Array.isArray(data.options)
          ? data.options
          : Array.isArray(data.choices)
            ? data.choices
            : Array.isArray(data.values)
              ? data.values
              : [];
        const options = rawOptions
          .map((option): CreatePresetChoiceOptionCommand | null => {
            if (typeof option === "string" || typeof option === "number" || typeof option === "boolean") {
              const text = String(option).trim();
              return text ? { label: text, value: text } : null;
            }
            if (!option || typeof option !== "object") return null;
            const optionData = option as Record<string, unknown>;
            const label =
              typeof optionData.label === "string"
                ? optionData.label.trim()
                : typeof optionData.value === "string"
                  ? optionData.value.trim()
                  : "";
            const value =
              typeof optionData.value === "string"
                ? optionData.value
                : typeof optionData.label === "string"
                  ? optionData.label
                  : "";
            if (!label || !value) return null;
            return {
              id: typeof optionData.id === "string" ? optionData.id.trim() : undefined,
              label,
              value,
            };
          })
          .filter((option): option is CreatePresetChoiceOptionCommand => option !== null);
        if (!variableName || !question || options.length === 0) return null;
        return {
          variableName,
          question,
          options,
          multiSelect: typeof data.multiSelect === "boolean" ? data.multiSelect : undefined,
          separator: typeof data.separator === "string" ? data.separator : undefined,
          randomPick: typeof data.randomPick === "boolean" ? data.randomPick : undefined,
          displayMode:
            data.displayMode === "auto" || data.displayMode === "buttons" || data.displayMode === "listbox"
              ? data.displayMode
              : undefined,
          optionSort: data.optionSort === "manual" || data.optionSort === "alphabetical" ? data.optionSort : undefined,
        };
      })
      .filter((choiceBlock): choiceBlock is CreatePresetChoiceBlockCommand => choiceBlock !== null);

    return {
      type: "create_preset",
      name,
      description: typeof parsed.description === "string" ? parsed.description : undefined,
      wrapFormat: parsePresetWrapFormat(parsed.wrapFormat),
      author: typeof parsed.author === "string" ? parsed.author : undefined,
      groups: groups.length ? groups : undefined,
      sections: sections.length ? sections : undefined,
      choiceBlocks: choiceBlocks.length ? choiceBlocks : undefined,
    };
  } catch {
    return null;
  }
}

function parseNumberParam(params: string, key: string): number | undefined {
  const match = params.match(new RegExp(`(?:^|[\\s,])${key}=(-?[0-9]+(?:\\.[0-9]+)?)(?=$|[\\s,])`, "i"));
  if (!match) return undefined;
  const value = Number.parseFloat(match[1] ?? "");
  return Number.isFinite(value) ? value : undefined;
}

function applyCommonCharacterFields(
  cmd: CreateCharacterCommand | UpdateCharacterCommand,
  params: string,
  options: { allowEmptyStrings: boolean },
) {
  const readText = (key: string) => parseQuotedParam(params, key, options.allowEmptyStrings);
  const assignText = <K extends keyof CreateCharacterCommand & keyof UpdateCharacterCommand>(
    key: K,
    paramName: string,
  ) => {
    const value = readText(paramName);
    if (value !== undefined) {
      cmd[key] = value as CreateCharacterCommand[K] & UpdateCharacterCommand[K];
    }
  };

  assignText("description", "description");
  assignText("summary", "summary");
  assignText("personality", "personality");
  assignText("firstMessage", "first_message");
  assignText("scenario", "scenario");
  assignText("backstory", "backstory");
  assignText("appearance", "appearance");
  assignText("aboutMe", "about_me");
  assignText("mesExample", "mes_example");
  assignText("creatorNotes", "creator_notes");
  assignText("systemPrompt", "system_prompt");
  assignText("postHistoryInstructions", "post_history_instructions");
  assignText("creator", "creator");
  assignText("characterVersion", "character_version");
  assignText("world", "world");
  assignText("depthPrompt", "depth_prompt");

  const tags = parseStringList(readText("tags"));
  if (tags !== undefined) cmd.tags = tags;

  const alternateGreetings = parseStringList(readText("alternate_greetings"));
  if (alternateGreetings !== undefined) cmd.alternateGreetings = alternateGreetings;

  const talkativeness = parseNumberParam(params, "talkativeness");
  if (talkativeness !== undefined) {
    cmd.talkativeness = Math.max(0, Math.min(1, talkativeness));
  }

  const fav = parseBooleanParam(params, "fav");
  if (fav !== undefined) cmd.fav = fav;

  const depthPromptDepth = parseNumberParam(params, "depth_prompt_depth");
  if (depthPromptDepth !== undefined) {
    cmd.depthPromptDepth = Math.max(0, Math.floor(depthPromptDepth));
  }

  const depthPromptRole = readText("depth_prompt_role");
  if (depthPromptRole === "system" || depthPromptRole === "user" || depthPromptRole === "assistant") {
    cmd.depthPromptRole = depthPromptRole;
  }
}
/**
 * Parse all character commands from a message and return the cleaned message
 * with commands stripped out.
 */
export function parseCharacterCommands(content: string): {
  cleanContent: string;
  commands: CharacterCommand[];
} {
  const commands: CharacterCommand[] = [];

  // Parse schedule_update commands
  for (const match of content.matchAll(SCHEDULE_UPDATE_RE)) {
    const params = match[1]!;
    const cmd: ScheduleUpdateCommand = { type: "schedule_update" };

    const statusMatch = params.match(/status="([^"]+)"/);
    if (statusMatch) {
      const s = statusMatch[1]!.toLowerCase();
      if (["online", "idle", "dnd", "offline"].includes(s)) {
        cmd.status = s as ScheduleUpdateCommand["status"];
      }
    }

    const activityMatch = params.match(/activity="([^"]+)"/);
    if (activityMatch) cmd.activity = activityMatch[1]!;

    const durationMatch = params.match(/duration="([^"]+)"/);
    if (durationMatch) cmd.duration = durationMatch[1]!;

    commands.push(cmd);
  }

  // Parse cross_post commands
  for (const match of content.matchAll(CROSS_POST_RE)) {
    commands.push({ type: "cross_post", target: match[1]! });
  }

  // Parse selfie commands
  for (const match of content.matchAll(SELFIE_RE)) {
    const context = (match[2] ?? match[3] ?? match[5] ?? match[6])?.trim();
    const withNames = (match[1] ?? match[4] ?? "")
      .split(",")
      .map((name) => name.trim())
      .filter(Boolean)
      .slice(0, SELFIE_WITH_MAX);
    commands.push({
      type: "selfie",
      context: context || undefined,
      ...(withNames.length > 0 ? { withNames } : {}),
    });
  }

  // Parse video message commands
  for (const tag of readVideoTags(content)) {
    if (tag.context !== null) commands.push({ type: "video", context: tag.context });
  }

  for (const match of content.matchAll(GALLERY_RE)) {
    const id = parseQuotedParam(match[1]!, "id")?.trim();
    if (id) commands.push({ type: "gallery", id });
  }

  // Parse memory commands
  for (const match of content.matchAll(MEMORY_RE)) {
    commands.push({ type: "memory", target: match[1]!, summary: match[2]! });
  }

  // Parse scene commands
  for (const match of content.matchAll(SCENE_RE)) {
    const params = match[1]!;
    const cmd: SceneCommand = { type: "scene", scenario: "" };

    const scenarioMatch = params.match(/scenario="([^"]+)"/);
    if (scenarioMatch) cmd.scenario = scenarioMatch[1]!;

    const bgMatch = params.match(/background="([^"]+)"/);
    if (bgMatch) cmd.background = bgMatch[1]!;

    const planMatch = params.match(/plan="([^"]+)"/);
    if (planMatch) cmd.plan = planMatch[1]!;

    // Only add if we got a scenario
    if (cmd.scenario) commands.push(cmd);
  }

  // Parse call command — ring the user for an audio call. Only one per message.
  for (const match of content.matchAll(CALL_RE)) {
    const params = match[1] ?? "";
    const reason = parseQuotedParam(params, "reason");
    const greeting = parseQuotedParam(params, "greeting") ?? parseQuotedParam(params, "message");
    const legacyReason = reason || greeting ? "" : params.replace(/^"|"$/g, "").trim();
    commands.push({
      type: "call",
      reason: reason || legacyReason || undefined,
      greeting: greeting || undefined,
    });
    break;
  }

  commands.push(...parseCapabilityConversationCommands(content));

  // Parse influence commands (<influence>text</influence>)
  for (const match of content.matchAll(INFLUENCE_RE)) {
    const text = stripConversationPromptTimestamps(match[1]!.trim());
    if (text) commands.push({ type: "influence", content: text });
  }

  // Backward compatibility for older prompts that described this as [influence: summary="..."].
  for (const match of content.matchAll(INFLUENCE_BRACKET_RE)) {
    const text = stripConversationPromptTimestamps(parseCommandTextParam(match[1]!, ["summary", "text", "content"]));
    if (text) commands.push({ type: "influence", content: text });
  }

  // Parse note commands (<note>text</note>)
  for (const match of content.matchAll(NOTE_RE)) {
    const text = stripConversationPromptTimestamps(match[1]!.trim());
    if (text) commands.push({ type: "note", content: text });
  }

  // Backward compatibility for older prompts that described this as [note: text="..."].
  for (const match of content.matchAll(NOTE_BRACKET_RE)) {
    const text = stripConversationPromptTimestamps(parseCommandTextParam(match[1]!, ["text", "summary", "content"]));
    if (text) commands.push({ type: "note", content: text });
  }

  // Parse haptic commands
  for (const match of content.matchAll(HAPTIC_RE)) {
    const params = match[1]!;
    const actionMatch = params.match(/action="([^"]+)"/);
    const action = normalizeHapticAction(actionMatch?.[1] ?? "vibrate");
    if (!action) continue;
    const cmd: HapticCommand = { type: "haptic", action };
    const intensityMatch = params.match(/intensity=([0-9.]+)/);
    if (intensityMatch) {
      const v = parseFloat(intensityMatch[1]!);
      if (Number.isFinite(v)) cmd.intensity = Math.max(0, Math.min(1, v));
    }
    const durationMatch = params.match(/duration=([0-9.]+)/);
    if (durationMatch) {
      const v = parseFloat(durationMatch[1]!);
      if (Number.isFinite(v)) cmd.duration = Math.max(0, v);
    }
    const pattern = normalizeHapticPattern(params.match(/pattern="([^"]+)"/)?.[1]);
    if (pattern) cmd.pattern = pattern;
    commands.push(cmd);
  }

  // Parse Spotify song commands
  for (const match of content.matchAll(SPOTIFY_RE)) {
    const params = match[1]!;
    const title = parseQuotedParam(params, "title");
    const artist = parseQuotedParam(params, "artist");
    if (title && artist) {
      commands.push({ type: "spotify", title, artist });
    }
  }

  // Parse YouTube song commands
  for (const match of content.matchAll(YOUTUBE_RE)) {
    const params = match[1]!;
    const query =
      parseQuotedParam(params, "query") ??
      [parseQuotedParam(params, "title"), parseQuotedParam(params, "artist")].filter(Boolean).join(" ");
    if (query) {
      commands.push({ type: "youtube", query });
    }
  }

  // Parse reaction commands — react with an emoji to the user's latest message,
  // or to a specific character's most recent part via the `to "Name"` suffix.
  for (const match of content.matchAll(REACT_RE)) {
    const parsed = parseReactBody(match[1]!);
    if (parsed) commands.push({ type: "react", ...parsed });
  }

  // Parse assistant commands (Professor Mari)
  for (const match of content.matchAll(CREATE_PERSONA_RE)) {
    const params = match[1]!;
    const cmd: CreatePersonaCommand = { type: "create_persona", name: "" };
    const name = parseQuotedParam(params, "name");
    if (name) cmd.name = name;
    const description = parseQuotedParam(params, "description");
    if (description) cmd.description = description;
    const personality = parseQuotedParam(params, "personality");
    if (personality) cmd.personality = personality;
    const appearance = parseQuotedParam(params, "appearance");
    if (appearance) cmd.appearance = appearance;
    const aboutMe = parseQuotedParam(params, "about_me");
    if (aboutMe) cmd.aboutMe = aboutMe;
    if (cmd.name) commands.push(cmd);
  }

  for (const match of content.matchAll(CREATE_CHARACTER_RE)) {
    const params = match[1]!;
    const cmd: CreateCharacterCommand = { type: "create_character", name: "" };
    const name = parseQuotedParam(params, "name");
    if (name) cmd.name = name;
    applyCommonCharacterFields(cmd, params, { allowEmptyStrings: false });
    if (cmd.name) commands.push(cmd);
  }

  for (const match of content.matchAll(UPDATE_CHARACTER_RE)) {
    const params = match[1]!;
    const cmd: UpdateCharacterCommand = { type: "update_character", name: "" };
    const name = parseQuotedParam(params, "name");
    if (name) cmd.name = name;
    applyCommonCharacterFields(cmd, params, { allowEmptyStrings: true });
    if (cmd.name) commands.push(cmd);
  }

  for (const match of content.matchAll(UPDATE_PERSONA_RE)) {
    const params = match[1]!;
    const cmd: UpdatePersonaCommand = { type: "update_persona", name: "" };
    const name = parseQuotedParam(params, "name");
    if (name) cmd.name = name;
    const description = parseQuotedParam(params, "description", true);
    if (description !== undefined) cmd.description = description;
    const personality = parseQuotedParam(params, "personality", true);
    if (personality !== undefined) cmd.personality = personality;
    const appearance = parseQuotedParam(params, "appearance", true);
    if (appearance !== undefined) cmd.appearance = appearance;
    const scenario = parseQuotedParam(params, "scenario", true);
    if (scenario !== undefined) cmd.scenario = scenario;
    const backstory = parseQuotedParam(params, "backstory", true);
    if (backstory !== undefined) cmd.backstory = backstory;
    const aboutMe = parseQuotedParam(params, "about_me", true);
    if (aboutMe !== undefined) cmd.aboutMe = aboutMe;
    if (cmd.name) commands.push(cmd);
  }

  for (const match of content.matchAll(CREATE_LOREBOOK_BLOCK_RE)) {
    const cmd = parseLorebookBlock(match[1] ?? "");
    if (cmd) commands.push(cmd);
  }

  for (const match of content.matchAll(UPDATE_LOREBOOK_BLOCK_RE)) {
    const cmd = parseUpdateLorebookBlock(match[1] ?? "");
    if (cmd) commands.push(cmd);
  }

  for (const match of content.matchAll(CREATE_PRESET_BLOCK_RE)) {
    const cmd = parseCreatePresetBlock(match[1] ?? "");
    if (cmd) commands.push(cmd);
  }

  for (const match of content.matchAll(SUGGESTIONS_BLOCK_RE)) {
    const suggestions = parseLenientJsonValue(match[1] ?? "");
    if (suggestions !== null) commands.push({ type: "suggestions", suggestions });
  }

  for (const suggestionsBlock of findBracketJsonCommandBlocks(content, "suggestions")) {
    const suggestions = parseLenientJsonValue(suggestionsBlock);
    if (suggestions !== null) commands.push({ type: "suggestions", suggestions });
  }

  for (const match of content.matchAll(PLAN_BLOCK_RE)) {
    const plan = parseLenientJsonValue(match[1] ?? "");
    if (plan !== null) commands.push({ type: "plan", plan });
  }

  for (const planBlock of findBracketJsonCommandBlocks(content, "plan")) {
    const plan = parseLenientJsonValue(planBlock);
    if (plan !== null) commands.push({ type: "plan", plan });
  }

  for (const match of content.matchAll(CREATE_LOREBOOK_RE)) {
    const params = match[1]!;
    const name = parseQuotedParam(params, "name");
    if (!name) continue;
    const entriesParam = parseQuotedParam(params, "entries");
    commands.push({
      type: "create_lorebook",
      name,
      description: parseQuotedParam(params, "description"),
      category: parseQuotedParam(params, "category"),
      tags: parseStringList(parseQuotedParam(params, "tags")),
      entries: entriesParam ? parseLorebookEntriesParam(entriesParam) : undefined,
    });
  }

  for (const match of content.matchAll(CREATE_CHAT_RE)) {
    const params = match[1]!;
    const cmd: CreateChatCommand = { type: "create_chat", character: "" };
    const charMatch = params.match(/character="([^"]+)"/);
    if (charMatch) cmd.character = charMatch[1]!;
    const modeMatch = params.match(/mode="([^"]+)"/);
    if (modeMatch && (modeMatch[1] === "conversation" || modeMatch[1] === "roleplay")) {
      cmd.mode = modeMatch[1];
    }
    if (cmd.character) commands.push(cmd);
  }

  for (const match of content.matchAll(NAVIGATE_RE)) {
    const params = match[1]!;
    const cmd: NavigateCommand = { type: "navigate", panel: "" };
    const panelMatch = params.match(/panel="([^"]+)"/);
    if (panelMatch) cmd.panel = panelMatch[1]!;
    const tabMatch = params.match(/tab="([^"]+)"/);
    if (tabMatch) cmd.tab = tabMatch[1]!;
    if (cmd.panel) commands.push(cmd);
  }

  for (const match of content.matchAll(FETCH_RE)) {
    const params = match[1]!;
    const cmd: FetchCommand = { type: "fetch", fetchType: "character", name: "" };
    const typeMatch = params.match(/type="([^"]+)"/);
    if (typeMatch) {
      const t = typeMatch[1]!.toLowerCase();
      if (["character", "persona", "lorebook", "chat", "preset"].includes(t)) {
        cmd.fetchType = t as FetchCommand["fetchType"];
      }
    }
    const nameMatch = params.match(/name="([^"]+)"/);
    if (nameMatch) cmd.name = nameMatch[1]!;
    if (cmd.name) commands.push(cmd);
  }

  // Strip all commands from the visible content
  let cleanContent = stripVideoTags(stripCapabilityConversationCommands(content))
    .replace(SCHEDULE_UPDATE_RE, "")
    .replace(CROSS_POST_RE, "")
    .replace(SELFIE_RE, "")
    .replace(GALLERY_RE, "")
    .replace(MEMORY_RE, "")
    .replace(SCENE_RE, "")
    .replace(CALL_RE, "")
    .replace(HAPTIC_RE, "")
    .replace(SPOTIFY_RE, "")
    .replace(YOUTUBE_RE, "")
    // Only strip react tags that actually parse into a command — bodies
    // parseReactBody rejects (junk prose with quotes, unterminated quotes)
    // stay visible, matching the old stricter grammar's behavior.
    .replace(REACT_RE, (match, reactBody: string) => (parseReactBody(reactBody) ? "" : match))
    .replace(INFLUENCE_RE, "")
    .replace(NOTE_RE, "")
    .replace(INFLUENCE_BRACKET_RE, "")
    .replace(NOTE_BRACKET_RE, "")
    .replace(CREATE_PERSONA_RE, "")
    .replace(CREATE_CHARACTER_RE, "")
    .replace(UPDATE_CHARACTER_RE, "")
    .replace(UPDATE_PERSONA_RE, "")
    .replace(CREATE_LOREBOOK_BLOCK_RE, "")
    .replace(UPDATE_LOREBOOK_BLOCK_RE, "")
    .replace(CREATE_PRESET_BLOCK_RE, "")
    .replace(SUGGESTIONS_BLOCK_RE, "")
    .replace(PLAN_BLOCK_RE, "")
    .replace(CREATE_LOREBOOK_RE, "")
    .replace(CREATE_CHAT_RE, "")
    .replace(NAVIGATE_RE, "")
    .replace(FETCH_RE, "")
    .replace(/\n{3,}/g, "\n\n") // collapse excessive newlines left by removals
    .trim();
  cleanContent = stripBracketJsonCommandBlocks(cleanContent, "suggestions")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  cleanContent = stripBracketJsonCommandBlocks(cleanContent, "plan")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return { cleanContent, commands };
}

/**
 * One part of a merged reply with the speaker its commands are credited to: a named part's own speaker; for text
 * outside a named part, the speaker before it, or above the first named part, the first one with visible text;
 * null when that leaves nobody, as in a reply that names nobody (#10131).
 */
export type MergedSpeakerSegment = SpeakerSegment & { owner: string | null };

/**
 * A merged reply split by speaker in both formats at once: complete speaker tags, and `Name:` lines in every stretch
 * outside them. Spans index `source`: the text with its encoded tags decoded when it has tags, else `content` itself.
 * The merged-responder filter and command attribution both read this, so a part the filter keeps is credited to the
 * speaker the filter saw, and a command outside a named part has one owner for both.
 * `knownNames` holds normalizeTextForMatch()-normalized names.
 */
export function parseMergedSpeakerSegments(
  content: string,
  knownNames: Set<string>,
): { source: string; segments: MergedSpeakerSegment[] } {
  const tagged = parseSpeakerTags(content, knownNames);
  // Tagged spans index the decoded text, `Name:` spans the text itself.
  const source = tagged ? decodeEncodedSpeakerTags(content) : content;
  // `Name:` lines count outside the tags too, so every untagged stretch goes through the line parser.
  // A tag with an unknown name is narration as well, but its span holds the tag and never equals its text.
  const segments = (tagged ?? [{ speaker: null, text: source.trim(), start: 0, end: source.length }]).flatMap(
    (segment) => {
      const span = source.slice(segment.start, segment.end);
      const untagged = !segment.speaker && span.trim() === segment.text;
      const lines = untagged ? parseNamePrefixFormat(span, knownNames) : null;
      return (
        lines?.map((line) => ({ ...line, start: line.start + segment.start, end: line.end + segment.start })) ?? [
          segment,
        ]
      );
    },
  );
  // Text above the first named part with visible text is that part's speaker's; further down, text outside a named
  // part stays with the speaker before it.
  let owner = segments.find((segment) => segment.speaker && segment.text.trim())?.speaker ?? null;
  return {
    source,
    segments: segments.map((segment) => {
      owner = segment.speaker ?? owner;
      return { ...segment, owner };
    }),
  };
}

/**
 * Parse character commands from a merged group response, attributing each command
 * to the character whose speaker tag or `Name:` line-prefixed segment it appears in.
 *
 * Conversation-mode group chats use "merged" generation: a single response carries
 * multiple characters' turns, each introduced by a `CharacterName: ` line prefix
 * (the same format the client splits on for display — see parseNamePrefixFormat).
 * The base parseCharacterCommands() attributes every command to one character, so a
 * command emitted by, say, the third character (e.g. `[selfie]`) is wrongly executed
 * for the first. This segments the response the same way and matches each parsed
 * command back to its segment so it is attributed to its actual speaker.
 *
 * The authoritative command list and cleaned content come from a single whole-response
 * parse, so no command is dropped or reordered even if one spans a name boundary;
 * only the attribution is layered on. Commands with no matching segment fall back
 * to `fallbackCharacterId`. Text ABOVE the first recognised name prefix is credited
 * to the first named section's speaker (models park reply-opening commands like a
 * `[react:]` header there, and crediting the generation-primary character instead
 * deterministically mis-attributed every such command to the chat's first
 * character — #3220); with no named sections at all it falls back as before.
 */
export function parseCharacterCommandsBySpeaker(
  content: string,
  knownCharacters: ReadonlyArray<{ id: string; name: string }>,
  fallbackCharacterId: string | null,
): { commands: CharacterCommand[]; commandCharacterIds: (string | null)[]; cleanContent: string } {
  const base = parseCharacterCommands(content);

  const nameToId = new Map<string, string>();
  for (const character of knownCharacters) {
    const key = normalizeTextForMatch(character.name);
    if (key && !nameToId.has(key)) nameToId.set(key, character.id);
  }

  // Segment the response as the merged-responder filter does (parseMergedSpeakerSegments), so a part it keeps is
  // credited here to the same speaker. Segment the timestamp-stripped shape — the client strips leaked [HH:MM]
  // tokens before rendering, so a line like "[12:01] Alice: hey" is Alice's
  // section on screen and must be Alice's for attribution too. (Attribution
  // only: commands and cleanContent still come from the raw whole-response
  // parse above, and the strip never touches [command:] tokens.)
  const { segments } = parseMergedSpeakerSegments(stripLeadingMessageTimestamps(content), new Set(nameToId.keys()));

  // Build a per-command attribution queue keyed by command shape, consumed in
  // segment order so duplicate commands attribute left-to-right.
  const attributionQueue = new Map<string, (string | null)[]>();
  for (const segment of segments) {
    // Each part's commands go to its owner (see MergedSpeakerSegment), not the generation-primary character; only a
    // reply that names nobody falls back to that character.
    const ownerId = nameToId.get(normalizeTextForMatch(segment.owner ?? "")) ?? fallbackCharacterId;
    for (const command of parseCharacterCommands(segment.text).commands) {
      const key = JSON.stringify(command);
      const queue = attributionQueue.get(key) ?? [];
      queue.push(ownerId);
      attributionQueue.set(key, queue);
    }
  }

  const commandCharacterIds = base.commands.map((command) => {
    const queue = attributionQueue.get(JSON.stringify(command));
    const matched = queue?.shift();
    return matched === undefined ? fallbackCharacterId : matched;
  });

  return { commands: base.commands, commandCharacterIds, cleanContent: base.cleanContent };
}

const DIRECT_MESSAGE_TAG_START = /<dm(?=\s|:)/gi;

/** Where the next tag-form DM command (`<dm:` or `<dm `) starts at or after `from`, or -1. */
export function directMessageTagStart(text: string, from = 0): number {
  DIRECT_MESSAGE_TAG_START.lastIndex = from;
  return DIRECT_MESSAGE_TAG_START.exec(text)?.index ?? -1;
}

/**
 * Reads the tag form of a DM command that starts at `start`: `<dm: … />`, `<dm … />`, `<dm …>` or
 * `<dm character="…">text</dm>`. Models under XML-heavy presets write it instead of `[dm: …]` (#10820).
 * Returns "incomplete" while the tag is still open, so a stream filter can keep holding it; `final` ends a
 * body-less `<dm …>` at its `>` instead of waiting for a `</dm>`. Null: not a tag after all.
 * `isCommand` is false for a tag with neither `character=` nor `message=`, which is prose and stays visible.
 */
export function readDirectMessageTag(
  text: string,
  start: number,
  final: boolean,
): { end: number; params: string; body?: string; isCommand: boolean } | "incomplete" | null {
  let quote = "";
  let close = -1;
  for (let i = start + 3; i < text.length; i++) {
    const char = text[i]!;
    if (quote) {
      if (char === "\\") i++;
      else if (char === quote) quote = "";
    } else if (char === '"' || char === "\u201c") {
      quote = char === "\u201c" ? "\u201d" : char;
    } else if (char === "<") {
      return null;
    } else if (char === ">") {
      close = i;
      break;
    }
  }
  if (close < 0) return "incomplete";
  let params = text
    .slice(start + 3, close)
    .replace(/^\s*:?/, "")
    .trim();
  const selfClosing = params.endsWith("/");
  if (selfClosing) params = params.slice(0, -1).trim();
  const isCommand = /\b(?:character|message)\s*=/i.test(params);
  if (selfClosing || !isCommand) return { end: close + 1, params, isCommand };
  // A paired tag ends at its `</dm>`, whether the message is its body or a `message=` (then the body is dropped).
  const rest = text.slice(close + 1);
  const closing = /<\/dm\s*>/i.exec(rest);
  const nextTag = directMessageTagStart(rest);
  if (closing && (nextTag < 0 || nextTag > closing.index)) {
    return {
      end: close + 1 + closing.index + closing[0].length,
      params,
      body: rest.slice(0, closing.index),
      isCommand,
    };
  }
  // No `</dm>` (yet): a finished reply ends the tag at its `>`; a stream holds it, since a body may follow, so the
  // tag's tail never flashes. Prose after an unclosed tag then shows when the reply ends.
  return final || nextTag >= 0 ? { end: close + 1, params, isCommand } : "incomplete";
}

/** Parse Roleplay-only direct-message commands without enabling the wider Conversation command set. */
/** Where each `[dm …]` / `<dm …>` command sits in `content`, in order; one quoted inside another is part of it. */
export function directMessageSpans(
  content: string,
): Array<{ start: number; end: number; params: string; body?: string }> {
  const found: Array<{ start: number; end: number; params: string; body?: string }> = [];
  for (const match of content.matchAll(DIRECT_MESSAGE_RE)) {
    found.push({ start: match.index, end: match.index + match[0].length, params: match[1]! });
  }
  for (let start = directMessageTagStart(content); start >= 0;) {
    const tag = readDirectMessageTag(content, start, true);
    if (tag && tag !== "incomplete" && tag.isCommand) {
      found.push({ start, end: tag.end, params: tag.params, body: tag.body });
      start = directMessageTagStart(content, tag.end);
    } else start = directMessageTagStart(content, start + 1);
  }
  found.sort((a, b) => a.start - b.start);
  const spans: typeof found = [];
  for (const match of found) {
    // A bracket command quoted inside a tag's value (or the reverse) is part of that command.
    if (match.start >= (spans.at(-1)?.end ?? 0)) spans.push(match);
  }
  return spans;
}

/**
 * The dm command's `to` value. Reads the params pair by pair, so `to="private"` written inside the message text is
 * part of that text, not the target.
 */
function parseDirectMessageTarget(rawParams: string): "private" | undefined {
  // The message as parseQuotedParam reads it, quotes inside it included, is text: leave it out of the scan.
  const message = quotedParamRange(rawParams, "message");
  const params = message ? rawParams.slice(0, message.start) + " " + rawParams.slice(message.end) : rawParams;
  // The quote marks parseQuotedParam reads ("…", “…”, ”…”, ‘…’, ’…’), plus '…' and bare values.
  const pairs =
    /([a-z_]+)\s*=\s*(?:"((?:\\.|[^"\\])*)"|[“”]([^”]*)”|[‘’]([^’]*)’|'((?:\\.|[^'\\])*)'|([^\s"'“”‘’>/\]]+))/giu;
  for (const match of params.matchAll(pairs)) {
    if (match[1]!.toLowerCase() !== "to") continue;
    const value = (match[2] ?? match[3] ?? match[4] ?? match[5] ?? match[6] ?? "").trim().toLowerCase();
    return value === "private" ? "private" : undefined;
  }
  return undefined;
}

export function parseDirectMessageCommands(content: string): {
  cleanContent: string;
  commands: DirectMessageCommand[];
  /** Recognized `[dm …]` / `<dm …>` with no character or message: removed like a command, never sent. */
  ignored: Array<{ start: number; end: number }>;
} {
  const commands: DirectMessageCommand[] = [];
  const ignored: Array<{ start: number; end: number }> = [];
  let cleanContent = "";
  let cursor = 0;
  for (const match of directMessageSpans(content)) {
    const raw = content.slice(match.start, match.end);
    const character = parseQuotedParam(match.params, "character");
    const message = parseQuotedParam(match.params, "message") ?? match.body;
    const cleanMessage = message ? stripConversationPromptTimestamps(message.trim()) : "";
    if (character && cleanMessage) {
      const to = parseDirectMessageTarget(match.params);
      commands.push({ type: "dm", character, message: cleanMessage, raw, ...(to ? { to } : {}) });
    } else ignored.push({ start: match.start, end: match.end });
    cleanContent += content.slice(cursor, match.start);
    cursor = match.end;
  }
  cleanContent = (cleanContent + content.slice(cursor)).replace(/\n{3,}/g, "\n\n").trim();

  return { cleanContent, commands, ignored };
}

/**
 * Parse a duration string like "2h", "1.5h", "30m", "1h30m" into minutes.
 * A bare number is hours, as the command prompt asks for "number of hours".
 * Returns null if unparseable.
 */
export function parseDuration(duration: string): number | null {
  const bareHours = duration.match(/^\s*(\d+(?:\.\d+)?)\s*$/);
  // A unit must end at a non-letter, so "months" is not minutes and "1h30m" still splits.
  const hourMatch = bareHours ?? duration.match(/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)(?![a-z])/i);
  const minMatch = bareHours ? null : duration.match(/(\d+(?:\.\d+)?)\s*(?:minutes?|mins?|m)(?![a-z])/i);

  let total = 0;
  if (hourMatch) total += Number(hourMatch[1]) * 60;
  if (minMatch) total += Number(minMatch[1]);

  total = Math.round(total);
  return total > 0 ? total : null;
}
