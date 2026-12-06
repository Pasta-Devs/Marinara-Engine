import { isGamePartyNpcId, TRACKER_NPC_ID_PREFIX, type PresentCharacter } from "@marinara-engine/shared";
import type { SpriteInfo } from "../../../hooks/use-characters";

export function isSpriteLookupCharacterId(characterId: string | null | undefined) {
  const id = characterId?.trim();
  // Hand-added rows, Game Mode party NPCs and NPCs the server named (#9541) have no card behind them: no sprites.
  return !!id && !id.startsWith("manual-") && !isGamePartyNpcId(id) && !id.startsWith(TRACKER_NPC_ID_PREFIX);
}

export function getSpriteExpressionForCharacter(
  expressions: Record<string, string>,
  character: PresentCharacter,
  spriteCharacterId: string | null,
) {
  if (spriteCharacterId && expressions[spriteCharacterId]) return expressions[spriteCharacterId];
  if (character.characterId && expressions[character.characterId]) return expressions[character.characterId];
  if (character.name && expressions[character.name]) return expressions[character.name];
  return undefined;
}

export function getCharacterExpressionHint(
  character: PresentCharacter,
  spriteExpression?: string | null,
  options?: { allowMood?: boolean; allowThoughts?: boolean },
) {
  if (spriteExpression?.trim()) return spriteExpression.trim();
  const mood = options?.allowMood === false ? null : character.mood;
  const thoughts = options?.allowThoughts === false ? null : character.thoughts;
  const text = [mood, thoughts].filter(Boolean).join(" ").toLowerCase();
  if (/\b(angry|furious|rage|snarl|seeth)\b/.test(text)) return "angry";
  if (/\b(sad|sorrow|cry|tears|weep|grief)\b/.test(text)) return "sad";
  if (/\b(happy|joy|laugh|smile|cheer|delight|giggl)\b/.test(text)) return "happy";
  if (/\b(surpris|shock|gasp|startle)\b/.test(text)) return "surprised";
  if (/\b(scared|afraid|fear|panic|trembl)\b/.test(text)) return "scared";
  if (/\b(blush|embarrass|fluster|shy)\b/.test(text)) return "embarrassed";
  if (/\b(think|ponder|wonder|consider|hmm)\b/.test(text)) return "thinking";
  if (/\b(worr|anxious|nervous|concern|dread)\b/.test(text)) return "worried";
  if (/\b(smirk|sly|teas|mischiev)\b/.test(text)) return "smirk";
  if (/\b(determin|resolv|steadfast)\b/.test(text)) return "determined";
  return "neutral";
}

export function resolveSpriteUrl(sprites: SpriteInfo[] | undefined, expression: string) {
  const spriteList = (sprites ?? []).filter((sprite) => !sprite.expression.toLowerCase().startsWith("full_"));
  if (spriteList.length === 0) return null;
  const exprLower = expression.toLowerCase();
  const exact =
    spriteList.find((sprite) => sprite.expression.toLowerCase() === exprLower) ??
    spriteList.find((sprite) => (sprite.label ?? sprite.expression).toLowerCase() === exprLower);
  if (exact) return exact.url;
  const partial = spriteList.find((sprite) => {
    const stored = (sprite.label ?? sprite.expression).trim().toLowerCase();
    return stored && (stored.includes(exprLower) || exprLower.includes(stored));
  });
  if (partial) return partial.url;
  const neutral = spriteList.find((sprite) => {
    const stored = (sprite.label ?? sprite.expression).toLowerCase();
    return stored === "neutral" || stored === "default" || stored === "idle";
  });
  return neutral?.url ?? spriteList[0]?.url ?? null;
}
