import { mergedReplyRoster, escapeRegExp } from "@marinara-engine/shared";
import { parseMessageExtraRecord } from "../../lib/chat-message-extra";
import { isFullBodySpriteExpression, type SpriteDisplayMode } from "./sprite-display-modes";

type MergedRosterExtra = {
  mergedRosterCharacterIds?: unknown;
  expressionSpriteIds?: unknown;
  spriteExpressions?: unknown;
  /** Set by "Change speaker" (packages/shared message-speaker.ts). */
  speakerOverride?: unknown;
};

/**
 * Which chat characters a merged Roleplay narrator reply shows as avatars (#8762). A saved reply shows only its own
 * scene (#8823): the active roster it was generated with (`mergedRosterCharacterIds`), or for a reply saved before
 * that existed, the members its expression result names (`mergedReplyRoster`) plus the active members that result
 * could never name. Roster changes affect only later replies. A streaming reply follows the live roster; a
 * continuation also keeps the reply's own roster, as the server merges both when it saves. A regeneration streams
 * with that roster cleared.
 */
export function resolveMergedAvatarRoster({
  extra,
  chatCharacterIds,
  liveRoster,
  isLive,
  noExpressionCharacterIds = [],
  splitReplyLastPartExtra,
}: {
  /** The reply's extra as is: its saved roster and, for replies saved before it existed, its expression owners. */
  extra: MergedRosterExtra;
  chatCharacterIds: readonly string[];
  /** The chat's current active characters. */
  liveRoster?: readonly string[];
  isLive: boolean;
  /** Chat members an expression result cannot name (`membersWithoutExpressions`). */
  noExpressionCharacterIds?: readonly string[];
  /** For an earlier part of a reply split at scene breaks: the extra of its last part (`splitReplyLastParts`). */
  splitReplyLastPartExtra?: MergedRosterExtra;
}): string[] {
  const live = liveRoster ?? chatCharacterIds;
  const inChatOrder = (...lists: ReadonlyArray<readonly unknown[]>) => {
    const ids = new Set(lists.flat());
    return chatCharacterIds.filter((id) => ids.has(id));
  };
  if (isLive) {
    return inChatOrder(Array.isArray(extra.mergedRosterCharacterIds) ? extra.mergedRosterCharacterIds : [], live);
  }
  // An older split reply saved its expression result only on its last part, whose avatars stay hidden under this one.
  const source =
    splitReplyLastPartExtra && mergedReplyRoster(extra, chatCharacterIds).length === 0
      ? splitReplyLastPartExtra
      : extra;
  const own = inChatOrder(mergedReplyRoster(source, chatCharacterIds));
  // ponytail: a reply with no per-character data at all (saved before #8762 without an expression result, a greeting
  // or a message added through the API), or whose saved roster has all left the chat, shows the live roster: it never
  // revives an inactive member, but it grows and shrinks with the roster.
  if (own.length === 0) return inChatOrder(live);
  const hasSavedRoster =
    Array.isArray(source.mergedRosterCharacterIds) &&
    source.mergedRosterCharacterIds.some((id) => typeof id === "string");
  if (hasSavedRoster) return own;
  // ponytail: an expression result names only members with sprites the chat shows (and in its sprite selection), so
  // the active members it could never name are kept, judged by today's sprites and selection, not the reply's. An
  // active member with sprites the result left out stays hidden. Upgrade path: backfill `mergedRosterCharacterIds`
  // on old replies from their speaker tags.
  const unnamed = new Set(noExpressionCharacterIds);
  return inChatOrder(
    own,
    live.filter((id) => unnamed.has(id)),
  );
}

/**
 * The chat members an expression result can never name, as the server builds the expression agent's sprite list:
 * a member outside the chat's sprite selection (when it has one), or one with no sprite the chat's display modes
 * show. `spriteLists[i]` is `chatCharacterIds[i]`'s sprite list; a member whose list has not loaded (null or missing)
 * is not listed, so their avatar waits for it.
 */
