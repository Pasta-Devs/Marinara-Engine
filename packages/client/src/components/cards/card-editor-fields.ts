import type { CardFieldDraft, CharacterData } from "@marinara-engine/shared";
import { isJsonRecord, stringOrEmpty } from "@marinara-engine/shared";

/**
 * The card editor's fields, for both libraries (#10015). The editor keeps one card-shaped draft; a field is
 * one top-level `data` key, one top-level `data.extensions` key, or the row's `comment`, which is how the card route
 * merges a save. The set is read from the cards themselves, so no section can edit a path the save would miss.
 * Tracker colours are two fields, the paint and the stat icons, so a stat-icon edit in the editor never writes back
 * paint saved meanwhile in Tracker card settings.
 *
 * Kept free of React: the session hook and the regressions use the same rules.
 */

export interface CardDraft {
  data: CharacterData;
  comment: string;
}

export type CardFieldKey = string;

export const CARD_COMMENT_FIELD = "comment";
const DATA_PREFIX = "data.";
const EXT_PREFIX = "ext.";
const TRACKER = "trackerCardColors";
export const TRACKER_PAINT_FIELD = `${EXT_PREFIX}${TRACKER}`;
export const TRACKER_STAT_ICONS_FIELD = `${EXT_PREFIX}${TRACKER}.statIcons`;
export const AVATAR_CROP_FIELD = `${EXT_PREFIX}avatarCrop`;

/** Extension keys a save may clear with `null` (the card storage replaces them whole, or clears them on null). */
const NULL_CLEARED_EXTENSIONS = new Set([
  "trackerCardColors",
  "personaStats",
  "rpgStats",
  "rulesetSheets",
  "classic",
  "combatIcon",
  "avatarCrop",
  "convoBehavior",
]);

/** A card's extensions, or none: an older card may carry no `extensions` object. */
export function extensionsOf(data: CharacterData | null | undefined): Record<string, unknown> {
  return isJsonRecord(data?.extensions) ? (data.extensions as Record<string, unknown>) : {};
}

/** The card's prose with its unsaved edits, as the editor shows it and as every wand sends it. */
export function cardFieldDraft(data: CharacterData): CardFieldDraft {
  const ext = extensionsOf(data);
  return {
    name: data.name,
    summary: stringOrEmpty(data.summary),
    description: stringOrEmpty(data.description),
    personality: stringOrEmpty(data.personality),
    backstory: stringOrEmpty(ext.backstory),
    appearance: stringOrEmpty(ext.appearance),
    scenario: stringOrEmpty(data.scenario),
    publicFace: stringOrEmpty(ext.publicFace),
    mes_example: stringOrEmpty(data.mes_example),
  };
}

/** Tracker colours are JSON text on characters and an object on personas; the editor compares them decoded. */
function decodedTracker(value: unknown): Record<string, unknown> | undefined {
  if (typeof value === "string") {
    if (!value.trim()) return undefined;
    try {
      const parsed = JSON.parse(value) as unknown;
      return isJsonRecord(parsed) ? parsed : undefined;
    } catch {
      return undefined;
    }
  }
  return isJsonRecord(value) ? value : undefined;
}

/** One field's value as stored in the draft (tracker sub-fields decoded). */
export function cardFieldValue(draft: CardDraft, key: CardFieldKey): unknown {
  if (key === CARD_COMMENT_FIELD) return draft.comment;
  if (key === TRACKER_STAT_ICONS_FIELD) return decodedTracker(extensionsOf(draft.data)[TRACKER])?.statIcons;
  if (key === TRACKER_PAINT_FIELD) {
    const tracker = decodedTracker(extensionsOf(draft.data)[TRACKER]);
    if (!tracker) return undefined;
    const { statIcons: _statIcons, ...paint } = tracker;
    // Stat icons alone are no paint: a card that gains its first icon has no paint edit.
    return Object.keys(paint).length > 0 ? paint : undefined;
  }
  if (key.startsWith(EXT_PREFIX)) return extensionsOf(draft.data)[key.slice(EXT_PREFIX.length)];
  if (key.startsWith(DATA_PREFIX))
    return (draft.data as unknown as Record<string, unknown>)[key.slice(DATA_PREFIX.length)];
  return undefined;
}

