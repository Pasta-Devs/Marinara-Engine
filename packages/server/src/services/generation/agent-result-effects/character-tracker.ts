// Character Tracker results: the characters present in the scene, saved on the message's game-state snapshot.
//
// Each extra (avatars, NPC portraits, journal encounters) is its own step below, switched per route in
// CHARACTER_TRACKER_STEPS, so one can be turned off for re-runs (#9508).
import {
  addDefaultCustomFields,
  applyTrackerFieldLocksToGameStatePatch,
  CHARACTER_TRACKER_FIELDS,
  isJsonRecord,
  isNamedTrackerRow,
  isTrackerRowsUpdate,
  mapTrackerReplyRows,
  omitCharacterTrackerFields,
  resolveCharacterTrackerFieldSettings,
  normalizeTrackerFieldLocks,
  normalizeTrackerHiddenFields,
  renameTrackerFieldLockPrefix,
  normalizeTextForMatch,
  pickTrackerReplyFields,
  readTrackerWardrobeChanges,
  trackerReplyText,
  type AgentResult,
  type GameNpc,
} from "@marinara-engine/shared";
import { logger } from "../../../lib/logger.js";
import {
  applyTrackerCharacterCardIdentity,
  assignTrackerCharacterIds,
  handOverTrackerNpcsToCards,
  isManualTrackerCharacterId,
  mergeLiveTrackerPortraitChanges,
  parseGameStateRow,
  preserveTrackerCharacterUiFields,
  resolveTrackerGroupUpdate,
} from "../../../routes/generate/generate-route-utils.js";
import { newId } from "../../../utils/id-generator.js";
import { addNpcEntry } from "../../game/journal.service.js";
import { sanitizeGameNpcAvatarUrls } from "../../game/npc-avatar-utils.js";
import { storedTrackerPortrait, trackerPortraitPickedSince } from "../../game/tracker-npc-portraits.js";
import { createAgentsStorage } from "../../storage/agents.storage.js";
import { parseChatMetadata } from "../../chats/chat-records.js";
import { updateJournal } from "../game-journal-runtime.js";
import { applyTrackerWardrobeChanges } from "./tracker-wardrobe.js";
import type { AgentResultEffectDeps, AgentResultEffectOrigin, CharacterTrackerTarget } from "./types.js";

type TrackedCharacter = Record<string, unknown>;

/**
 * What a Character Tracker result does besides saving the character list, per route. All on: a re-run of the tracker
 * should leave the scene the way a normal reply would. To stop one on re-runs, set it to false here and say why.
 * - `fillAvatars`: take avatars from the chat's cards and stored NPC portraits.
 * - `drawPortraits`: with the tracker's *Auto-generate avatars* on, draw missing NPC portraits (spends image credits).
 * - `journal`: write newly met NPCs to the game journal.
 * - `wardrobe`: with *Change outfits from the story* on, set the chat's Wardrobe outfit the tracker named (#10134).
 *   The pick is chat-wide, so a re-run that names another outfit changes it again; a swipe never undoes it.
 */
export const CHARACTER_TRACKER_STEPS: Record<
  AgentResultEffectOrigin,
  { fillAvatars: boolean; drawPortraits: boolean; journal: boolean; wardrobe: boolean }
> = {
  generate: { fillAvatars: true, drawPortraits: true, journal: true, wardrobe: true },
  retry: { fillAvatars: true, drawPortraits: true, journal: true, wardrobe: true },
  // A backfill's steps only work out the state. Its end result comes in as a `retry` and does the rest once.
  backfill: { fillAvatars: false, drawPortraits: false, journal: false, wardrobe: true },
};

/** NPC portraits being drawn right now, per chat. A second re-run while one is still drawing skips that NPC. */
const portraitsInFlight = new Set<string>();

function portraitKey(chatId: string, character: TrackedCharacter): string {
  return `${chatId}\u0000${String(character.characterId ?? character.name ?? "")
    .trim()
    .toLowerCase()}`;
}

/**
 * What a reply may set on a character row, and on a row of its stats. The rest is dropped before the merge: a lock, or
 * anything else the row does not have (#11760), and what the server and the UI own (avatar, crop, portrait framing, id
 * aliases and former ids). The model never sees those (#9555), so a value it sends is a guess; dropping it keeps the
 * stored, card or server-resolved value, exactly as when the model leaves the field out.
 */
