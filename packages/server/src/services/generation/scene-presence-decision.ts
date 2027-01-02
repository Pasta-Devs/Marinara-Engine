/**
 * Automated active characters for Merged Roleplay groups.
 *
 * In Merged mode every active card sits in the narrator's context, so a big cast either
 * bloats every prompt or needs the eye toggles flipped by hand. This keeps the active list
 * equal to who is in the scene, read either from the Decision model (one yes/no question per
 * character, asked before the reply, like Smart response order) or from the Character
 * Tracker's present characters (one turn late, but free).
 *
 * Everything here is pure.
 */
import { estimateTextTokens, normalizeTextForMatch, sliceTextToTokenBudget } from "@marinara-engine/shared";
import { buildDecisionState, type DecisionMessage } from "./agent-activation-questions.js";
import type { NoulQuestion } from "../decision/system-one.client.js";
import { parseTrackerCastCharacterId } from "../../routes/generate/generate-route-utils.js";

export interface ScenePresenceCandidate {
  id: string;
  name: string;
  /** Description or personality. */
  about?: string;
}

/** An attached card as the tracker may name it. */
export interface ScenePresenceIdentity {
  id: string;
  name: string;
  nameAliases: string[];
}

/** The same transcript Smart response order reads. */
export const SCENE_PRESENCE_TRANSCRIPT_DEPTH = 5;

/** The least transcript worth asking about; below this the question is not asked. */
const TRANSCRIPT_FLOOR_TOKENS = 256;

/**
 * The state every question is asked against: the recent transcript, the cast, and who the
 * Character Tracker last saw, which keeps presence steady between turns.
 *
 * Null when even the names leave too little room for the transcript in `maxStateTokens`;
 * the caller then skips the Decision model rather than send a state it cannot read.
 */
export function scenePresenceState(
  messages: DecisionMessage[],
  candidates: ScenePresenceCandidate[],
  lastTrackedPresent: string[],
  maxStateTokens: number,
): Record<string, unknown> | null {
  const stateFor = (transcriptBudget: number) =>
    buildDecisionState(messages, SCENE_PRESENCE_TRANSCRIPT_DEPTH, transcriptBudget);
  const transcriptTokens = estimateTextTokens(JSON.stringify(stateFor(Number.POSITIVE_INFINITY)));
  // Whole cards beside the whole transcript. A window too small for both gives the cards half of it, shared evenly,
  // so one long card cannot crowd the transcript out, and a big cast falls back to names alone.
  const aboutShare = Math.floor(maxStateTokens / 2 / Math.max(1, candidates.length));
  for (const aboutTokens of [Number.POSITIVE_INFINITY, aboutShare, 0]) {
    const roster = candidates.map((candidate) => ({
      name: candidate.name,
      ...(candidate.about && aboutTokens > 0 ? { about: sliceTextToTokenBudget(candidate.about, aboutTokens) } : {}),
    }));
    const extra = {
      candidates: roster,
      ...(lastTrackedPresent.length > 0 ? { last_tracked_present: lastTrackedPresent } : {}),
    };
    const transcriptBudget = maxStateTokens - estimateTextTokens(JSON.stringify(extra));
    const needed = aboutTokens === Number.POSITIVE_INFINITY ? transcriptTokens : 0;
    if (transcriptBudget < Math.max(TRANSCRIPT_FLOOR_TOKENS, needed)) continue;
    return { ...stateFor(transcriptBudget), ...extra };
  }
  return null;
}

/** One question per candidate, keyed by character id. */
export function scenePresenceQuestions(candidates: ScenePresenceCandidate[]): NoulQuestion[] {
  return candidates.map((candidate) => ({
    id: candidate.id,
    instructions: `${candidate.name} is physically present in the scene the next reply continues, or enters it in response to the latest message. Being mentioned, remembered or talked about while absent does not count.`,
  }));
}

/**
 * Ids the Decision model judged present, or null unless it answered for every candidate.
 * A missing answer (malformed, or timed out) is silence, not absence, so a partial set is
 * not used: it would turn off whoever went unanswered.
 */
