// Game: NPC Reputation Math Service
//
// Deterministic reputation adjustments from tagged
// player actions. No LLM needed for the math.

import {
  normalizeCharacterLookupName,
  readReputationImpact,
  type GameNpc,
  type ReputationImpact,
} from "@marinara-engine/shared";

/** Action tags and their default reputation modifiers. */
const ACTION_MODIFIERS: Record<string, number> = {
  // Positive
  helped: 15,
  rescued: 25,
  gifted: 10,
  complimented: 5,
  defended: 20,
  traded_fair: 8,
  healed: 12,
  freed: 20,
  allied: 30,

  // Negative
  threatened: -20,
  attacked: -30,
  robbed: -25,
  insulted: -10,
  lied: -15,
  betrayed: -40,
  ignored: -5,
  deceived: -15,
  killed_ally: -50,

  // Neutral/Contextual
  questioned: 0,
  met: 3,
  traded: 5,
  intimidated: -10,
  persuaded: 2,
  bribed: -3,
};

/** Points for each impact a tag or the Scene Analyzer picks. */
const IMPACT_MODIFIERS: Record<ReputationImpact, number> = {
  slight_up: 3,
  moderate_up: 8,
  major_up: 18,
  slight_down: -3,
  moderate_down: -8,
  major_down: -18,
};

/** The largest change one given number may make. */
const MAX_CUSTOM_MODIFIER = 30;

/** A reputation change as tags, the Scene Analyzer and the route give it. */
export interface ReputationChangeInput {
  /** An older action word ("helped"), or a note on what happened. */
  action?: string;
  /** One of REPUTATION_IMPACTS. */
  impact?: string;
  /** Why the stance moved. */
  reason?: string;
  modifier?: number;
}

/** The points a change is worth: a given number (clamped), else its impact, else a known action word in any case or
 *  spacing ("Traded Fair"). Anything else is worth nothing. */