const REPLY_CHARACTER_FIELDS = ["characterId", "name", "customFields", ...CHARACTER_TRACKER_FIELDS];
const REPLY_STAT_FIELDS = ["name", "value", "max", "color"];

function characterRowFromReply(row: unknown): unknown {
  const next = pickTrackerReplyFields(row, REPLY_CHARACTER_FIELDS);
  if (!isJsonRecord(next)) return next;
  if (Array.isArray(next.stats)) next.stats = next.stats.map((stat) => pickTrackerReplyFields(stat, REPLY_STAT_FIELDS));
  if (isJsonRecord(next.customFields)) {
    next.customFields = Object.fromEntries(
      Object.entries(next.customFields).map(([name, value]) => [name, trackerReplyText(value)]),
    );
  }
  return next;
}

/** A row that says who it is, by name or by id. Any other would save a nameless character (#11760). */
function identifiesCharacter(row: unknown): boolean {
  return (
    isNamedTrackerRow(row) || (isJsonRecord(row) && typeof row.characterId === "string" && !!row.characterId.trim())
  );
}

/** The reply's character rows as they may be saved: a full list, or the `updates` of an incremental reply. */
function characterRowsFromReply(presentCharacters: unknown): unknown {
  const rows = mapTrackerReplyRows(presentCharacters, characterRowFromReply);
  // An incremental reply's rows are matched by name or id, so one with neither never gets in.
  return Array.isArray(rows) ? rows.filter(identifiesCharacter) : rows;
}

/** Every card in the chat, the active ones first: tracked rows link to switched-off characters too. */
export async function loadTrackerChatCards(
  active: CharacterTrackerTarget["cards"],
  loadInactiveCards: CharacterTrackerTarget["loadInactiveCards"],
  origin: AgentResultEffectOrigin,
): Promise<CharacterTrackerTarget["cards"]> {
  let inactive: CharacterTrackerTarget["cards"] = [];
  try {
    inactive = (await loadInactiveCards?.()) ?? [];
  } catch (err) {
    // Without them the active characters are still worth saving.
    logger.warn(err, "[agent-effects] character-tracker could not load the inactive cards origin=%s", origin);
  }
  return [...active, ...inactive.map((card) => ({ ...card, inactive: true }))];
}

const loadChatCards = ({ trackers: { characters }, origin }: AgentResultEffectDeps) =>
  loadTrackerChatCards(characters.cards, characters.loadInactiveCards, origin);

/** Character Tracker agent: merges the present characters into this message's snapshot, then any outfit change. */
export async function applyCharacterTrackerResult(result: AgentResult, deps: AgentResultEffectDeps): Promise<void> {
  if (!deps.trackers.canEditTrackers(result)) return;
  const saved = await applyPresentCharacters(result, deps);
  if (!CHARACTER_TRACKER_STEPS[deps.origin].wardrobe || readTrackerWardrobeChanges(result.data).length === 0) return;
  // A reply that only changes clothes may come with no character rows: read the stored list for the locks then.
  let tracked = saved;
  if (!tracked) {
    try {
      const row = await deps.trackers.characters.loadBaseline();
      const characters = readStoredCharacters(row?.presentCharacters).characters;
      const state = row ? parseGameStateRow({ ...row, presentCharacters: characters }) : null;
      // A locked NPC row that became a chat card keeps its lock under the card id, as the normal path does (#9556).
      // Read only: the next result with character rows saves the handover.
      const handover = handOverTrackerNpcsToCards({
        previousCharacters: characters,
        fieldLocks: state?.fieldLocks,
        hiddenFields: state?.hiddenTrackerFields,
        cards: await loadChatCards(deps),
      });
      tracked = { characters: handover.previousCharacters, fieldLocks: handover.fieldLocks };
    } catch (err) {
      deps.signal?.throwIfAborted();
      if (deps.strict) throw err;
      logger.warn(err, "[agent-effects] tracker wardrobe: could not read the tracker locks origin=%s", deps.origin);
      return;
    }
  }
  const changed = await applyTrackerWardrobeChanges(result, deps, tracked);
  if (changed.length > 0) deps.trackers.characters.emitWardrobeChanged(changed);
}

