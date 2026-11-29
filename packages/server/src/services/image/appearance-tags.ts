// ──────────────────────────────────────────────
// A character's appearance as Danbooru-style tags
// ──────────────────────────────────────────────
// NovelAI is trained on tags. A card's appearance is often prose ("A young woman with mint green hair and amber
// eyes. She wears a red scarf."), which it reads as a caption. This cuts the prose into short tags
// ("young woman, mint green hair, amber eyes, red scarf") without a model call. An appearance that is already tags
// passes through with only its spacing and trailing stops tidied.

const COLOR_WORDS =
  "black|white|red|blue|green|yellow|purple|violet|pink|orange|brown|grey|gray|silver|gold|golden|navy|teal|cream|beige";

const COLOR = new RegExp(`^(?:${COLOR_WORDS})$`, "iu");

/** Cuts at "and", except between two colours: "black and white dress" is one tag, "mint hair and amber eyes" two. */
function splitAnd(text: string): string[] {
  const parts = text.split(/\s+and\s+/iu);
  const out: string[] = [parts[0]!];
  for (const part of parts.slice(1)) {
    const before = out[out.length - 1]!.split(/\s+/u).at(-1) ?? "";
    const after = part.split(/\s+/u)[0] ?? "";
    if (COLOR.test(before) && COLOR.test(after)) out[out.length - 1] += ` and ${part}`;
    else out.push(part);
  }
  return out;
}

/** Words that join prose but carry nothing a tag needs. */
const LEADING_FILLER =
  /^(?:(?:she|he|they|it)\s+(?:has|have|has got|is|are|was|were|wears|wear|is wearing|are wearing|usually wears|often wears)|(?:she's|he's|they're|it's)|(?:has|have|had|is|are|was|were|wears|wearing|wear|dressed in|with|who|that|which|and|also|plus|usually|often|always|a|an|the|her|his|their|its)\b)\s*/iu;

/** A clause longer than this is a sentence, not a tag (in any language): it is left out. */
const MAX_TAG_WORDS = 5;
const MAX_TAG_CHARS = 40;
/** Chinese and Japanese write no spaces, so a sentence there is one long "word". */
const MAX_CJK_TAG_CHARS = 10;
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
/** The appearance's share of NovelAI's prompt. Whole tags past it are left out, so emphasis is never cut open. */
const MAX_TAGS = 30;
const MAX_TAGS_CHARS = 400;

/** NovelAI's own emphasis: `1.2::smile::`, `-1::hat::`, `{blue eyes}`, `{{long hair}}`. */
const EMPHASIS = /-?(?:\d+(?:\.\d+)?|\.\d+)::[\s\S]*?::|\{+[^{}]*\}+/gu;
/** Private-use marks that stand in for an emphasis group while the prose around it is cut up. */
const HELD = /(\d+)/gu;
/** Sentence and clause ends, Latin and CJK. A decimal point ("1.5m") isn't one. */
const SENTENCE_END = /(?<=[.!?;:])\s+|[;\n。！？；：、，]|,\s*/u;

function isTagLike(text: string): boolean {
  // A sentence end, a semicolon or a "Label: value" means prose; a decimal point ("1.5m") doesn't.
  if (/(?:(?<!\d)[.!?;:]|[.!?;:](?!\d))\s*\S|\n\s*\S|[。！？；：]/u.test(text.trim())) return false;
  return text
    .split(/[,、，]/u)
    .map((part) => part.trim())
    .filter(Boolean)
    .every(
      (part) =>
        part.split(/\s+/u).length <= 4 &&
        !tooLong(part) &&
        !/\b(?:she|he|they|has|have|is|are|was|were|wears)\b/iu.test(part),
    );
}

const PRONOUN = /^(?:she|he|they|it|i|you|we)$/iu;