/**
 * The stored tracker colours with only the stat icons replaced: the paint stays as stored, key for key, so an icon edit
 * never reads as a paint edit. Keeps the stored encoding; `asText` picks JSON text when nothing is stored yet.
 */
export function trackerWithStatIcons(stored: unknown, statIcons: unknown, asText: boolean): unknown {
  const next = { ...(decodedTracker(stored) ?? {}), statIcons };
  return typeof stored === "string" || (stored === undefined && asText) ? JSON.stringify(next) : next;
}

/** Every field the draft holds. */
export function cardFieldKeys(draft: CardDraft | null | undefined): CardFieldKey[] {
  if (!draft) return [];
  const keys = [CARD_COMMENT_FIELD];
  for (const key of Object.keys(draft.data ?? {})) if (key !== "extensions") keys.push(`${DATA_PREFIX}${key}`);
  for (const key of Object.keys(extensionsOf(draft.data))) {
    if (key === TRACKER) keys.push(TRACKER_PAINT_FIELD, TRACKER_STAT_ICONS_FIELD);
    else keys.push(`${EXT_PREFIX}${key}`);
  }
  return keys;
}

function unionKeys(...drafts: Array<CardDraft | null | undefined>): CardFieldKey[] {
  return [...new Set(drafts.flatMap((draft) => cardFieldKeys(draft)))];
}

/** Order-independent structural key; a blank text and an empty list read as missing, as the card route stores them. */
function comparableKey(value: unknown): string {
  return (
    JSON.stringify(value, (_key, raw: unknown) => {
      if (raw === "" || (Array.isArray(raw) && raw.length === 0)) return undefined;
      if (!isJsonRecord(raw)) return raw;
      return Object.fromEntries(
        Object.entries(raw).sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0)),
      );
    }) ?? "undefined"
  );
}

export function cardFieldValuesEqual(left: unknown, right: unknown): boolean {
  return left === right || comparableKey(left) === comparableKey(right);
}

/**
 * Undo of one wand: what its write changed (`before` to `after`) goes back in the card as it is `now`, and every other
 * edit stays. Alternatives and wardrobe items are found by id and greetings by their text, so they may have moved. Null
 * when the author has changed or removed one of the written texts since: then nothing goes back.
 */
export function takeBackCardWrite(
  now: CharacterData,
  before: CharacterData,
  after: CharacterData,
): CharacterData | null {
  let textChanged = false;
  const takeBack = (current: unknown, old: unknown, written: unknown): unknown => {
    if (cardFieldValuesEqual(old, written)) return current;
    if (cardFieldValuesEqual(current, written)) return old;
    if (Array.isArray(current) && Array.isArray(old) && Array.isArray(written)) {
      const result = [...current];
      written.forEach((entry: unknown, index) => {
        const sameEntry = (other: unknown) =>
          isJsonRecord(entry) ? isJsonRecord(other) && other.id === entry.id : other === entry;
        const oldEntry: unknown = isJsonRecord(entry) ? old.find(sameEntry) : old[index];
        if (cardFieldValuesEqual(oldEntry, entry)) return;
        const at = sameEntry(current[index]) ? index : current.findIndex(sameEntry);
        // Of two greetings with the same text, one has changed since: nothing says which one the wand wrote.
        const unclear = !isJsonRecord(entry) && current.filter(sameEntry).length < written.filter(sameEntry).length;
        if (at < 0 || unclear) textChanged = true;
        else result[at] = takeBack(current[at], oldEntry, entry);
      });
      return result;
    }
    if (isJsonRecord(current) && isJsonRecord(written)) {
      const oldRecord = isJsonRecord(old) ? old : {};
      const result = { ...current };
      for (const key of new Set([...Object.keys(oldRecord), ...Object.keys(written)])) {
        const value = takeBack(current[key], oldRecord[key], written[key]);
        if (value === undefined) delete result[key];
        else result[key] = value;
      }
      return result;
    }
    // A switch the write turned on ("Use for image prompts") keeps what the author has set since; a text stops Undo.
    if (typeof old === "string" || typeof written === "string") textChanged = true;
    return current;
  };
  const card = takeBack(now, before, after) as CharacterData;
  return textChanged ? null : card;
}

