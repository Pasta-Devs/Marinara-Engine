import {
  hasUsefulContainmentMatch,
  normalizeSpriteExpressionKey,
  resolveSpriteExpression,
  resolveSpriteFacet,
  type SpriteExpressionLike,
} from "../../lib/sprite-expression-match";
import { isSpriteTalkOrBlinkFrame } from "@marinara-engine/shared";
import { isFullBodySpriteExpression, type SpriteDisplayMode } from "./sprite-display-modes";

function withoutFullBodyPrefix(value: string) {
  return value.toLowerCase().replace(/^full_/u, "");
}

export function resolveSpriteDisplayExpression<T extends SpriteExpressionLike>(
  sprites: readonly T[] | undefined,
  expression: string,
  displayModes: readonly SpriteDisplayMode[],
): T | null {
  const portraits = displayModes.includes("expressions")
    ? (sprites ?? []).filter((sprite) => !isFullBodySpriteExpression(sprite.expression))
    : [];
  const bodies = displayModes.includes("full-body")
    ? (sprites ?? []).filter((sprite) => isFullBodySpriteExpression(sprite.expression))
    : [];
  const pools = [bodies, portraits];
  const lower = expression.toLowerCase();
  const exactHandle = [...bodies, ...portraits].find((sprite) => sprite.expression.toLowerCase() === lower);
  if (exactHandle) {
    const sharedBody = !isFullBodySpriteExpression(exactHandle.expression)
      ? bodies.find(
          (sprite) =>
            withoutFullBodyPrefix(sprite.expression) === lower &&
            withoutFullBodyPrefix(sprite.label ?? sprite.expression) ===
              (exactHandle.label ?? exactHandle.expression).toLowerCase(),
        )
      : undefined;
    // Unchanged shared names retain the Engine's full-body preference. A renamed
    // portrait's concrete handle must not be mistaken for the other family's label.
    return sharedBody ?? exactHandle;
  }
  const bodyHandle = bodies.find((sprite) => withoutFullBodyPrefix(sprite.expression) === lower);
  if (bodyHandle) return bodyHandle;
  const find = (predicate: (value: string) => boolean) => {
    for (const pool of pools) {
      const match = pool.find(
        (sprite) =>
          predicate(sprite.expression.toLowerCase()) || predicate((sprite.label ?? sprite.expression).toLowerCase()),
      );
      if (match) return match;
    }
    return null;
  };
  const exact = find((value) => value === lower || withoutFullBodyPrefix(value) === lower);
  if (exact) return exact;
  // One search over both families, bodies first, so the most specific facet wins and ties keep the body.
  const facet = resolveSpriteFacet([...bodies, ...portraits], expression);
  if (facet) return facet;
  const key = normalizeSpriteExpressionKey(expression);
  // A PNGTuber talk or blink frame (`neutral_white_talk`, by handle or label) never wins the name match over its face
  // (#10097); the semantic fallback below may still use one when no face fits at all, rather than an unrelated emotion.
  const isFrame = (value: string) =>
    isSpriteTalkOrBlinkFrame(withoutFullBodyPrefix(normalizeSpriteExpressionKey(value)));
  const contains = (value: string) => {
    const spriteKey = normalizeSpriteExpressionKey(value);
    return (
      hasUsefulContainmentMatch(key, spriteKey) || hasUsefulContainmentMatch(key, withoutFullBodyPrefix(spriteKey))
    );
  };
  for (const pool of pools) {
    const partial = pool.find((sprite) => {
      const label = sprite.label ?? sprite.expression;
      if (isFrame(sprite.expression) || isFrame(label)) return false;
      return contains(sprite.expression.toLowerCase()) || contains(label.toLowerCase());
    });
    if (partial) return partial;
  }
  for (const pool of pools) {
    const semantic = resolveSpriteExpression(pool, expression);
    if (semantic) return semantic;
  }
  return bodies[0] ?? portraits[0] ?? null;
}
