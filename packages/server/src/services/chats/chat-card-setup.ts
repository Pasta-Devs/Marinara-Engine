// The cards a chat is set up with: identity checks, persona snapshots, and the defaults a card brings when it joins.
import {
  characterTrackerCustomFieldDefaultsToRecord,
  normalizeRpgStatPools,
  characterDataSchema,
  chatPlayerFields,
  withoutUnreadableOnboarding,
  readCardOnboarding,
  seedCardVariables,
  cardVariableNamesToDrop,
  type CharacterData,
  type CharacterOnboarding,
  type PresentCharacter,
  type RPGStatsConfig,
} from "@marinara-engine/shared";
import { createChatsStorage } from "../storage/chats.storage.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { personaSnapshotFromIdentity, resolveChatUserIdentity } from "../chat-user-identity.js";
import { withAvatarFileLifecycleLock } from "../image/avatar-file-lifecycle.js";
import { createGameStateStorage } from "../storage/game-state.storage.js";
import { parseExtra } from "../../routes/generate/generate-route-utils.js";
import type { DB } from "../../db/connection.js";
import { parseSnapshotJson, resolveChatCharacterIds } from "./chat-records.js";

// Shared by chat create and update: a stored character identity must exist and
// parse as a valid character card. [PR #5583]
export async function isValidCharacterIdentity(db: Parameters<typeof createCharactersStorage>[0], characterId: string) {
  const character = await createCharactersStorage(db).getById(characterId);
  if (!character) return false;
  try {
    const rawData = typeof character.data === "string" ? JSON.parse(character.data) : character.data;
    return characterDataSchema.safeParse(withoutUnreadableOnboarding(rawData)).success;
  } catch {
    return false;
  }
}

/**
 * One player write (#10015). `playerCardId` names the player's card from either library and is filed in the
 * field for its library; `personaId` / `personaCharacterId` still work on their own. Answers the fields to write
 * (none when the request leaves the player alone), or the error to send.
 */
export async function playerCardWrite(
  db: Parameters<typeof createCharactersStorage>[0],
  body: unknown,
  playerCardId: string | null | undefined,
): Promise<{ fields: { personaId?: string | null; personaCharacterId?: string | null } } | { error: string }> {
  const sent = (key: string) => !!body && typeof body === "object" && Object.hasOwn(body, key);
  if (!sent("playerCardId")) return { fields: {} };
  if (sent("personaId") || sent("personaCharacterId")) {
    return { error: "Send the player as playerCardId or as personaId / personaCharacterId, not both." };
  }
  if (!playerCardId) return { fields: chatPlayerFields(null) };
  const card = await createCharactersStorage(db).getById(playerCardId);
  if (!card) return { error: "Selected player card is invalid or unavailable." };
  return { fields: chatPlayerFields(card) };
}

/** Only a card from Personas plays a Game (a missing card is no player, so it passes). */
export async function isGamePlayerCard(db: Parameters<typeof createCharactersStorage>[0], playerId: string | null) {
  if (!playerId) return true;
  const card = await createCharactersStorage(db).getById(playerId);
  return !card || card.library === "persona";
}

export async function buildPersonaSnapshotForChat(
  db: DB,
  chat: { id?: string; personaId?: string | null; personaCharacterId?: string | null; mode?: string | null } | null,
) {
  const charactersStore = createCharactersStorage(db);
  if (!chat) return null;
  const identity = await resolveChatUserIdentity(charactersStore, chat);
  return identity ? personaSnapshotFromIdentity(identity) : null;
}

type ChatIdentityFields = { personaId?: string | null; personaCharacterId?: string | null; mode?: string | null };

/**
 * Before a chat's persona is saved as `target` (Chat Settings or a settings profile): user messages sent so far keep
 * the identity they were sent as. Runs before the write, so a request that fails part way leaves the previous persona
 * saved and its retry back-fills the rest. Returns null when the identity stays, otherwise the call to make once the
 * write is saved: a started chat gets a "You are now playing as" turn so the model knows.
 */