/** "Her eyes are blue" reads as "blue eyes", "hair is long and black" as "long black hair". */
function reorderCopula(part: string): string {
  const match = part
    .trim()
    .match(
      /^(?:(?:and|also)\s+)?(?:(?:a|an|the|her|his|their|its)\s+)?([\p{L}-]+(?:\s+[\p{L}-]+){0,2}?)\s+(?:is|are|was|were|looks?)\s+(?:(?:very|quite|rather|fairly|slightly|a bit)\s+)?([^,]+?)[.!?]*$/iu,
    );
  if (!match) return part;
  const [, subject, rest] = match as unknown as [string, string, string];
  if (PRONOUN.test(subject.split(/\s+/u)[0] ?? "")) return part;
  if (/\b(?:with|wearing|who|that|which|has|have|in|on|of|to|from)\b/iu.test(rest)) return part;
  const value = rest.replace(/\s+and\s+/giu, " ").trim();
  if (value.split(/\s+/u).length > 3) return part;
  return `${value} ${subject}`;
}

function cleanTag(clause: string): string {
  let tag = clause
    .trim()
    .replace(/^[-*•]\s*/u, "")
    .replace(/[.!?;:]+$/u, "")
    .trim();
  // Strip joining words one at a time ("she has a" → "").
  for (let previous = ""; previous !== tag;) {
    previous = tag;
    tag = tag.replace(LEADING_FILLER, "").trim();
  }
  return tag
    .replace(/\s+/gu, " ")
    .replace(/^[,\s]+|[,\s]+$/gu, "")
    .toLowerCase();
}

/** A clause is too long for a tag: a sentence in a language the cutter doesn't know. Emphasis is the writer's own. */
function tooLong(tag: string): boolean {
  if (//u.test(tag)) return false;
  return (
    tag.split(/\s+/u).length > MAX_TAG_WORDS ||
    tag.length > MAX_TAG_CHARS ||
    (CJK.test(tag) && tag.length > MAX_CJK_TAG_CHARS)
  );
}

function capTags(tags: string[]): string {
  const kept: string[] = [];
  let length = 0;
  for (const tag of tags) {
    if (kept.length >= MAX_TAGS) break;
    const added = (kept.length > 0 ? 2 : 0) + tag.length;
    if (length + added > MAX_TAGS_CHARS) break;
    kept.push(tag);
    length += added;
  }
  return kept.join(", ");
}

/**
 * The appearance as comma-separated tags. Prose is cut at sentence ends, commas, semicolons, "with", "wearing",
 * "who"/"that" clauses and "and" (except between colours, as in "black and white dress"); joining words, articles and
 * possessives are dropped, and "eyes are blue" becomes "blue eyes". A clause still too long for a tag (a sentence in
 * another language) is left out, and so are tags past the appearance's share of the prompt. Tags already given are
 * kept as written, and NovelAI's emphasis (`1.2::smile::`, `{blue eyes}`) is kept whole wherever it appears.
 */
export function appearanceAsTags(appearance: string): string {
  const held: string[] = [];
  const text = appearance
    .replace(/\s+/gu, " ")
    .trim()
    .replace(EMPHASIS, (group) => `${held.push(group) - 1}`);
  if (!text) return "";
  const restore = (tag: string) => tag.replace(HELD, (_match, index: string) => held[Number(index)] ?? "");
  if (isTagLike(text)) {
    return capTags(
      text
        .split(/[,、，]/u)
        .map((part) => part.trim().replace(/[.!?]+$/u, ""))
        .filter(Boolean)
        .map(restore),
    );
  }
  const tags: string[] = [];
  const seen = new Set<string>();
  // "Hair: black. Eyes: red." reads as "black hair, red eyes"; loose colours would attach to nothing.
  const labelled = text.replace(
    /(^|[.!?;,\n]\s*)([A-Za-z]+(?: [A-Za-z]+)?):\s*([^.!?;,:\n]+)/gu,
    (_match, start: string, label: string, value: string) => `${start}${value.trim()} ${label.toLowerCase()}`,
  );
  const clauses = labelled
    .split(SENTENCE_END)
    .map(reorderCopula)
    .flatMap((sentence) =>
      splitAnd(sentence).flatMap((part) => part.split(/\s+(?:with|wearing|dressed in|who|that|which)\s+/iu)),
    );
  for (const clause of clauses) {
    const tag = cleanTag(clause);
    if (!tag || seen.has(tag) || tooLong(tag)) continue;
    seen.add(tag);
    tags.push(restore(tag));
  }
  return capTags(tags);
}