/** The saved character list and its locks, or null when the result had no rows or the save failed. */
async function applyPresentCharacters(
  result: AgentResult,
  deps: AgentResultEffectDeps,
): Promise<{ characters: TrackedCharacter[]; fieldLocks: Record<string, boolean> | null } | null> {
  const target = deps.trackers.characters;
  const steps = CHARACTER_TRACKER_STEPS[deps.origin];
  try {
    const data = result.data as Record<string, unknown>;
    const reported = characterRowsFromReply(data.presentCharacters);
    if (!isTrackerRowsUpdate(reported) && (!Array.isArray(reported) || reported.length === 0)) {
      // `wardrobe` is an outfit change for applyTrackerWardrobeChanges, not character rows (#10134).
      const resultKeys = Object.keys(data).filter((key) => key !== "wardrobe");
      const emptyList = Array.isArray(data.presentCharacters) && data.presentCharacters.length === 0;
      // `{}` and an empty list are the prompt's no-change replies; any other shape is lost output (#7208).
      logger[resultKeys.length === 0 || emptyList ? "debug" : "warn"](
        "[agent-effects] character-tracker emitted no presentCharacters origin=%s (result keys: %s); keeping existing snapshot",
        deps.origin,
        resultKeys.join(", ") || "none",
      );
      return null;
    }

    deps.signal?.throwIfAborted();
    const cards = await loadChatCards(deps);
    const previousSnapshot = await target.loadBaseline();
    deps.signal?.throwIfAborted();
    const stored = readStoredCharacters(previousSnapshot?.presentCharacters);
    if (stored.damage) {
      // A damaged row merges onto an empty list rather than failing the run; say so, without logging its contents.
      logger.warn(
        "[agent-effects] character-tracker found a damaged stored character list (%s, stored as %s); starting from an empty one origin=%s chatId=%s messageId=%s swipeIndex=%d",
        stored.damage,
        typeof previousSnapshot?.presentCharacters,
        deps.origin,
        deps.chatId,
        deps.messageId,
        deps.swipeIndex,
      );
    }
    const storedState = previousSnapshot
      ? parseGameStateRow({ ...previousSnapshot, presentCharacters: stored.characters })
      : null;
    // A card that joined the chat takes over its NPC row, locks and hidden fields included, before anything merges
    // onto the stored rows (#9556).
    const handover = handOverTrackerNpcsToCards({
      previousCharacters: stored.characters,
      history: target.history,
      fieldLocks: storedState?.fieldLocks,
      hiddenFields: storedState?.hiddenTrackerFields,
      cards,
    });
    const previousCharacters = handover.previousCharacters;
    const history = handover.history;
    const lockState = storedState
      ? {
          ...storedState,
          presentCharacters: previousCharacters as unknown as typeof storedState.presentCharacters,
          fieldLocks: handover.fieldLocks,
          hiddenTrackerFields: handover.hiddenFields,
        }
      : null;
    if (handover.handedOver.length > 0) {
      logger.info(
        "[agent-effects] character-tracker handed %d NPC row(s) over to their cards origin=%s messageId=%s swipeIndex=%d",
        handover.handedOver.length,
        deps.origin,
        deps.messageId,
        deps.swipeIndex,
      );
    }
    if (handover.ambiguousCardIds.length > 0) {
      logger.warn(
        "[agent-effects] character-tracker left %d card(s) without a handover: several NPC rows match each origin=%s messageId=%s swipeIndex=%d",
        handover.ambiguousCardIds.length,
        deps.origin,
        deps.messageId,
        deps.swipeIndex,
      );
    }
    // Read the live Character Tracker settings when applying the reply, independent of which agent ran (#10266).
    const storedTracker = await createAgentsStorage(deps.trackers.db).getByType("character-tracker");
    deps.signal?.throwIfAborted();
    const fieldSettings = resolveCharacterTrackerFieldSettings(
      storedTracker ? storedTracker.settings : target.settings,
    );
    // Keep stored values when a field was off when the run started and turned back on before the reply arrived,
    // while still using live settings to block writes to fields that are currently off.
    const startFieldsOff = [
      ...(target.fieldsOffAtStart ?? []),
      ...resolveCharacterTrackerFieldSettings(target.settings).fieldsOff,
    ];
    const preserveOmittedFields =
      startFieldsOff.length === 0
        ? fieldSettings.fieldsOff
        : [...new Set([...fieldSettings.fieldsOff, ...startFieldsOff])];
    let characters =
      resolveTrackerGroupUpdate(
        omitCharacterTrackerFields(reported, fieldSettings.fieldsOff),
        previousCharacters,
        lockState,
        "presentCharacters",
      ) ?? previousCharacters;
    const cardCharacterIds = applyTrackerCharacterCardIdentity(characters, cards, {
      previousCharacters: [...previousCharacters, ...history],
    });
    // The server owns NPC ids; the model's id only helps find the stored row it means (#9541).
    assignTrackerCharacterIds(characters, {
      previousCharacters,
      history,
      cardIds: cards.map((card) => card.id),
    });
    // Only carry scenePortraitPath from the immediate baseline so reverting on turn N stays cleared across turns.
    const preservedFromPrevious = preserveTrackerCharacterUiFields(characters, previousCharacters, {
      preserveScenePortrait: true,
      keepFields: preserveOmittedFields,
    });
    const seenBefore = preserveTrackerCharacterUiFields(characters, history, {
      skipFramingFor: preservedFromPrevious,
      keepFields: preserveOmittedFields,
    });
    // Someone who left and came back has no stored row to merge onto. What an incremental reply leaves out is unchanged,
    // so it comes from their last known row (#12243).
    if (isTrackerRowsUpdate(reported)) {
      const returned = characters.filter((row) => seenBefore.has(row) && !preservedFromPrevious.has(row));
      preserveTrackerCharacterUiFields(returned, history, { keepFields: CHARACTER_TRACKER_FIELDS });
    }
    // A character tracked for the first time starts with the default custom fields, for the tracker to fill (#10266).
    if (fieldSettings.defaultCustomFields.length > 0) {
      for (const character of characters) {
        if (preservedFromPrevious.has(character) || seenBefore.has(character)) continue;
        character.customFields = addDefaultCustomFields(character.customFields, fieldSettings.defaultCustomFields);
      }
    }
    const lockedPatch = applyTrackerFieldLocksToGameStatePatch({ presentCharacters: characters }, lockState);
    characters = Array.isArray(lockedPatch.presentCharacters) ? lockedPatch.presentCharacters : characters;

    // Read now, not when the run started: a picture can be picked while the agent answers.
    const readPicks = async () =>
      parseChatMetadata((await deps.chats.getById(deps.chatId))?.metadata).trackerNpcPortraits;
    if (steps.fillAvatars) fillAvatars(characters, cardCharacterIds, deps, await readPicks());

    deps.signal?.throwIfAborted();
    // Refresh before saving so concurrent scene-portrait changes, framing edits, and lock renames survive.
    const current = await target.loadBaseline();
    deps.signal?.throwIfAborted();
    const currentState = current ? parseGameStateRow(current) : storedState;
    if (current) {
      const liveStored = readStoredCharacters(current.presentCharacters);
      const liveCharacters =
        handover.handedOver.length > 0
          ? handOverTrackerNpcsToCards({
              previousCharacters: liveStored.characters,
              history: [],
              fieldLocks: currentState?.fieldLocks,
              hiddenFields: currentState?.hiddenTrackerFields,
              cards,
            }).previousCharacters
          : liveStored.characters;
      mergeLiveTrackerPortraitChanges(characters, previousCharacters, liveCharacters);
    }
    // Last, since a pick on another message is not on this row and may be newer than the one that is.
    if (steps.fillAvatars && target.npcPortraitsAtStart) {
      const picks = await readPicks();
      deps.signal?.throwIfAborted();
      for (const character of characters) {
        if (isManualTrackerCharacterId(character.characterId)) continue;
        if (cardCharacterIds.has(String(character.characterId))) continue;
        const name = (character.name as string) ?? "";
        const picked = trackerPortraitPickedSince(deps.chatId, name, target.npcPortraitsAtStart, picks);
        if (picked) character.avatarPath = picked;
      }
    }
    let movedKeys: { fieldLocks: Record<string, boolean>; hiddenTrackerFields: Record<string, boolean> } | undefined;
    if (handover.renamedLockPrefixes.length > 0) {
      let fieldLocks = normalizeTrackerFieldLocks(currentState?.fieldLocks);
      let hiddenTrackerFields = normalizeTrackerHiddenFields(currentState?.hiddenTrackerFields);
      for (const { from, to } of handover.renamedLockPrefixes) {
        fieldLocks = renameTrackerFieldLockPrefix(fieldLocks, from, to);
        hiddenTrackerFields = renameTrackerFieldLockPrefix(hiddenTrackerFields, from, to);
      }
      movedKeys = { fieldLocks, hiddenTrackerFields };
    }
    await target.save(characters, movedKeys);
    deps.signal?.throwIfAborted();
    logger.info(
      "[agent-effects] character-tracker saved %d characters origin=%s messageId=%s swipeIndex=%d",
      characters.length,
      deps.origin,
      deps.messageId,
      deps.swipeIndex,
    );
    deps.trackers.emitGameStatePatch({ presentCharacters: characters, ...movedKeys });
    const activeCharacters = omitCharacterTrackerFields(characters, fieldSettings.fieldsOff);
    // Only after the save: the portrait task merges onto the saved row, and must not race the save that creates it.
    if (steps.drawPortraits) {
      const draw = () => drawMissingPortraits(characters, deps, fieldSettings.fieldsOff);
      if (deps.strict) deps.strict.afterAll.push(draw);
      else draw();
    }

    if (steps.journal) {
      await journalNewNpcs(activeCharacters, previousCharacters, cards, deps);
      await fillBlankGameNpcs(activeCharacters, deps);
    }
    return { characters, fieldLocks: movedKeys?.fieldLocks ?? currentState?.fieldLocks ?? null };
  } catch (err) {
    deps.signal?.throwIfAborted();
    if (deps.strict) throw err;
    logger.error(
      err,
      "[agent-effects] Failed to apply character-tracker update origin=%s chatId=%s messageId=%s swipeIndex=%d",
      deps.origin,
      deps.chatId,
      deps.messageId,
      deps.swipeIndex,
    );
    return null;
  }
}

