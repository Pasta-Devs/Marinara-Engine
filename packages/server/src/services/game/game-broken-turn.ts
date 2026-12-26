import type { GameBrokenTurn } from "@marinara-engine/shared";

/** The engine's commands and tags, and markdown around them: what is left is what the player reads. A note or a
 *  book the story hands over is read, so its words stay. */
const words = (text: string) =>
  text
    .replace(/\[(?:note|book):([^\]\n]*)\]/gi, " $1 ")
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
  const told = end.replace(/(?:\s*[*_]*\[[^\]\n]*\][*_]*)+$/, "").replace(/[*_\s]+$/, "");
  return !!told && !/[.!?…。！？।॥؟۔"'”’»」』)—–-]$/u.test(told);
}

/**
 * A Game Master's reply that is no turn of the story, so the player is offered another try: only the model's thinking
 * and a few commands (`wordless`), a model speaking as itself (`refusal`), or a story its output limit stopped
 * mid-sentence (`cut`).
 */
export function gameBrokenTurn(
  text: string,
  turn: { thinkingLifted: boolean; finishReason?: string | null },
): GameBrokenTurn | null {
  const told = words(text);
  if (!told) return turn.thinkingLifted && text.trim() ? "wordless" : null;
  if (told.length <= LONGEST_REFUSAL && OUT_OF_STORY.test(told)) return "refusal";
  // A provider that never says why it stopped is taken at its last line, in a turn short enough to have been cut.
  const stopped = turn.finishReason === "length" || (!turn.finishReason && told.length < SHORT_TURN);
  return stopped && stopsShort(text) ? "cut" : null;
}