export async function prepareChatIdentityChange(
  db: DB,
  before: ChatIdentityFields & { id: string },
  target: ChatIdentityFields,
) {
  const charactersStore = createCharactersStorage(db);
  const identityBefore = await resolveChatUserIdentity(charactersStore, before);
  const identityAfter = await resolveChatUserIdentity(charactersStore, { ...before, ...target });
  if (identityBefore?.id === identityAfter?.id && identityBefore?.source === identityAfter?.source) return null;
  const storage = createChatsStorage(db);
  // Keep the file protected until every backfilled reference is saved, not just until
  // the avatar URL is read: cleanup may otherwise delete it during an awaited write.
  await withAvatarFileLifecycleLock(async () => {
    const previousSnapshot =
      (await buildPersonaSnapshotForChat(db, before)) ??
      ({ personaId: "default-user", source: "persona", name: "You" } as const);
    for (const message of await storage.listMessages(before.id)) {
      if (message.role !== "user" || parseExtra(message.extra).personaSnapshot) continue;
      await storage.updateMessageExtra(message.id, { personaSnapshot: previousSnapshot });
    }
  });
  return async () => {
    const messages = await storage.listMessages(before.id);
    const hasStartedChat = messages.some((message) => message.role === "user" || message.role === "assistant");
    if (!hasStartedChat || !identityAfter) return;
    await storage.createMessage({
      chatId: before.id,
      role: "system",
      characterId: null,
      content: `You are now playing as ${identityAfter.name}.`,
      extra: {
        identityTransitionEvent: {
          from: identityBefore?.name ?? null,
          to: identityAfter.name,
          source: identityAfter.source,
        },
      },
    });
  };
}

export async function buildCharacterDisplaySnapshot(db: DB, characterId: string) {
  const charactersStore = createCharactersStorage(db);
  const row = await charactersStore.getById(characterId);
  if (!row) return null;

  let data: CharacterData;
  try {
    data = JSON.parse(row.data as string) as CharacterData;
  } catch {
    return null;
  }
  const extensions = (data.extensions ?? {}) as Record<string, unknown>;
  return {
    name: data.name ?? "Character",
    description: data.description ?? "",
    personality: data.personality ?? "",
    scenario: data.scenario ?? "",
    backstory: typeof extensions.backstory === "string" ? extensions.backstory : "",
    appearance: typeof extensions.appearance === "string" ? extensions.appearance : "",
    example: data.mes_example ?? "",
    avatarUrl: row.avatarPath || null,
    avatarCrop: extensions.avatarCrop ?? null,
    nameColor: typeof extensions.nameColor === "string" ? extensions.nameColor : undefined,
    dialogueColor: typeof extensions.dialogueColor === "string" ? extensions.dialogueColor : undefined,
    boxColor: typeof extensions.boxColor === "string" ? extensions.boxColor : undefined,
  };
}

function isPlainStringRecord(value: unknown): value is Record<string, string> {
  return (
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.values(value).every((entry) => typeof entry === "string")
  );
}

async function buildRoleplayTrackerDefaultCharacters(db: DB, characterIds: string[]): Promise<PresentCharacter[]> {
  const charactersStore = createCharactersStorage(db);
  const seeds: PresentCharacter[] = [];

  for (const characterId of characterIds) {
    const row = await charactersStore.getById(characterId);
    if (!row) continue;

    let data: CharacterData;
    try {
      data = (typeof row.data === "string" ? JSON.parse(row.data) : row.data) as CharacterData;
    } catch {
      continue;
    }

    const extensions = (data.extensions ?? {}) as Record<string, unknown>;
    const customFields = characterTrackerCustomFieldDefaultsToRecord(extensions.trackerCustomFieldDefaults);
    const rpgStats = extensions.rpgStats as RPGStatsConfig | undefined;
    const stats = rpgStats?.enabled
      ? normalizeRpgStatPools(rpgStats).map((pool) => ({
          name: pool.name,
          value: pool.value,
          max: pool.max,
          color: pool.color,
        }))
      : [];
    if (Object.keys(customFields).length === 0 && stats.length === 0) continue;

    seeds.push({
      characterId,
      name: data.name || "Character",
      emoji: "👤",
      mood: "",
      appearance: typeof extensions.appearance === "string" ? extensions.appearance : null,
      outfit: null,
      avatarPath: row.avatarPath ?? null,
      avatarCrop: extensions.avatarCrop ?? null,
      customFields,
      stats,
      thoughts: null,
    });
  }

  return seeds;
}