/** The stored character list, and what was wrong with it when it could not be used. Missing or empty is not damage. */
function readStoredCharacters(raw: unknown): {
  characters: TrackedCharacter[];
  damage: "unparseable" | "not_a_list" | null;
} {
  if (raw === null || raw === undefined || (typeof raw === "string" && raw.trim() === "")) {
    return { characters: [], damage: null };
  }
  let parsed: unknown = raw;
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return { characters: [], damage: "unparseable" };
    }
  }
  return Array.isArray(parsed)
    ? { characters: parsed as TrackedCharacter[], damage: null }
    : { characters: [], damage: "not_a_list" };
}

/**
 * Avatar for each non-card character: active chat card by name, then a stored NPC portrait (never the wider library).
 * An inactive card's row already has its picture; a row only sharing that name belongs to an active card's cast.
 */
function fillAvatars(
  characters: TrackedCharacter[],
  cardCharacterIds: Set<string>,
  deps: AgentResultEffectDeps,
  picks: unknown,
): void {
  const target = deps.trackers.characters;
  const storedNpcAvatarByName = new Map<string, string>();
  for (const npc of sanitizeGameNpcAvatarUrls(target.gameNpcs)) {
    const name = normalizeTextForMatch(npc.name);
    if (name && npc.avatarUrl) storedNpcAvatarByName.set(name, npc.avatarUrl);
  }

  for (const character of characters) {
    if (isManualTrackerCharacterId(character.characterId)) continue;
    if (cardCharacterIds.has(String(character.characterId))) continue;
    const name = (character.name as string) ?? "";
    const matched = target.cards.find((card) => normalizeTextForMatch(card.name) === normalizeTextForMatch(name));
    if (!character.avatarCrop && matched?.avatarCrop) character.avatarCrop = matched.avatarCrop;
    if (character.avatarPath) continue;
    if (matched?.avatarPath) {
      character.avatarPath = matched.avatarPath;
      continue;
    }
    const stored = storedTrackerPortrait(
      deps.chatId,
      name,
      picks,
      storedNpcAvatarByName.get(normalizeTextForMatch(name)),
    );
    if (stored) character.avatarPath = stored;
  }
}

