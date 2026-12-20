import type { AgentResult } from "@marinara-engine/shared";
import { logger } from "../../../lib/logger.js";
import type { AgentResultEffectDeps } from "./types.js";

type SavedExpression = { characterId: string; expression: string };

function isSavedExpression(entry: unknown): entry is SavedExpression {
  if (!entry || typeof entry !== "object") return false;
  const { characterId, expression } = entry as Record<string, unknown>;
  return typeof characterId === "string" && typeof expression === "string";
}

/**
 * Saves the Expression Engine's validated expressions so the sprites survive a page refresh and swipe switching.
 * Each route validates the entries first (that needs route state and must happen before the live SSE update) and
 * writes the validated list back into `result.data.expressions`; this only stores them.
 *
 * - The reply's swipe gets the characters' map and the owner list. An empty result still writes the owner list: it
 *   hides the sprites while their retained appearances stay.
 * - Earlier Individual replies of the turn get their own character's expression, marked as part of a turn (#7712).
 * - The persona's expression goes to the user message, not the reply.
 */
export async function applySpriteExpressionsResult(result: AgentResult, deps: AgentResultEffectDeps): Promise<void> {
  const spriteData = result.data as { expressions?: unknown };
  if (!deps.messageId || !Array.isArray(spriteData.expressions)) return;
  const { userIdentityId, characterIds, individualReplyTargets, findPersonaMessageId } = deps.sprites;
  const saved = spriteData.expressions.filter(isSavedExpression);

  const exprMap: Record<string, string> = {};
  const personaExprMap: Record<string, string> = {};
  for (const entry of saved) {
    // A persona that is also one of the chat's characters keeps its expression on the reply.
    if (userIdentityId && entry.characterId === userIdentityId && !characterIds.includes(entry.characterId)) {
      personaExprMap[entry.characterId] = entry.expression;
    } else {
      exprMap[entry.characterId] = entry.expression;
    }
  }

  try {
    deps.signal?.throwIfAborted();
    await deps.chats.updateMessageExtraForSwipe(deps.messageId, deps.swipeIndex, {
      ...(Object.keys(exprMap).length > 0 ? { spriteExpressions: exprMap } : {}),
      expressionSpriteIds: saved.map((entry) => entry.characterId),
    });
    deps.signal?.throwIfAborted();
    // The last reply keeps the whole turn's map, which marks the turn's sprites active (#6024). Earlier Individual
    // replies get only their own character's, marked as part of a turn so the client never reads one as a whole turn.
    for (const [characterId, target] of individualReplyTargets) {
      const expression = exprMap[characterId];
      if (!expression || target.messageId === deps.messageId) continue;
      try {
        await deps.chats.updateMessageExtraForSwipe(target.messageId, target.swipeIndex, {
          spriteExpressions: { [characterId]: expression },
          expressionTurnPart: true,
        });
      } catch (err) {
        deps.signal?.throwIfAborted();
        logger.warn(err, "[agent-effects] Could not save the expression on reply %s", target.messageId);
      }
      deps.signal?.throwIfAborted();
    }
    if (Object.keys(personaExprMap).length > 0) {
      const personaMessageId = await findPersonaMessageId();
      deps.signal?.throwIfAborted();
      if (personaMessageId) {
        await deps.chats.updateMessageExtra(personaMessageId, { spriteExpressions: personaExprMap });
        deps.signal?.throwIfAborted();
      }
    }
  } catch (err) {
    deps.signal?.throwIfAborted();
    logger.warn(
      err,
      "[agent-effects] Could not save the sprite expressions origin=%s chatId=%s messageId=%s swipeIndex=%d",
      deps.origin,
      deps.chatId,
      deps.messageId,
      deps.swipeIndex,
    );
  }
}