function mergeRoleplayTrackerDefaultCharacters(currentCharacters: PresentCharacter[], seeds: PresentCharacter[]) {
  const merged = currentCharacters.map((character) => ({ ...character }));
  const currentById = new Map<string, number>();
  for (let index = 0; index < merged.length; index++) {
    const id = merged[index]?.characterId;
    if (typeof id === "string" && id.trim()) currentById.set(id, index);
  }

  for (const seed of seeds) {
    const characterId = seed.characterId;
    const existingIndex = characterId ? currentById.get(characterId) : undefined;
    if (existingIndex === undefined) {
      currentById.set(characterId, merged.length);
      merged.push(seed);
      continue;
    }

    const existing = merged[existingIndex]!;
    const seedFields = isPlainStringRecord(seed.customFields) ? seed.customFields : {};
    const existingFields = isPlainStringRecord(existing.customFields) ? existing.customFields : {};
    merged[existingIndex] = {
      ...seed,
      ...existing,
      customFields: { ...seedFields, ...existingFields },
      stats: Array.isArray(existing.stats) && existing.stats.length > 0 ? existing.stats : seed.stats,
    };
  }

  return merged;
}

/**
 * The card-variable defaults every character in this chat declares, first
 * character winning on a shared name (the two lists are separate, so two cards
 * may legitimately use the same name).
 */
async function buildNewChatCardVariableDefaults(db: DB, characterIds: string[]): Promise<Record<string, string>> {
  const charactersStore = createCharactersStorage(db);
  const defaults: Record<string, string> = {};
  for (const characterId of characterIds) {
    const row = await charactersStore.getById(characterId);
    if (!row) continue;
    // The same parse the wizard and the drawer use, so a card is read once here
    // and once there, never in two slightly different ways.
    const entry = readCardOnboarding(row.data);
    if (!entry?.onboarding.enabled) continue;
    for (const [name, value] of Object.entries(seedCardVariables(entry.onboarding))) {
      if (!Object.prototype.hasOwnProperty.call(defaults, name)) defaults[name] = value;
    }
  }
  return defaults;
}

/**
 * Give a new chat the starting values for the character questions its chosen
 * card declares (#7434).
 *
 * Card fields can hold `{{relationshipToUser}}`, which only resolves when that
 * name exists as a chat variable. The Roleplay and Conversation setup wizards ask
 * the questions and write the real answers, but a chat can also be created
 * without them (Quick Start, start-from-card). Seeding the defaults here
 * means such a chat shows something sensible instead of the literal tag.
 *
 * Seeding is skipped for any name the chat already has, and a free-text
 * question seeds nothing at all — an absent variable is exactly what a card
 * that never declared the question would see.
 *
 * A failure here must not fail chat creation: an unseeded chat is the behaviour
 * that existed before, so it is logged and swallowed.
 *
 * Returns the updated row when it wrote something, so the caller can answer with
 * what is actually stored — `storage.create`'s row predates this patch, and the
 * client caches whatever the response carries.
 */
export async function seedNewChatCardVariables(db: DB, chatId: string, characterIds: string[]) {
  if (characterIds.length === 0) return null;
  const defaults = await buildNewChatCardVariableDefaults(db, characterIds);
  if (Object.keys(defaults).length === 0) return null;

  // Imported here rather than at the top like the routes below: the prompt
  // module reads this one's types, so a static import is a load-order cycle.
  const { normalizeChatMacroVariables } = await import("../prompt/index.js");
  let wrote = false;
  const updated = await createChatsStorage(db).patchMetadata(chatId, (current) => {
    const saved = normalizeChatMacroVariables(current.macroVariables);
    const missing: Record<string, string> = {};
    for (const [name, value] of Object.entries(defaults)) {
      if (!Object.prototype.hasOwnProperty.call(saved, name)) missing[name] = value;
    }
    if (Object.keys(missing).length === 0) return {};
    wrote = true;
    return { macroVariables: { ...saved, ...missing } };
  });
  return wrote ? updated : null;
}