/**
 * Draws portraits for NPCs that still have none, in the background so the reply isn't held up, then saves them onto
 * the snapshot and sends the patch. It runs after the route has answered, so it never throws and never checks the
 * route's abort signal: a retry's signal fires when its connection closes, which would drop a portrait already paid for.
 */
function drawMissingPortraits(
  characters: TrackedCharacter[],
  deps: AgentResultEffectDeps,
  fieldsOff: readonly string[] = [],
): void {
  const target = deps.trackers.characters;
  const settings = target.settings ?? {};
  const connectionId = typeof settings.imageConnectionId === "string" ? settings.imageConnectionId : null;
  if (!settings.autoGenerateAvatars || !connectionId) return;
  // Disabled fields stay stored on the snapshot but do not drive portrait selection or image prompts (#10266).
  const activeCharacters = omitCharacterTrackerFields(characters, fieldsOff);
  const needingPortraits = activeCharacters.filter(
    (character) =>
      !character.avatarPath &&
      !character.scenePortraitPath &&
      !isManualTrackerCharacterId(character.characterId) &&
      typeof character.name === "string" &&
      character.name &&
      character.appearance &&
      !portraitsInFlight.has(portraitKey(deps.chatId, character)),
  );
  if (needingPortraits.length === 0) return;
  const includeOutfit = settings.includeOutfitInAvatars !== false;
  const keys = needingPortraits.map((character) => portraitKey(deps.chatId, character));
  for (const key of keys) portraitsInFlight.add(key);

  void (async () => {
    try {
      const drawn = new Map<string, string>();
      for (const npc of needingPortraits) {
        try {
          const avatarPath = await target.drawPortrait(npc as { name: string; characterId?: unknown }, {
            connectionId,
            includeOutfit,
          });
          drawn.set(portraitKey(deps.chatId, npc), avatarPath);
          logger.info('[character-tracker] Generated avatar for NPC "%s" origin=%s', npc.name, deps.origin);
        } catch (err) {
          logger.warn(err, '[character-tracker] Failed to generate avatar for "%s"', npc.name);
        }
      }
      if (drawn.size === 0) return;

      // Merge onto the row as it is now: the user or a later run may have changed it meanwhile.
      const latest = await target.loadForBackgroundSave();
      const latestState = latest ? parseGameStateRow(latest) : null;
      const current = Array.isArray(latestState?.presentCharacters)
        ? (latestState.presentCharacters as unknown as TrackedCharacter[])
        : characters;
      const merged = current.map((character) => {
        const avatarPath = drawn.get(portraitKey(deps.chatId, character));
        // An avatar or scene portrait set meanwhile (by the user or another run) wins over the drawn one.
        return avatarPath && !character.avatarPath && !character.scenePortraitPath
          ? { ...character, avatarPath }
          : character;
      });
      const lockedPatch = applyTrackerFieldLocksToGameStatePatch({ presentCharacters: merged }, latestState);
      const presentCharacters = Array.isArray(lockedPatch.presentCharacters) ? lockedPatch.presentCharacters : merged;
      await target.saveInBackground(presentCharacters);
      logger.debug("[game_state_patch] character-tracker (avatar update): %d chars", presentCharacters.length);
      deps.trackers.emitGameStatePatch({ presentCharacters });
    } catch (err) {
      logger.warn(err, "[character-tracker] Avatar generation error origin=%s", deps.origin);
    } finally {
      for (const key of keys) portraitsInFlight.delete(key);
    }
  })();
}