export function presentFromDecision(
  answers: Map<string, number>,
  threshold: number,
  candidateIds: string[],
): string[] | null {
  if (candidateIds.length === 0 || !candidateIds.every((id) => answers.has(id))) return null;
  return candidateIds.filter((id) => answers.get(id)! >= threshold);
}

/**
 * Chat character ids in the Character Tracker's present characters, or null when it has no
 * list to read. An empty list is "no data", as the tracker merge treats it, not "nobody here".
 *
 * The tracker's merge gives a card's row the card id, active or not, but lists saved before it
 * did that for inactive cards, and rows it found ambiguous, can hold a card as an NPC under a
 * made-up id. Each entry is matched by its id, then a cast id's
 * card, then its name, then a card's name aliases; a name two cards share matches neither.
 *
 * A list naming no attached character is no data too: a scene of NPCs only looks the same as
 * ids and names it got wrong, and keeping the cast costs less than sending it away.
 */
export function presentFromTracker(presentCharacters: unknown, identities: ScenePresenceIdentity[]): string[] | null {
  if (!Array.isArray(presentCharacters) || presentCharacters.length === 0) return null;
  const idsByKey = new Map(identities.map((identity) => [identity.id.trim().toLowerCase(), identity.id]));
  const idsByName = uniqueKeys(identities.map((identity) => [identity.id, [identity.name]]));
  const idsByAlias = uniqueKeys(identities.map((identity) => [identity.id, identity.nameAliases]));

  const present = new Set<string>();
  for (const entry of presentCharacters) {
    if (!entry || typeof entry !== "object") continue;
    const { characterId, name } = entry as { characterId?: unknown; name?: unknown };
    const idKey = typeof characterId === "string" ? characterId.trim().toLowerCase() : "";
    const castCardId = parseTrackerCastCharacterId(characterId)?.cardId.toLowerCase();
    const nameKey = normalizeTextForMatch(name);
    const id =
      idsByKey.get(idKey) ??
      (castCardId ? idsByKey.get(castCardId) : undefined) ??
      idsByName.get(nameKey) ??
      idsByAlias.get(nameKey) ??
      idsByName.get(normalizeTextForMatch(characterId)) ??
      idsByAlias.get(normalizeTextForMatch(characterId));
    if (id) present.add(id);
  }
  return present.size > 0 ? [...present] : null;
}

/** Normalized names to card ids, leaving out any name more than one card answers to. */
function uniqueKeys(entries: Array<[id: string, names: string[]]>): Map<string, string> {
  const idsByKey = new Map<string, string>();
  const shared = new Set<string>();
  for (const [id, names] of entries) {
    for (const name of names) {
      const key = normalizeTextForMatch(name);
      if (!key) continue;
      if (idsByKey.has(key) && idsByKey.get(key) !== id) shared.add(key);
      else idsByKey.set(key, id);
    }
  }
  for (const key of shared) idsByKey.delete(key);
  return idsByKey;
}

/**
 * The new `inactiveCharacterIds`, or null to leave the chat as it is: nothing to read, no
 * change, or a choice that would leave nobody active.
 *
 * Pinned characters keep their current state. The narrator is always active.
 */
export function chooseSceneCharacters(args: {
  /** Every attached character, in roster order. */
  candidateIds: string[];
  /** Ids judged present, or null when no source answered. */
  presentIds: string[] | null;
  currentInactiveIds: string[];
  pinnedIds: string[];
  narratorId: string | null;
}): string[] | null {
  if (!args.presentIds) return null;
  const present = new Set(args.presentIds);
  const pinned = new Set(args.pinnedIds);
  const currentlyInactive = new Set(args.currentInactiveIds);
  const inactive = args.candidateIds.filter((id) => {
    if (id === args.narratorId) return false;
    if (pinned.has(id)) return currentlyInactive.has(id);
    return !present.has(id);
  });
  if (inactive.length === args.candidateIds.length) return null;
  const unchanged =
    inactive.length === args.candidateIds.filter((id) => currentlyInactive.has(id)).length &&
    inactive.every((id) => currentlyInactive.has(id));
  return unchanged ? null : inactive;
}