/**
 * Drop the chat variables the character questions of the cards that just LEFT a
 * chat still own (#7795).
 *
 * Selecting a card seeds its question defaults the moment it joins (see above),
 * but a removal used to leave those names in `metadata.macroVariables` forever,
 * with no card left to read them. Only names that no remaining card declares are
 * dropped; the ownership rule lives in `cardVariableNamesToDrop`, pinned by a
 * regression, so this helper only reads cards and applies the result.
 *
 * Swallowed like seeding: a stranded variable is the behaviour that existed
 * before, so it must never fail a roster change. Returns the updated row when it
 * wrote something, so the client caches the cleanup instead of the stale map.
 */
export async function dropRemovedChatCardVariables(db: DB, chatId: string, removedIds: string[]) {
  if (removedIds.length === 0) return null;
  const chatsStore = createChatsStorage(db);
  const charactersStore = createCharactersStorage(db);
  const readOnboarding = async (characterId: string): Promise<CharacterOnboarding | null> => {
    const row = await charactersStore.getById(characterId);
    return row ? (readCardOnboarding(row.data)?.onboarding ?? null) : null;
  };
  const removed: Array<CharacterOnboarding | null> = [];
  for (const characterId of removedIds) removed.push(await readOnboarding(characterId));
  // A card whose onboarding is switched off owns nothing: seeding never wrote for
  // it. Skip the remaining cards' reads in that case.
  if (!removed.some((onboarding) => onboarding?.enabled)) return null;

  // Same dynamic import as the seeding above, and for the same load-order reason.
  const { normalizeChatMacroVariables } = await import("../prompt/index.js");
  let wrote = false;
  const updated = await chatsStore.patchMetadata(chatId, async (current) => {
    // The roster is re-read HERE, inside this chat's metadata queue (#7799
    // review). A concurrent PATCH can add a card between the route's roster write
    // and this cleanup, and the names the route computed are stale by then; a name
    // any card in the chat declares now has to be kept. A card added after this
    // read is safe too, because its own seeding patch is queued behind this one:
    // it writes the default instead of finding a value this cleanup removed.
    //
    // The live roster IS the remaining set: it must not be filtered against the
    // ids this PATCH removed, because a concurrent PATCH may have re-added one of
    // them, and that card's answers are live again.
    const live = await chatsStore.getById(chatId);
    const remaining: Array<CharacterOnboarding | null> = [];
    for (const characterId of resolveChatCharacterIds(live?.characterIds)) {
      remaining.push(await readOnboarding(characterId));
    }
    const drop = cardVariableNamesToDrop(removed, remaining);
    if (drop.length === 0) return {};
    const saved = normalizeChatMacroVariables(current.macroVariables);
    const present = drop.filter((name) => Object.prototype.hasOwnProperty.call(saved, name));
    if (present.length === 0) return {};
    const next: Record<string, string> = { ...saved };
    for (const name of present) delete next[name];
    wrote = true;
    return { macroVariables: next };
  });
  return wrote ? updated : null;
}

export async function seedNewRoleplayChatTrackerDefaults(
  db: DB,
  chat: { id: string; mode?: string | null },
  characterIds: string[],
) {
  if (chat.mode !== "roleplay" || characterIds.length === 0) return;

  const seeds = await buildRoleplayTrackerDefaultCharacters(db, characterIds);
  if (seeds.length === 0) return;

  const gameStateStore = createGameStateStorage(db);
  const latest = await gameStateStore.getLatest(chat.id);
  const currentCharacters = latest ? parseSnapshotJson<PresentCharacter[]>(latest.presentCharacters, []) : [];
  const presentCharacters = mergeRoleplayTrackerDefaultCharacters(currentCharacters, seeds);

  if (latest) {
    await gameStateStore.updateLatest(chat.id, { presentCharacters });
    return;
  }

  await gameStateStore.create({
    chatId: chat.id,
    messageId: "",
    swipeIndex: 0,
    date: null,
    time: null,
    location: null,
    weather: null,
    temperature: null,
    worldCustomFields: [],
    presentCharacters,
    recentEvents: [],
    playerStats: null,
    personaStats: null,
    personaPools: null,
    fieldLocks: null,
    hiddenTrackerFields: null,
    committed: false,
  });
}