export function resolveReputationModifier(change: ReputationChangeInput): number {
  if (typeof change.modifier === "number" && Number.isFinite(change.modifier)) {
    return Math.round(Math.max(-MAX_CUSTOM_MODIFIER, Math.min(MAX_CUSTOM_MODIFIER, change.modifier)));
  }
  const impact = readReputationImpact(change.impact);
  if (impact) return IMPACT_MODIFIERS[impact];
  const key = (change.action ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  return Object.hasOwn(ACTION_MODIFIERS, key) ? ACTION_MODIFIERS[key]! : 0;
}

export type ReputationTier = "devoted" | "allied" | "friendly" | "neutral" | "unfriendly" | "hostile" | "enemy";

export function getReputationTier(reputation: number): ReputationTier {
  if (reputation >= 80) return "devoted";
  if (reputation >= 50) return "allied";
  if (reputation >= 20) return "friendly";
  if (reputation >= -20) return "neutral";
  if (reputation >= -50) return "unfriendly";
  if (reputation >= -80) return "hostile";
  return "enemy";
}

// Relationship milestones

export interface RelationshipMilestone {
  npcName: string;
  previousTier: ReputationTier;
  newTier: ReputationTier;
  direction: "improved" | "worsened";
  /** Flavour text for the milestone event. */
  description: string;
}

const MILESTONE_DESCRIPTIONS: Record<ReputationTier, { up: string; down: string }> = {
  devoted: {
    up: "has pledged unwavering loyalty to the party",
    down: "no longer holds unconditional devotion",
  },
  allied: {
    up: "considers the party trusted allies",
    down: "is reconsidering the alliance",
  },
  friendly: {
    up: "has warmed up and views the party favorably",
    down: "is growing distant from the party",
  },
  neutral: {
    up: "has cooled down and returned to a neutral stance",
    down: "has become indifferent towards the party",
  },
  unfriendly: {
    up: "is slightly less hostile but still wary",
    down: "is clearly displeased with the party",
  },
  hostile: {
    up: "is somewhat less hostile, though still dangerous",
    down: "now views the party with open hostility",
  },
  enemy: {
    up: "is still hostile but no longer sworn to destroy the party",
    down: "has declared themselves an enemy of the party",
  },
};

/** Check if a reputation change crosses a tier boundary and return the milestone. */
function detectMilestone(npcName: string, oldReputation: number, newReputation: number): RelationshipMilestone | null {
  const oldTier = getReputationTier(oldReputation);
  const newTier = getReputationTier(newReputation);
  if (oldTier === newTier) return null;

  const direction = newReputation > oldReputation ? "improved" : "worsened";
  const desc = MILESTONE_DESCRIPTIONS[newTier];
  return {
    npcName,
    previousTier: oldTier,
    newTier,
    direction,
    description: `${npcName} ${direction === "improved" ? desc.up : desc.down}`,
  };
}

export function applyReputationChange(
  npc: GameNpc,
  change: string | ReputationChangeInput,
  customModifier?: number,
  options: { noteNoChange?: boolean } = {},
): { npc: GameNpc; change: number; newTier: ReputationTier; milestone: RelationshipMilestone | null } {
  const input: ReputationChangeInput =
    typeof change === "string" ? { action: change, modifier: customModifier } : { ...change };
  if (input.modifier === undefined && customModifier !== undefined) input.modifier = customModifier;
  const modifier = resolveReputationModifier(input);
  const oldReputation = npc.reputation;
  const newReputation = Math.max(-100, Math.min(100, oldReputation + modifier));
  const newTier = getReputationTier(newReputation);
  const milestone = detectMilestone(npc.name, oldReputation, newReputation);

  // A change worth nothing leaves no "+0" line, unless the caller needs one (a person just met).
  const label = (input.reason || input.action || "").trim();
  const noted = modifier !== 0 || options.noteNoChange;
  const updated: GameNpc = {
    ...npc,
    reputation: newReputation,
    notes: noted
      ? [
          ...npc.notes,
          `[${modifier >= 0 ? "+" : ""}${modifier} → ${newReputation} (${newTier})]${label ? ` ${label}` : ""}`,
          ...(milestone ? [`🏛️ Milestone: ${milestone.description}`] : []),
        ]
      : npc.notes,
  };

  return { npc: updated, change: modifier, newTier, milestone };
}

/** A tag's value that reads as a person's name, not an id ("p5-1", "npc:bram", "elder-bram"). */
function readsAsName(value: string): boolean {
  const name = value.trim();
  return (
    name.length > 0 &&
    name.length <= 80 &&
    !/[\d_:/]/.test(name) &&
    !/^[a-z]+(?:-[a-z]+)+$/.test(name) &&
    !!normalizeCharacterLookupName(name)
  );
}

/** Two normalized names where one holds the other as whole words, three letters or more. */
function namesShareWords(left: string, right: string): boolean {
  const holds = (outer: string, inner: string) => inner.length >= 3 && ` ${outer} `.includes(` ${inner} `);
  return !!left && !!right && (left === right || holds(left, right) || holds(right, left));
}

/** The one tracked NPC a name means: exactly, else the only one whose name holds it as whole words ("Bram" is
 *  "Elder Bram", "Гилберт" is "Старый Гилберт", and "Sam" is never "Samantha"). */
function findNpcByName(npcs: Iterable<GameNpc>, requested: string): GameNpc | "ambiguous" | undefined {
  const wanted = normalizeCharacterLookupName(requested);
  if (!wanted) return undefined;
  const all = [...npcs];
  const exact = all.find((npc) => normalizeCharacterLookupName(npc.name ?? "") === wanted);
  if (exact) return exact;
  const partial = all.filter((npc) => namesShareWords(normalizeCharacterLookupName(npc.name ?? ""), wanted));
  return partial.length > 1 ? "ambiguous" : partial[0];
}

/** The party's names in a game's metadata: a reputation tag about one of them adds no NPC. */
export function gamePartyNames(meta: Record<string, unknown>): string[] {
  const cards = Array.isArray(meta.gameCharacterCards) ? (meta.gameCharacterCards as Array<{ name?: unknown }>) : [];
  return cards.map((card) => (typeof card?.name === "string" ? card.name : "")).filter(Boolean);
}

/** One log line for the tags that changed nobody, so a dropped tag is not silent. */
export function describeSkippedReputation(skipped: ReturnType<typeof processReputationActions>["skipped"]): string {
  return skipped.map((entry) => `"${entry.npc}" (${entry.action}): ${entry.reason}`).join("; ");
}

export type ReputationAction = { npcId: string; npcName?: string } & ReputationChangeInput;

/** Batch-apply reputation changes to multiple NPCs from an actions list. A named NPC the game does not track yet
 *  is added to it, as the Journal promises (#11785); `excludedNames` (the party) never are. What is left out is
 *  returned in `skipped`, for the caller to log. */
export function processReputationActions(
  npcs: GameNpc[],
  actions: ReputationAction[],
  options: { excludedNames?: string[] } = {},
): {
  npcs: GameNpc[];
  changes: Array<{ npcId: string; npcName: string; action: string; change: number; newTier: ReputationTier }>;
  milestones: RelationshipMilestone[];
  added: string[];
  skipped: Array<{ npc: string; action: string; reason: "party" | "not-a-name" | "ambiguous" }>;
} {
  const npcMap = new Map(npcs.map((n) => [n.id, { ...n }]));
  const changes: Array<{ npcId: string; npcName: string; action: string; change: number; newTier: ReputationTier }> =
    [];
  const milestones: RelationshipMilestone[] = [];
  const added: string[] = [];
  const skipped: Array<{ npc: string; action: string; reason: "party" | "not-a-name" | "ambiguous" }> = [];
  const excluded = new Set((options.excludedNames ?? []).map(normalizeCharacterLookupName).filter(Boolean));

  for (const entry of actions) {
    const { npcId, npcName } = entry;
    const action = (entry.action || entry.reason || entry.impact || "").trim();
    // Support ID-based, world-id-based (a person the game's world drew) and name-based lookup
    const found =
      npcMap.get(npcId) ??
      [...npcMap.values()].find((n) => n.worldId === npcId) ??
      findNpcByName(npcMap.values(), npcName || npcId);
    if (found === "ambiguous") {
      skipped.push({ npc: (npcName || npcId).trim(), action, reason: "ambiguous" });
      continue;
    }
    let npc = found;
    let isNew = false;
    if (!npc) {
      const name = (npcName || npcId).trim();
      const key = normalizeCharacterLookupName(name);
      if ([...excluded].some((partyName) => namesShareWords(partyName, key))) {
        skipped.push({ npc: name, action, reason: "party" });
        continue;
      }
      if (!readsAsName(name)) {
        skipped.push({ npc: name, action, reason: "not-a-name" });
        continue;
      }
      const slug = key.replace(/ /g, "-");
      let id = slug;
      for (let n = 2; npcMap.has(id); n++) id = `${slug}-${n}`;
      npc = {
        id,
        name,
        emoji: "👤",
        description: "",
        location: "",
        reputation: 0,
        notes: [],
      };
      npcMap.set(npc.id, npc);
      added.push(name);
      isNew = true;
    }

    // A person just met keeps a first note even when it moved nothing, so the Journal lists them (#11785).
    const result = applyReputationChange(npc, entry, undefined, { noteNoChange: isNew });
    npcMap.set(npc.id, result.npc);
    changes.push({
      npcId: npc.id,
      npcName: npc.name,
      action,
      change: result.change,
      newTier: result.newTier,
    });
    if (result.milestone) {
      milestones.push(result.milestone);
    }
  }

  return {
    npcs: Array.from(npcMap.values()),
    changes,
    milestones,
    added,
    skipped,
  };
}
