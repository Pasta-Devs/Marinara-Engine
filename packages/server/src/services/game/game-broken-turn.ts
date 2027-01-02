import type { GameBrokenTurn } from "@marinara-engine/shared";

/** The engine's commands and tags, and markdown around them: what is left is what the player reads. A note or a
 *  book the story hands over is read, so its words stay unless `notes` is false. */
const words = (text: string, notes = true) =>
  text
    .replace(/\[(?:note|book):([^\]\n]*)\]/gi, notes ? " $1 " : "")
    .replace(/\[[^\]\n]*\]/g, "")
    .replace(/[*_\s]+/g, " ")
    .trim();

/** A model stepping out of the story to say what it is ("I'm Claude, an AI assistant made by Anthropic. ..."). */
const OUT_OF_STORY =
  /^(?:(?:i(?:'m|’m| am) sorry|sorry|hi|hello|hey)[,.!]?\s+(?:but\s+)?)?(?:i(?:'m|’m| am)|as) (?:(?:claude|chatgpt|gemini|grok|deepseek|glm|qwen|mistral|llama|kimi)\b|an? (?:ai|artificial intelligence|(?:large )?language model)\b)/i;
const LONGEST_REFUSAL = 700;
/** About two hundred words. */
const SHORT_TURN = 1200;

/** A reply that stops inside a tag or a sentence. */
function stopsShort(text: string): boolean {
  const end = text.trimEnd();
  if (end.lastIndexOf("[") > end.lastIndexOf("]")) return true;
  // Markdown goes first, so the trailing tags are matched by one pattern that can't backtrack over it.
  const told = end
    .replace(/[*_]+/g, "")
    .replace(/(?:\s*\[[^\]\n]*\])+$/, "")
    .trimEnd();
  return !!told && !/[.!?…。！？।॥؟۔"'”’»」』)—–-]$/u.test(told);
}

/** A fight's reply that ends on the dice it threw: who was hit, and for how much, was never told. (a Fireball's damage and three saves closed the page, and every orc stayed unhurt.) */
const endsOnDice = (text: string): boolean => /\[dice:[^\]\n]*\](?:\s*\[sheet:[^\]\n]*\])*\s*$/iu.test(text);

/**
 * A Game Master's reply that is no turn of the story, so the player is offered another try: only the model's thinking
 * and a few commands (`wordless`), a model speaking as itself (`refusal`), or a story its output limit stopped
 * mid-sentence, or one that ends a round of a told fight on its dice (`cut`).
 */
export function gameBrokenTurn(
  text: string,
  turn: { thinkingLifted: boolean; finishReason?: string | null; toldFight?: boolean },
): GameBrokenTurn | null {
  const told = words(text);
  if (!told && turn.toldFight && endsOnDice(text)) return "cut";
  if (!told) return turn.thinkingLifted && text.trim() ? "wordless" : null;
  // A note's writer may say who they are ("I am Claude, the archivist"): only the Game Master's own words are read.
  const spoken = words(text, false);
  if (spoken.length <= LONGEST_REFUSAL && OUT_OF_STORY.test(spoken)) return "refusal";
  if (turn.toldFight && endsOnDice(text)) return "cut";
  // A provider that never says why it stopped is taken at its last line, in a turn short enough to have been cut.
  const stopped = turn.finishReason === "length" || (!turn.finishReason && told.length < SHORT_TURN);
  return stopped && stopsShort(text) ? "cut" : null;
}
