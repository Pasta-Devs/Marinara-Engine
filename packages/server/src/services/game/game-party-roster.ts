// Game: who is in a game's party (#10605): matching names, recruiting and removing members, the party copy of an NPC
// and the game cards the Game Master writes for them.
import { normalizeCharacterLookupName } from "./name-normalization.js";
import {
  type GameSetupConfig,
  type GameNpc,
  type RulesetCatalogEntriesById,
  findRulesetCreature,
  type RulesetSheetEnvelope,
  applyRulesetSheetOp,
  type RulesetLiveStates,
  type RPGStatsConfig,
  normalizeRpgStatPools,
} from "@marinara-engine/shared";
import { isPartyNpcId } from "../generation/game-party-utils.js";
import { createChatsStorage, withChatMetadataPatchQueue } from "../storage/chats.storage.js";
import { createGameStateStorage, parseStoredRulesetLive } from "../storage/game-state.storage.js";
import { resolveGameRuleset, loadRulesetRegistry } from "./ruleset-registry.service.js";
import { loadRulesetCatalogEntries } from "./ruleset-catalog.service.js";
import { resolveVisibleGameStateAnchor } from "../../routes/generate/generate-route-utils.js";
import { buildFallbackGameCharacterCard } from "./game-party-cards.js";
import { withCardTemperament } from "./party-temperament.service.js";
import type { StoredChatRecord } from "./game-chat-records.js";

const CHARACTER_NAME_STOP_WORDS = new Set([
  "a",
  "an",
  "the",
  "il",
  "la",
  "le",
  "el",
  "los",
  "las",
  "de",
  "del",
  "della",
  "da",
  "di",
  "du",
  "der",
  "van",
  "von",
]);

function getCharacterNameTokens(value: string): string[] {
  const normalized = normalizeCharacterLookupName(value);
  if (!normalized) return [];
  return normalized
    .split(/\s+/)
    .filter((token) => token.length > 0)
    .filter((token) => token.length > 2 || /\d/.test(token))
    .filter((token) => !CHARACTER_NAME_STOP_WORDS.has(token));
}

export function characterNamesLikelyMatch(leftName: string, rightName: string): boolean {
  const leftNormalized = normalizeCharacterLookupName(leftName);
  const rightNormalized = normalizeCharacterLookupName(rightName);
  if (!leftNormalized || !rightNormalized) return false;
  if (leftNormalized === rightNormalized) return true;
  if (leftNormalized.length >= 3 && ` ${rightNormalized} `.includes(` ${leftNormalized} `)) return true;
  if (rightNormalized.length >= 3 && ` ${leftNormalized} `.includes(` ${rightNormalized} `)) return true;

  const leftTokens = getCharacterNameTokens(leftName);
  const rightTokens = getCharacterNameTokens(rightName);
  if (leftTokens.length === 0 || rightTokens.length === 0) return false;
  const smaller = leftTokens.length <= rightTokens.length ? leftTokens : rightTokens;
  const larger = leftTokens.length <= rightTokens.length ? rightTokens : leftTokens;
  return smaller.every((token) => larger.includes(token));
}

export function findExistingGameCharacterCardIndex(
  currentCards: Array<Record<string, unknown>>,
  characterName: string,
): number {
  const normalizedName = normalizeCharacterLookupName(characterName);
  const normalizedIndex = currentCards.findIndex(
    (card) => typeof card.name === "string" && normalizeCharacterLookupName(card.name) === normalizedName,
  );
  if (normalizedIndex >= 0) return normalizedIndex;

  const likelyMatches = currentCards
    .map((card, index) => ({ card, index }))
    .filter(({ card }) => typeof card.name === "string" && characterNamesLikelyMatch(card.name, characterName));
  return likelyMatches.length === 1 ? likelyMatches[0]!.index : -1;
}