/**
 * A failed avatar replacement (the upload cleared the crop and failed): the stored crop is the loaded one again, and
 * the crop the draft keeps as an unsaved edit is the one framed during the upload when the crop was edited since the
 * upload cleared it (its edit count moved; a refetch never moves it), else the one from before the upload.
 * `unsaved` is false when that crop is the stored one.
 */
export function cropAfterFailedUpload(crops: {
  stored: unknown;
  before: unknown;
  now: unknown;
  versionAtClear: number;
  versionNow: number;
}): { crop: unknown; unsaved: boolean } {
  const crop = crops.versionNow !== crops.versionAtClear ? crops.now : crops.before;
  return { crop, unsaved: !cardFieldValuesEqual(crops.stored, crop) };
}

/** The fields whose values differ between two drafts (the dirty fields, against the loaded card). */
export function changedCardFields(draft: CardDraft | null, base: CardDraft | null): CardFieldKey[] {
  if (!draft || !base) return [];
  return unionKeys(draft, base).filter(
    (key) => !cardFieldValuesEqual(cardFieldValue(draft, key), cardFieldValue(base, key)),
  );
}

/** A copy of the draft with one field set to `value` (`undefined` removes it). Tracker sub-fields keep the draft's
 *  encoding: JSON text stays text. */
export function withCardFieldValue(draft: CardDraft, key: CardFieldKey, value: unknown): CardDraft {
  if (key === CARD_COMMENT_FIELD) return { ...draft, comment: typeof value === "string" ? value : "" };
  if (key.startsWith(DATA_PREFIX)) {
    const data = { ...(draft.data as unknown as Record<string, unknown>) };
    if (value === undefined) delete data[key.slice(DATA_PREFIX.length)];
    else data[key.slice(DATA_PREFIX.length)] = value;
    return { ...draft, data: data as unknown as CharacterData };
  }
  if (!key.startsWith(EXT_PREFIX)) return draft;
  const extensions = { ...extensionsOf(draft.data) };
  if (key === TRACKER_PAINT_FIELD || key === TRACKER_STAT_ICONS_FIELD) {
    const stored = extensions[TRACKER];
    const current = decodedTracker(stored) ?? {};
    const next: Record<string, unknown> =
      key === TRACKER_PAINT_FIELD
        ? {
            ...(isJsonRecord(value) ? value : {}),
            ...(current.statIcons !== undefined ? { statIcons: current.statIcons } : {}),
          }
        : { ...current };
    if (key === TRACKER_STAT_ICONS_FIELD) {
      if (value === undefined) delete next.statIcons;
      else next.statIcons = value;
    }
    if (Object.keys(next).length === 0) delete extensions[TRACKER];
    else extensions[TRACKER] = typeof stored === "string" ? JSON.stringify(next) : next;
  } else {
    const name = key.slice(EXT_PREFIX.length);
    if (value === undefined) delete extensions[name];
    else extensions[name] = value;
  }
  return { ...draft, data: { ...draft.data, extensions: extensions as CharacterData["extensions"] } };
}

/**
 * The card-route body for the changed fields: `data` holds only those paths (the route merges them into the stored
 * card) and `comment` rides beside it. A removed extension clears with `null` where the route allows it, a removed
 * text with `""`; other removals can't be sent and are left as stored, as a whole-card save left them.
 */