export function membersWithoutExpressions({
  chatCharacterIds,
  spriteCharacterIds,
  spriteDisplayModes,
  spriteLists,
}: {
  chatCharacterIds: readonly string[];
  spriteCharacterIds: readonly string[];
  spriteDisplayModes: readonly SpriteDisplayMode[];
  spriteLists: ReadonlyArray<ReadonlyArray<{ expression: string }> | null | undefined>;
}): string[] {
  return chatCharacterIds.filter((id, index) => {
    if (spriteCharacterIds.length > 0 && !spriteCharacterIds.includes(id)) return true;
    const sprites = spriteLists[index];
    return (
      !!sprites &&
      !sprites.some((sprite) =>
        spriteDisplayModes.includes(isFullBodySpriteExpression(sprite.expression) ? "full-body" : "expressions"),
      )
    );
  });
}

/**
 * For each earlier part of a reply split at scene breaks (it carries `continuesAfterSceneBreak`, and the parts
 * follow each other with the same role and character), the extra of that reply's last part, by message id. A part
 * whose reply has no last part among `messages` is left out.
 */
export function splitReplyLastParts(
  messages: ReadonlyArray<{ id: string; role: string; characterId?: string | null; extra?: unknown }>,
): Map<string, Record<string, unknown>> {
  const lastParts = new Map<string, Record<string, unknown>>();
  let last: { role: string; characterId: string | null; extra: Record<string, unknown> } | null = null;
  for (let index = messages.length - 1; index >= 0; index--) {
    const message = messages[index]!;
    const extra = parseMessageExtraRecord(message.extra);
    const characterId = message.characterId ?? null;
    if (extra.continuesAfterSceneBreak !== true) last = { role: message.role, characterId, extra };
    else if (last && last.role === message.role && last.characterId === characterId)
      lastParts.set(message.id, last.extra);
    else last = null;
  }
  return lastParts;
}

/**
 * Whether a reply shows as the merged group's "Narrator". A reply keeps the speaker it was written as, whatever
 * the chat's mode is now: a merged reply saved its roster (`mergedRosterCharacterIds` with members) and stays
 * "Narrator" after the chat switches to individual turns (QC panel 3 #9), and a reply written while the chat had
 * one character, or in individual turns, saved an empty roster (`mergedRosterCharacterIds: []`) and stays its own
 * character's after others join or the chat switches to merged (QC Nov 28 p2 M6). A reply with no saved roster
 * (imported, added through the API, a greeting picked with "Choose a greeting", or saved before rosters existed)
 * that names its character stays that character's too, so adding a second character never rewrites the history as
 * "Narrator" (QC7 p6-03); only one whose expression result names another member was a merged scene. One with no
 * character follows the chat's current mode as before. "Change speaker" wins over all of this.
 */
export function isMergedNarratorReply({
  groupChatMode,
  isUser,
  isGroupGreeting,
  characterId,
  extra,
  memberCount,
}: {
  groupChatMode: unknown;
  isUser: boolean;
  isGroupGreeting: boolean;
  characterId: string | null | undefined;
  extra: MergedRosterExtra;
  memberCount: number;
}): boolean {
  if (isUser) return false;
  // "Change speaker" decides whatever else is saved.
  if (extra.speakerOverride === "narrator") return true;
  if (extra.speakerOverride === "character") return false;
  if (isGroupGreeting || memberCount < 2) return false;
  const roster = Array.isArray(extra.mergedRosterCharacterIds) ? extra.mergedRosterCharacterIds : null;
  if (roster && roster.some((id) => typeof id === "string")) return true;
  if (groupChatMode !== "merged") return false;
  if (!characterId) return true;
  if (roster !== null) return false;
  return expressionOwners(extra).some((id) => id !== characterId);
}