export function buildPartyNpcId(name: string): string {
  const legacySlug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  const encodedSlug = encodeURIComponent(name.trim().toLowerCase())
    .replace(/%/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  return `npc:${legacySlug || encodedSlug || "unknown"}`;
}

export function getStoredPartyCharacterIds(
  meta: Record<string, unknown>,
  setupConfig: GameSetupConfig,
  chatCharacterIds: string[],
): string[] {
  if (Array.isArray(meta.gamePartyCharacterIds)) {
    return Array.from(
      new Set(
        (meta.gamePartyCharacterIds as unknown[]).filter(
          (id): id is string => typeof id === "string" && id.trim().length > 0,
        ),
      ),
    );
  }
  return Array.from(new Set([...(setupConfig.partyCharacterIds ?? []), ...chatCharacterIds]));
}

export function reconcileGamePartyCharacterIds(
  meta: Record<string, unknown>,
  setupConfig: GameSetupConfig,
  chatCharacterIds: string[],
): string[] {
  const storedPartyIds = getStoredPartyCharacterIds(meta, setupConfig, chatCharacterIds);
  const npcPartyIds = storedPartyIds.filter(isPartyNpcId);
  const libraryPartyIds =
    chatCharacterIds.length > 0 ? chatCharacterIds : storedPartyIds.filter((id) => !isPartyNpcId(id));
  return Array.from(new Set([...libraryPartyIds, ...npcPartyIds]));
}

export function syncSetupConfigPartyIds(setupConfig: GameSetupConfig, partyCharacterIds: string[]): GameSetupConfig {
  return {
    ...setupConfig,
    partyCharacterIds,
  };
}

export interface MergeRecruitInput {
  /** Fresh metadata read inside the patchMetadata queue (the queue-serialized current snapshot). */
  current: Record<string, unknown>;
  recruitId: string;
  recruitName: string;
  /** The card content this request resolved for the recruit (generated, LLM, or reused fallback). */
  nextCard: Record<string, unknown>;
  /** Whether a card for this recruit already existed in the pre-LLM snapshot (index >= 0 = reuse path). */
  existingCardIndex: number;
  /** Setup-config from the pre-LLM snapshot; used only when `current` carries none. */
  fallbackSetupConfig: GameSetupConfig;
  /** Chat `characterIds` column from the request; used only as a fallback party source. */
  chatCharacterIds: string[];
  /** Game-scoped NPC to persist when a mid-session recruit was not tracked yet. */
  npcToTrack?: GameNpc | null;
}

export interface MergeRecruitResult {
  patch: {
    gameSetupConfig: GameSetupConfig;
    gamePartyCharacterIds: string[];
    gameCharacterCards: Array<Record<string, unknown>>;
  };
  /** Library-character (non-NPC) party ids to mirror onto the denormalized `characterIds` column. */
  mergedChatCharacterIds: string[];
  /** True when this recruit was newly added to the fresh party; false if it was already present
   *  (e.g. a concurrent recruit committed the same member during this request's LLM window). */
  added: boolean;
}

/**
 * Merge a single recruit into the freshest committed game metadata.
 *
 * Called from inside the `/party/recruit` patchMetadata updater so the recruit's party / card /
 * setup-config additions reconcile against metadata committed during the (multi-second) recruit-card
 * LLM window, rather than the pre-LLM snapshot. Re-reading gamePartyCharacterIds / gameCharacterCards /
 * gameSetupConfig from `current` keeps a concurrent /party/recruit or /party/remove on the same chat
 * from being reverted on the blob-level metadata write (#2627, residual concurrency facet of #2613).
 */
export function mergeRecruitIntoGameMetadata(input: MergeRecruitInput): MergeRecruitResult {
  const {
    current,
    recruitId,
    recruitName,
    nextCard,
    existingCardIndex,
    fallbackSetupConfig,
    chatCharacterIds,
    npcToTrack,
  } = input;

  const freshSetupConfig = (current.gameSetupConfig as GameSetupConfig | null) ?? fallbackSetupConfig;
  const freshCards = (current.gameCharacterCards as Array<Record<string, unknown>>) ?? [];
  const freshPartyIds = getStoredPartyCharacterIds(current, freshSetupConfig, chatCharacterIds);
  const freshNpcs = Array.isArray(current.gameNpcs) ? (current.gameNpcs as GameNpc[]) : [];

  const alreadyInFreshParty = freshPartyIds.includes(recruitId);
  const mergedPartyIds = alreadyInFreshParty ? freshPartyIds : [...freshPartyIds, recruitId];

  const freshExistingCardIndex = findExistingGameCharacterCardIndex(freshCards, recruitName);
  const mergedCards = [...freshCards];
  // Only write a card when this request actually generated/built one (existingCardIndex < 0). On the
  // reuse path (existingCardIndex >= 0, no LLM call) we never touch gameCharacterCards: if the fresh
  // array still has the card we keep it as-is (don't clobber a concurrent edit), and if it no longer
  // matches recruitName (a concurrent rename/remove) we do not resurrect the stale snapshot copy — that
  // would duplicate or revive a card while the handler reports cardCreated: false.
  if (existingCardIndex < 0) {
    if (freshExistingCardIndex >= 0) {
      mergedCards[freshExistingCardIndex] = nextCard;
    } else {
      mergedCards.push(nextCard);
    }
  }

  const patch: MergeRecruitResult["patch"] & { gameNpcs?: GameNpc[] } = {
    gameSetupConfig: syncSetupConfigPartyIds(freshSetupConfig, mergedPartyIds),
    gamePartyCharacterIds: mergedPartyIds,
    gameCharacterCards: mergedCards,
  };
  if (
    npcToTrack &&
    !freshNpcs.some(
      (npc) =>
        normalizeCharacterLookupName(npc.name) === normalizeCharacterLookupName(npcToTrack.name) ||
        buildPartyNpcId(npc.name) === buildPartyNpcId(npcToTrack.name),
    )
  ) {
    patch.gameNpcs = [...freshNpcs, npcToTrack];
  }

  return {
    patch: {
      ...patch,
    },
    mergedChatCharacterIds: mergedPartyIds.filter((id) => !isPartyNpcId(id)),
    added: !alreadyInFreshParty,
  };
}

export interface RemoveMemberInput {
  /** Fresh metadata read inside the patchMetadata queue (the queue-serialized current snapshot). */
  current: Record<string, unknown>;
  /** The resolved party id (library id or `npc:<slug>`) to drop from the party. */
  removedId: string;
  /** Setup-config from the request-time snapshot; used only when `current` carries none. */
  fallbackSetupConfig: GameSetupConfig;
  /** Chat `characterIds` column from the request; used only as a fallback party source. */
  chatCharacterIds: string[];
}

export interface RemoveMemberResult {
  patch: {
    gameSetupConfig: GameSetupConfig;
    gamePartyCharacterIds: string[];
  };
  /** Library-character (non-NPC) party ids to mirror onto the denormalized `characterIds` column. */
  mergedChatCharacterIds: string[];
}

/**
 * Drop a single party member from the freshest committed game metadata.
 *
 * Mirror of mergeRecruitIntoGameMetadata for the /party/remove handler: the prune is applied to the
 * fresh `current` party read inside the patchMetadata queue rather than the request-time snapshot, so a
 * concurrent /party/recruit (or another /party/remove) that committed first is not reverted by a stale
 * blob write. gameCharacterCards is intentionally left out of the patch — removing a member from the
 * party never deletes its card — so the fresh card array is preserved untouched (#2627, residual
 * concurrency facet of #2613).
 */
export function removeMemberFromGameMetadata(input: RemoveMemberInput): RemoveMemberResult {
  const { current, removedId, fallbackSetupConfig, chatCharacterIds } = input;

  const freshSetupConfig = (current.gameSetupConfig as GameSetupConfig | null) ?? fallbackSetupConfig;
  const freshPartyIds = getStoredPartyCharacterIds(current, freshSetupConfig, chatCharacterIds);
  const mergedPartyIds = freshPartyIds.filter((id) => id !== removedId);

  return {
    patch: {
      gameSetupConfig: syncSetupConfigPartyIds(freshSetupConfig, mergedPartyIds),
      gamePartyCharacterIds: mergedPartyIds,
    },
    mergedChatCharacterIds: mergedPartyIds.filter((id) => !isPartyNpcId(id)),
  };
}

export function findGameNpcByName(npcs: GameNpc[], requestedName: string): GameNpc | null {
  const requestedLookup = normalizeCharacterLookupName(requestedName);
  let matches = npcs.filter((npc) => normalizeCharacterLookupName(npc.name) === requestedLookup);
  if (matches.length === 0) {
    // Whole words only: an NPC named Sam is not the game's Samantha (#7324).
    matches = npcs.filter((npc) => characterNamesLikelyMatch(npc.name, requestedName));
  }
  return matches.length === 1 ? matches[0]! : null;
}

/**
 * A copy of a party member joins the party (5e's Simulacrum): a game character of the new name whose
 * card is the member's, with the member's sheet in a game on a ruleset, fresh but for `condition`, a
 * condition of that ruleset it holds from the start. Nothing is generated: the copy is the member.
 */
export async function recruitPartyCopy(args: {
  chats: ReturnType<typeof createChatsStorage>;
  stateStore: ReturnType<typeof createGameStateStorage>;
  chat: NonNullable<StoredChatRecord>;
  meta: Record<string, unknown>;
  setupConfig: GameSetupConfig;
  chatCharacterIds: string[];
  currentPartyIds: string[];
  requestedName: string;
  trackedNpc: GameNpc | null;
  copyOf: string;
  condition: string | undefined;
}) {
  const { chats, stateStore, chat, meta, setupConfig, chatCharacterIds, currentPartyIds, requestedName } = args;
  const currentCards = (meta.gameCharacterCards as Array<Record<string, unknown>>) ?? [];
  const sourceIndex = findExistingGameCharacterCardIndex(currentCards, args.copyOf);
  const pinned = meta.gameRuleset != null ? resolveGameRuleset(meta, await loadRulesetRegistry()) : null;
  const definition = pinned?.status === "ok" ? pinned.definition : null;
  // Naming no party member, a creature of the ruleset's bestiaries: a beast or a stranger copied, who
  // fights as that creature.
  let creature: { catalogId: string; entryId: string; label: string } | null = null;
  if (sourceIndex < 0 && definition && pinned?.status === "ok") {
    const bestiary: RulesetCatalogEntriesById = {};
    for (const catalog of definition.catalogs ?? []) {
      if (catalog.holds !== "creatures") continue;
      const read = await loadRulesetCatalogEntries(pinned.packageId, definition, catalog).catch(() => null);
      if (read?.ok) bestiary[catalog.id] = read.entries;
    }
    const found = findRulesetCreature(bestiary, args.copyOf);
    if (found) creature = { catalogId: found.catalogId, entryId: found.entry.id, label: found.entry.label };
  }
  if (sourceIndex < 0 && !creature) throw new Error(`No party member or creature named "${args.copyOf}" to copy.`);
  const source: Record<string, unknown> = creature
    ? { name: creature.label, rulesetCreature: { catalogId: creature.catalogId, entryId: creature.entryId } }
    : currentCards[sourceIndex]!;
  const condition = args.condition;
  if (condition && !definition?.sheet.live.conditions.some((one) => one.id === condition)) {
    throw new Error(`The game's ruleset has no condition "${condition}".`);
  }
  const npc = args.trackedNpc ?? buildFallbackTrackedGameNpc(requestedName);
  const recruitId = buildPartyNpcId(npc.name);
  // Its own card by its exact name only: "Lia's Simulacrum" is never Lia.
  const exactCardIndex = (cards: Array<Record<string, unknown>>) =>
    cards.findIndex(
      (card) =>
        typeof card.name === "string" &&
        normalizeCharacterLookupName(card.name) === normalizeCharacterLookupName(npc.name),
    );
  const existingCardIndex = exactCardIndex(currentCards);
  if (currentPartyIds.includes(recruitId) && existingCardIndex >= 0) {
    return { sessionChat: chat, added: false, characterName: npc.name, cardCreated: false };
  }
  const sourceName = typeof source.name === "string" ? source.name.trim() : args.copyOf;
  const sheet = source.rulesetSheet as RulesetSheetEnvelope | undefined;
  const nextCard: Record<string, unknown> = {
    ...structuredClone(source),
    name: npc.name,
    shortDescription: `${npc.name}, a copy of ${sourceName}.`,
    ...(sheet ? { rulesetSheet: { v: sheet.v, build: structuredClone(sheet.build) } } : {}),
  };
  let added = false;
  const updatedSession = await chats.patchMetadataWithCharacterIds(chat.id, (current) => {
    const merged = mergeRecruitIntoGameMetadata({
      current,
      recruitId,
      recruitName: npc.name,
      nextCard,
      existingCardIndex,
      fallbackSetupConfig: setupConfig,
      chatCharacterIds,
      npcToTrack: args.trackedNpc ? null : npc,
    });
    // Written over its own card, if it has one, and never over the member's.
    const freshCards = (current.gameCharacterCards as Array<Record<string, unknown>>) ?? [];
    const own = exactCardIndex(freshCards);
    merged.patch.gameCharacterCards = own >= 0 ? freshCards : [...freshCards, nextCard];
    added = merged.added;
    return { metadata: merged.patch, characterIds: merged.mergedChatCharacterIds };
  });
  if (!updatedSession) throw new Error("Failed to update game session");
  // Fresh, but for what it holds from the start.
  if (definition && (sheet || creature)) {
    const key = normalizeCharacterLookupName(npc.name);
    const held = !condition
      ? null
      : sheet
        ? applyRulesetSheetOp(definition, sheet.build, {}, { op: "condition", condition, active: true })
        : { ok: true as const, live: { conditions: [condition] } };
    await withChatMetadataPatchQueue(chat.id, async () => {
      const visibleAnchor = resolveVisibleGameStateAnchor(await chats.listMessages(chat.id));
      const row = await stateStore.getForGeneration(chat.id, { preferLatestVisible: true, visibleAnchor });
      if (!row) return;
      const stored: RulesetLiveStates = parseStoredRulesetLive(row.rulesetLive) ?? {};
      const next: RulesetLiveStates = { ...stored, [key]: held?.ok ? held.live : {} };
      (visibleAnchor
        ? await stateStore.updateByMessage(visibleAnchor.messageId, visibleAnchor.swipeIndex, chat.id, {
            rulesetLive: next,
          })
        : null) ?? (await stateStore.updateLatest(chat.id, { rulesetLive: next }));
    });
  }
  return { sessionChat: updatedSession, added, characterName: npc.name, cardCreated: existingCardIndex < 0 };
}

export function buildFallbackTrackedGameNpc(name: string): GameNpc {
  return {
    id: buildGameNpcId(name),
    name,
    emoji: "👤",
    description: `${name} is a mid-session NPC the party has recruited.`,
    descriptionSource: "user",
    gender: null,
    pronouns: null,
    location: "",
    reputation: 25,
    notes: ["Recruited into the party before a full NPC profile existed."],
    avatarUrl: null,
  };
}

export function buildNpcPartyCard(
  npc: Pick<GameNpc, "name" | "description" | "location" | "notes">,
): Record<string, unknown> {
  return buildFallbackGameCharacterCard(
    {
      description: npc.description || `${npc.name} joins the party.`,
      backstory: npc.notes?.length ? npc.notes.join("\n") : "",
      appearance: npc.location ? `Last known location: ${npc.location}` : "",
    },
    npc.name,
  );
}

export function buildRecruitCharacterSourceCard(characterData: Record<string, any>): string {
  const lines = [`Name: ${String(characterData.name || "Unknown")}`];
  if (typeof characterData.description === "string" && characterData.description.trim()) {
    lines.push(`Description: ${characterData.description.trim()}`);
  }
  if (typeof characterData.personality === "string" && characterData.personality.trim()) {
    lines.push(`Personality: ${characterData.personality.trim()}`);
  }
  if (typeof characterData.scenario === "string" && characterData.scenario.trim()) {
    lines.push(`Scenario: ${characterData.scenario.trim()}`);
  }
  const backstory =
    typeof characterData.extensions?.backstory === "string" && characterData.extensions.backstory.trim()
      ? characterData.extensions.backstory.trim()
      : typeof characterData.backstory === "string" && characterData.backstory.trim()
        ? characterData.backstory.trim()
        : "";
  const appearance =
    typeof characterData.extensions?.appearance === "string" && characterData.extensions.appearance.trim()
      ? characterData.extensions.appearance.trim()
      : typeof characterData.appearance === "string" && characterData.appearance.trim()
        ? characterData.appearance.trim()
        : "";
  if (backstory) lines.push(`Backstory: ${backstory}`);
  if (appearance) lines.push(`Appearance: ${appearance}`);
  return lines.join("\n");
}

export function buildNpcRecruitCharacterSourceCard(
  npc: Pick<GameNpc, "name" | "description" | "location" | "notes">,
): string {
  return buildRecruitCharacterSourceCard({
    name: npc.name,
    description: npc.description || `${npc.name} joins the party.`,
    backstory: npc.notes?.length ? npc.notes.join("\n") : "",
    appearance: npc.location ? `Last known location: ${npc.location}` : "",
  });
}

export function extractRecruitCharacterRpgStats(characterData: Record<string, any>) {
  const rpgStats = characterData.extensions?.rpgStats as RPGStatsConfig | undefined;
  if (!rpgStats?.enabled || !Array.isArray(rpgStats.attributes) || !rpgStats.hp) return undefined;

  return {
    attributes: rpgStats.attributes
      .map((attribute: Record<string, unknown>) => ({
        name: typeof attribute.name === "string" ? attribute.name.trim() : "",
        value: Number(attribute.value) || 0,
      }))
      .filter((attribute: { name: string; value: number }) => attribute.name),
    hp: {
      value: Math.max(0, Number(rpgStats.hp.max) || 0),
      max: Math.max(1, Number(rpgStats.hp.max) || 1),
    },
    pools: normalizeRpgStatPools(rpgStats),
  };
}

export function normalizeGeneratedGameCharacterCard(raw: Record<string, unknown>, fallbackName: string) {
  const normalizeStringArray = (value: unknown) =>
    Array.isArray(value) ? value.map((entry) => String(entry).trim()).filter(Boolean) : [];

  const extraEntries =
    raw.extra && typeof raw.extra === "object" && !Array.isArray(raw.extra)
      ? Object.fromEntries(
          Object.entries(raw.extra as Record<string, unknown>)
            .map(([key, value]) => [key.trim(), String(value).trim()] as const)
            .filter(([key, value]) => key && value),
        )
      : {};

  return {
    name: typeof raw.name === "string" && raw.name.trim() ? raw.name.trim() : fallbackName,
    shortDescription: typeof raw.shortDescription === "string" ? raw.shortDescription.trim() : "",
    class: typeof raw.class === "string" ? raw.class.trim() : "",
    abilities: normalizeStringArray(raw.abilities),
    strengths: normalizeStringArray(raw.strengths),
    weaknesses: normalizeStringArray(raw.weaknesses),
    extra: extraEntries,
  };
}

export function hasGeneratedGameCharacterCardContent(
  card: ReturnType<typeof normalizeGeneratedGameCharacterCard>,
): boolean {
  return (
    !!card.shortDescription ||
    !!card.class ||
    card.abilities.length > 0 ||
    card.strengths.length > 0 ||
    card.weaknesses.length > 0 ||
    Object.keys(card.extra).length > 0
  );
}

export function applyGeneratedGameCharacterCards(
  currentCards: Array<Record<string, unknown>>,
  rawCards: unknown,
): { cards: Array<Record<string, unknown>>; updatedCount: number } {
  if (currentCards.length === 0 || !Array.isArray(rawCards)) {
    return { cards: currentCards, updatedCount: 0 };
  }

  const generatedCardsByName = new Map<string, Record<string, unknown>>();
  for (const card of rawCards) {
    if (!card || typeof card !== "object" || Array.isArray(card)) continue;
    const name = (card as Record<string, unknown>).name;
    if (typeof name !== "string" || !name.trim()) continue;
    generatedCardsByName.set(normalizeCharacterLookupName(name), card as Record<string, unknown>);
  }

  if (generatedCardsByName.size === 0) {
    return { cards: currentCards, updatedCount: 0 };
  }

  let updatedCount = 0;
  const cards = currentCards.map((existingCard) => {
    const existingName = typeof existingCard.name === "string" ? existingCard.name.trim() : "";
    if (!existingName) return existingCard;

    const generatedCard = generatedCardsByName.get(normalizeCharacterLookupName(existingName));
    if (!generatedCard) return existingCard;

    updatedCount += 1;
    const normalizedCard = normalizeGeneratedGameCharacterCard(generatedCard, existingName);
    // The generated card is rebuilt from an allow-list. What the model never writes and the game
    // owns rides along: the RPG stats, this game's copy of the ruleset sheet, the Classic progression
    // (class levels, gear, tamed beasts) and the multiplayer seat the card belongs to.
    // Its temperament changes only where the model says the story changed it, and the one it started
    // the game with never does.
    return withCardTemperament(
      {
        ...normalizedCard,
        // An MRPG character's class is the one they fight as, which only the game changes: the story may not rename it at a session's end.
        ...(existingCard.marinara && typeof existingCard.class === "string" ? { class: existingCard.class } : {}),
        ...(existingCard.rpgStats ? { rpgStats: existingCard.rpgStats } : {}),
        ...(existingCard.rulesetSheet ? { rulesetSheet: existingCard.rulesetSheet } : {}),
        ...(existingCard.marinara ? { marinara: existingCard.marinara } : {}),
        ...(existingCard.multiplayerParticipantId
          ? { multiplayerParticipantId: existingCard.multiplayerParticipantId }
          : {}),
      },
      generatedCard.temperament,
      existingCard,
    );
  });

  return { cards, updatedCount };
}

/**
 * A session's conclusion is written from the cards read before its (long) model call. What a fight, a
 * class switch or the Legacy upgrade wrote onto a card meanwhile is the game's own, so each card keeps
 * the Classic progression the fresh metadata holds for it.
 */
export function keepFreshGameOwnedCardFields(
  next: Array<Record<string, unknown>>,
  fresh: unknown,
): Array<Record<string, unknown>> {
  const freshCards = Array.isArray(fresh) ? (fresh as Array<Record<string, unknown>>) : [];
  const byName = new Map(
    freshCards.flatMap((card) =>
      typeof card.name === "string" && card.name.trim()
        ? [[normalizeCharacterLookupName(card.name), card] as const]
        : [],
    ),
  );
  return next.map((card) => {
    const was = typeof card.name === "string" ? byName.get(normalizeCharacterLookupName(card.name)) : undefined;
    return was?.marinara ? { ...card, marinara: was.marinara } : card;
  });
}

/** The setup a conclusion writes back, keeping the Classic switches the fresh metadata holds (the Legacy
 *  upgrade may have turned them on while the conclusion was being written). */
export function keepFreshClassicSetup<T extends object>(setup: T, freshMeta: Record<string, unknown>): T {
  const fresh = (freshMeta.gameSetupConfig ?? null) as { marinaraClasses?: unknown; permadeath?: unknown } | null;
  if (fresh?.marinaraClasses !== true) return setup;
  return {
    ...setup,
    marinaraClasses: true,
    ...(fresh.permadeath !== undefined ? { permadeath: fresh.permadeath } : {}),
  };
}

/**
 * The party's cards as a prompt shows them: everything the model may read or write back, without this
 * game's copy of the ruleset sheet. The sheet is the game's own (the model never writes it, and a card
 * written back keeps it), and the Game Master reads the sheets in their own block, so a whole sheet
 * here only spends the context window.
 */
export function gameCardsForPrompt(cards: Array<Record<string, unknown>>): Array<Record<string, unknown>> {
  return cards.map(({ rulesetSheet: _sheet, ...card }) => card);
}

function buildGameNpcId(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  return slug || crypto.randomUUID();
}