export function cardSavePatch(
  draft: CardDraft,
  base: CardDraft,
  keys: readonly CardFieldKey[],
): { data: Record<string, unknown>; comment?: string } {
  const data: Record<string, unknown> = {};
  const extensions: Record<string, unknown> = {};
  let comment: string | undefined;
  for (const key of keys) {
    if (key === CARD_COMMENT_FIELD) {
      comment = draft.comment;
    } else if (key === TRACKER_PAINT_FIELD || key === TRACKER_STAT_ICONS_FIELD) {
      // Both halves travel as the draft's own value: the untouched half equals the stored one.
      const tracker = extensionsOf(draft.data)[TRACKER];
      extensions[TRACKER] = tracker === undefined ? null : tracker;
    } else if (key.startsWith(EXT_PREFIX)) {
      const name = key.slice(EXT_PREFIX.length);
      const value = extensionsOf(draft.data)[name];
      if (value !== undefined) extensions[name] = value;
      else if (NULL_CLEARED_EXTENSIONS.has(name)) extensions[name] = null;
      else if (typeof extensionsOf(base.data)[name] === "string") extensions[name] = "";
    } else if (key.startsWith(DATA_PREFIX)) {
      const name = key.slice(DATA_PREFIX.length);
      const value = (draft.data as unknown as Record<string, unknown>)[name];
      if (value !== undefined) data[name] = value;
      else if (name === "character_book") data[name] = null;
      else if (typeof (base.data as unknown as Record<string, unknown>)[name] === "string") data[name] = "";
    }
  }
  if (Object.keys(extensions).length > 0) data.extensions = extensions;
  return comment === undefined ? { data } : { data, comment };
}

/**
 * Merge a server copy of the card into the draft, field by field.
 * - A field the user hasn't edited (draft equals base) takes the server's value.
 * - An edited field keeps the user's value, unless it is in `adopt`: a field this save sent that wasn't edited again
 *   meanwhile takes the server's canonical value (a trimmed summary, cleaned aliases).
 * - A field in `preserve` (edited again during the save) always keeps the draft.
 * `conflicts` lists edited fields the server changed to something else: the editor warns about those.
 */
export function mergeServerCard(
  draft: CardDraft,
  base: CardDraft,
  server: CardDraft,
  options: { adopt?: ReadonlySet<CardFieldKey>; preserve?: ReadonlySet<CardFieldKey> } = {},
): { draft: CardDraft; conflicts: CardFieldKey[] } {
  let next = draft;
  const conflicts: CardFieldKey[] = [];
  for (const key of unionKeys(draft, base, server)) {
    if (options.preserve?.has(key)) continue;
    const mine = cardFieldValue(draft, key);
    const theirs = cardFieldValue(server, key);
    if (cardFieldValuesEqual(mine, theirs)) continue;
    const edited = !cardFieldValuesEqual(mine, cardFieldValue(base, key));
    if (edited && !options.adopt?.has(key)) {
      if (!cardFieldValuesEqual(theirs, cardFieldValue(base, key))) conflicts.push(key);
      continue;
    }
    next = withCardFieldValue(next, key, theirs);
  }
  return { draft: next, conflicts };
}

/**
 * How a server copy that arrives during a save treats the fields that save sent (`submitted`: field → edit version).
 * A field edited again since keeps the draft. Otherwise the save's own answer is adopted (its canonical value, a
 * trimmed summary). A refetch never replaces a field being saved: an older read still holds the old value, a newer one
 * may hold someone else's, and adopting either would lose the edit for good if the save then fails. The answer that
 * follows brings the stored value.
 */
export function savedFieldMerge(
  submitted: ReadonlyMap<CardFieldKey, number>,
  versions: ReadonlyMap<CardFieldKey, number>,
  answer: boolean,
): { adopt: Set<CardFieldKey>; preserve: Set<CardFieldKey> } {
  const adopt = new Set<CardFieldKey>();
  const preserve = new Set<CardFieldKey>();
  for (const [key, version] of submitted) {
    const editedAgain = (versions.get(key) ?? 0) !== version;
    if (editedAgain || !answer) preserve.add(key);
    else adopt.add(key);
  }
  return { adopt, preserve };
}

/** Fields a draft update touched, for the session's edit versions. */
export function touchedCardFields(previous: CardDraft | null, next: CardDraft | null): CardFieldKey[] {
  if (!previous || !next) return [];
  return unionKeys(previous, next).filter((key) => {
    const before = cardFieldValue(previous, key);
    const after = cardFieldValue(next, key);
    return before !== after && !cardFieldValuesEqual(before, after);
  });
}
