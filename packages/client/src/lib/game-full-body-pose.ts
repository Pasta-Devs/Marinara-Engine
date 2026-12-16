import { characterNamesMatch, findNamedEntry, normalizeCharacterLookupName } from "@marinara-engine/shared";
import { resolveSpriteExpression } from "./sprite-expression-match";

type FullBodySpriteLike = {
  expression: string;
};

type NamedCard = { id: string; name: string };

function normalizePoseToken(value?: string | null): string {
  return (
    value
      ?.trim()
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "") ?? ""
  );
}

function listAvailableFullBodyPoses(sprites?: readonly FullBodySpriteLike[] | null): Set<string> {
  const poses = new Set<string>();
  for (const sprite of sprites ?? []) {
    const normalized = normalizePoseToken(sprite.expression);
    if (!normalized.startsWith("full_")) continue;
    const pose = normalized.slice(5);
    if (pose) poses.add(pose);
  }
  return poses;
}

function pickFirstAvailable(
  availablePoses: Set<string>,
  ...candidates: Array<string | null | undefined>
): string | undefined {
  for (const candidate of candidates) {
    const normalized = normalizePoseToken(candidate);
    if (normalized && availablePoses.has(normalized)) return normalized;
  }
  if (availablePoses.has("idle")) return "idle";
  if (availablePoses.has("battle_stance")) return "battle_stance";
  const first = availablePoses.values().next();
  return first.done ? undefined : first.value;
}

function resolveAvailablePose(availablePoses: Set<string>, expression?: string | null): string | undefined {
  const match = resolveSpriteExpression(
    [...availablePoses].map((pose) => ({ expression: pose })),
    expression,
  );
  return match?.expression;
}

export function resolveDialogueFullBodyPose(
  expression?: string | null,
  sprites?: readonly FullBodySpriteLike[] | null,
): string | undefined {
  const availablePoses = listAvailableFullBodyPoses(sprites);
  if (availablePoses.size === 0) return undefined;

  const normalizedExpression = normalizePoseToken(expression);
  if (normalizedExpression && availablePoses.has(normalizedExpression)) {
    return normalizedExpression;
  }
  if (normalizedExpression === "thinking") {
    return pickFirstAvailable(availablePoses, "thinking", "idle");
  }
  if (normalizedExpression === "laughing") {
    return pickFirstAvailable(availablePoses, "cheer", "idle");
  }

  return (
    (normalizedExpression ? resolveAvailablePose(availablePoses, normalizedExpression) : undefined) ??
    pickFirstAvailable(availablePoses, "idle")
  );
}

export function resolveCombatFullBodyPose(
  suggestedPose?: string | null,
  sprites?: readonly FullBodySpriteLike[] | null,
): string | undefined {
  const availablePoses = listAvailableFullBodyPoses(sprites);
  if (availablePoses.size === 0) return undefined;

  const normalizedPose = normalizePoseToken(suggestedPose);
  switch (normalizedPose) {
    case "attack":
      return pickFirstAvailable(availablePoses, "attack", "battle_stance", "idle");
    case "defend":
      return pickFirstAvailable(availablePoses, "defend", "battle_stance", "idle");
    case "casting":
      return pickFirstAvailable(availablePoses, "casting", "battle_stance", "idle");
    case "hurt":
      return pickFirstAvailable(availablePoses, "hurt", "battle_stance", "idle");
    case "victory":
      return pickFirstAvailable(availablePoses, "victory", "cheer", "battle_stance", "idle");
    default:
      return (
        (normalizedPose ? resolveAvailablePose(availablePoses, normalizedPose) : undefined) ??
        pickFirstAvailable(availablePoses, "battle_stance", "idle")
      );
  }
}

/**
 * The character cards tracked NPCs are linked to: an NPC named exactly as one card, the match a recruit uses to
 * bring that card into the party. A name two cards share, or one the player or the game's own characters already
 * answer to, links none.
 */
export function linkNpcsToCards<T extends NamedCard>(
  npcNames: readonly string[],
  cards: readonly T[],
  takenNames: readonly string[],
): T[] {
  const cardsByName = new Map<string, T[]>();
  for (const card of cards) {
    const key = normalizeCharacterLookupName(card.name);
    if (key) cardsByName.set(key, [...(cardsByName.get(key) ?? []), card]);
  }
  const linked = new Map<string, T>();
  for (const npcName of npcNames) {
    const matches = cardsByName.get(normalizeCharacterLookupName(npcName));
    if (matches?.length !== 1 || takenNames.some((name) => name && characterNamesMatch(name, npcName))) continue;
    linked.set(matches[0]!.id, matches[0]!);
  }
  return [...linked.values()];
}

/**
 * The card whose full-body sprite shows for whoever speaks or fights, and the `full_` pose to show: the card named
 * like them, an exact name before a variant. None when that card has no full-body sprite.
 */
export function resolveFullBodySprite(
  target: { mode: "dialogue" | "combat"; name: string; token: string | null },
  cards: readonly (NamedCard & { sprites?: readonly FullBodySpriteLike[] | null })[],
): { characterId: string; pose: string } | null {
  const card = findNamedEntry(cards, target.name, (entry) => entry.name);
  if (!card) return null;
  const pose =
    target.mode === "combat"
      ? resolveCombatFullBodyPose(target.token, card.sprites)
      : resolveDialogueFullBodyPose(target.token, card.sprites);
  return pose ? { characterId: card.id, pose: `full_${pose}` } : null;
}