function trackedText(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/** A tracker row's field: top-level, or a custom field of that name (the packaged tracker keeps gender there). */
function trackedField(character: TrackedCharacter, key: string, max: number): string {
  const direct = trackedText(character[key], max);
  if (direct) return direct;
  const custom = character.customFields;
  if (!custom || typeof custom !== "object" || Array.isArray(custom)) return "";
  for (const [name, value] of Object.entries(custom as Record<string, unknown>)) {
    if (name.trim().toLowerCase() === key) return trackedText(value, max);
  }
  return "";
}

/**
 * Fills a game's tracked NPCs that are missing who they are from the tracker's rows for them. An NPC met
 * mid-session reaches the game's NPC list by name only (a portrait asked for from the narration, say), and nothing
 * else comes back to say what they look like, so images and the GM would only see a bare name. Only blank fields
 * are written: what setup, the model, the world or the user gave an NPC stays.
 */
async function fillBlankGameNpcs(characters: TrackedCharacter[], deps: AgentResultEffectDeps): Promise<void> {
  const byName = new Map<string, TrackedCharacter>();
  for (const character of characters) {
    const key = normalizeTextForMatch(trackedText(character.name, 200));
    if (key && !byName.has(key)) byName.set(key, character);
  }
  if (byName.size === 0) return;
  const fill = (npc: GameNpc): GameNpc => {
    const character = byName.get(normalizeTextForMatch(npc.name ?? ""));
    if (!character) return npc;
    let next = npc;
    const appearance = trackedText(character.appearance, 500);
    if (appearance && !npc.description?.trim()) {
      next = { ...next, description: appearance, descriptionSource: "narration" };
    }
    const gender = trackedField(character, "gender", 80);
    if (gender && !npc.gender) next = { ...next, gender };
    const pronouns = trackedField(character, "pronouns", 80);
    if (pronouns && !npc.pronouns) next = { ...next, pronouns };
    return next;
  };
  deps.signal?.throwIfAborted();
  // Decided on the chat's metadata as it is now, not the run's snapshot: a portrait saved during this run may have
  // added the NPC. Read first, because a metadata patch writes the row (and its updated time) even when empty.
  const stored = (await deps.chats.getById(deps.chatId))?.metadata;
  let storedMeta: Record<string, unknown> = {};
  try {
    storedMeta =
      typeof stored === "string" ? (JSON.parse(stored) as Record<string, unknown>) : ((stored ?? {}) as never);
  } catch {
    return;
  }
  const storedNpcs = Array.isArray(storedMeta.gameNpcs) ? (storedMeta.gameNpcs as GameNpc[]) : [];
  if (!storedNpcs.some((npc) => fill(npc) !== npc)) return;
  deps.signal?.throwIfAborted();
  let filledNpcs: GameNpc[] | null = null;
  await deps.chats.patchMetadata(deps.chatId, (current) => {
    const npcs = Array.isArray(current.gameNpcs) ? (current.gameNpcs as GameNpc[]) : [];
    let changed = false;
    const next = npcs.map((npc) => {
      const filled = fill(npc);
      if (filled !== npc) changed = true;
      return filled;
    });
    filledNpcs = changed ? next : null;
    return changed ? { gameNpcs: next } : {};
  });
  if (filledNpcs) deps.trackers.characters.emitMetadataPatch?.({ gameNpcs: filledNpcs });
}

/** Newly present NPCs (not chat cards) go into the journal; `addNpcEntry` skips an entry it already has. */
async function journalNewNpcs(
  characters: TrackedCharacter[],
  previousCharacters: TrackedCharacter[],
  cards: CharacterTrackerTarget["cards"],
  deps: AgentResultEffectDeps,
): Promise<void> {
  const previousNames = new Set(previousCharacters.map((character) => normalizeTextForMatch(character.name)));
  for (const character of characters) {
    const name = (character.name as string) ?? "";
    if (!name || previousNames.has(normalizeTextForMatch(name))) continue;
    // Card characters aren't NPCs, also when the tracker shows them under one of their Other names.
    if (cards.some((card) => card.id === character.characterId)) continue;
    if (cards.some((card) => !card.inactive && normalizeTextForMatch(card.name) === normalizeTextForMatch(name)))
      continue;
    const mood = (character.mood as string) || "";
    const npc: GameNpc = {
      id: normalizeTextForMatch(name).replace(/[^\p{L}\p{N}]+/gu, "-") || newId(),
      name,
      emoji: "👤",
      description: (character.appearance as string) || "",
      location: "",
      reputation: 0,
      notes: [],
    };
    const interaction = mood ? `Encountered (${mood})` : "Encountered";
    deps.signal?.throwIfAborted();
    await updateJournal(deps.trackers.db, deps.chatId, (journal) => addNpcEntry(journal, npc, interaction));
  }
}