/** The characters a reply's expression result names (an older merged reply's only record of its scene). */
function expressionOwners(extra: MergedRosterExtra): string[] {
  const expressions = extra.spriteExpressions;
  return [
    ...(Array.isArray(extra.expressionSpriteIds) ? extra.expressionSpriteIds : []),
    ...(expressions && typeof expressions === "object" ? Object.keys(expressions) : []),
  ].filter((id): id is string => typeof id === "string");
}

/** A first word that names nobody on its own ("The Butler", "Dr. Vale"). */
const TITLE_WORDS = new Set([
  "the",
  "a",
  "an",
  "mr",
  "mrs",
  "ms",
  "miss",
  "dr",
  "sir",
  "lady",
  "lord",
  "madam",
  "captain",
]);

/**
 * The roster members a merged Narrator reply shows pictures of: only those who do something in it (owner call on
 * #8762, QC Dec 6 p2-11). The reply's own text is the signal: a member counts when their name, or the first word of
 * a longer name, stands in it as a whole word, which covers `<speaker="Name">` tags, `Name:` lines and prose that
 * names them ("Iris pours the tea"). A member whose name is unknown, or who is not named, is left out; when nobody is
 * named the caller shows the neutral narrator picture. Roster order is kept.
 */
export function actingMergedCharacterIds(
  content: string,
  rosterIds: readonly string[],
  nameOf: (id: string) => string | null | undefined,
): string[] {
  const text = content ?? "";
  if (!text.trim()) return [];
  return rosterIds.filter((id) => {
    const name = nameOf(id)?.trim();
    if (!name) return false;
    const names = new Set([name]);
    const first = name.split(/\s+/u)[0]?.replace(/[.,]+$/u, "");
    if (first && first !== name && Array.from(first).length >= 2 && !TITLE_WORDS.has(first.toLowerCase())) {
      names.add(first);
    }
    return [...names].some((candidate) =>
      new RegExp(`(?:^|[^\\p{L}\\p{N}_])${escapeRegExp(candidate)}(?=$|[^\\p{L}\\p{N}_])`, "iu").test(text),
    );
  });
}

/**
 * The characters a reply pictures. A merged Narrator reply shows the roster members its text names (see
 * `actingMergedCharacterIds`), any other reply its whole roster, then the characters it references. `nobodyActs`: a
 * merged reply whose roster named nobody, which shows the neutral narrator picture instead of everyone's faces.
 */
export function mergedReplyCharacters({
  isMergedGroup,
  content,
  rosterIds,
  referencedIds,
  nameOf,
}: {
  isMergedGroup: boolean;
  content: string;
  rosterIds: readonly string[];
  referencedIds: readonly string[];
  nameOf: (id: string) => string | null | undefined;
}): { ids: string[]; nobodyActs: boolean } {
  const ids = [...(isMergedGroup ? actingMergedCharacterIds(content, rosterIds, nameOf) : rosterIds), ...referencedIds];
  return { ids, nobodyActs: ids.length === 0 && rosterIds.length > 0 };
}

/**
 * The pictures a merged reply's avatar slot shows. Nobody acts: one neutral narrator picture rather than everyone's
 * faces. Nobody pictured has a picture: never the first member's face (QC panel 3, F4), but the members' initials in
 * turn, or the narrator picture when nothing cycles.
 */
export function mergedReplyPictures<Picture>({
  ids,
  nobodyActs,
  cycle,
  pictureOf,
  initialsOf,
  narrator,
}: {
  ids: readonly string[];
  nobodyActs: boolean;
  cycle: boolean;
  pictureOf: (id: string, index: number) => Picture | null;
  initialsOf: (id: string, index: number) => Picture;
  narrator: () => Picture;
}): Picture[] {
  if (nobodyActs) return [narrator()];
  const pictured = ids.map(pictureOf).filter((picture): picture is Picture => picture !== null);
  if (pictured.length > 0 || ids.length === 0) return pictured;
  if (!cycle) return [narrator()];
  return ids.map(initialsOf);
}
