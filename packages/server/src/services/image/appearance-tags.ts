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
  /^(?:(?:she|he|they|it)\s+(?:has|have|is|are|was|were|wears|wear|is wearing|are wearing|usually wears|often wears)|(?:has|have|had|is|are|was|were|wears|wearing|wear|dressed in|with|who|that|which|and|also|plus|usually|often|always|a|an|the|her|his|their|its)\b)\s*/iu;

function isTagLike(text: string): boolean {
  // NovelAI's own emphasis ({tag}, 1.2::tag::) is written for it already: keep it exactly. Square brackets are left
  // out, since cards also use them for "[Hair: black; Eyes: red]" lists.
  if (/\{[^{}]+\}|::/u.test(text)) return true;
  // A sentence end, a semicolon or a "Label: value" means prose; a decimal point ("1.5m") doesn't.
  if (/(?:(?<!\d)[.!?;:]|[.!?;:](?!\d))\s*\S|\n\s*\S/u.test(text.trim())) return false;
  return text
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .every((part) => part.split(/\s+/u).length <= 4 && !/\b(?:she|he|they|has|have|is|are|wears)\b/iu.test(part));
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

/**
 * The appearance as comma-separated tags. Prose is cut at sentence ends, commas, semicolons, "with", "wearing",
 * "who"/"that" clauses and "and" (except between colours, as in "black and white dress"); joining words, articles and
 * possessives are dropped. Tags already given are kept as written.
 */
export function appearanceAsTags(appearance: string): string {
  const text = appearance.replace(/\s+/gu, " ").trim();
  if (!text) return "";
  if (isTagLike(text)) {
    return text
      .split(",")
      .map((part) => part.trim().replace(/[.!?]+$/u, ""))
      .filter(Boolean)
      .join(", ");
  }
  const tags: string[] = [];
  const seen = new Set<string>();
  // "Hair: black. Eyes: red." reads as "black hair, red eyes"; loose colours would attach to nothing.
  const labelled = text.replace(
    /(^|[.!?;,\n]\s*)([A-Za-z]+(?: [A-Za-z]+)?):\s*([^.!?;,:\n]+)/gu,
    (_match, start: string, label: string, value: string) => `${start}${value.trim()} ${label.toLowerCase()}`,
  );
  const clauses = labelled
    .split(/(?<=[.!?;:])\s+|[;\n]|,\s*/u)
    .flatMap((sentence) =>
      splitAnd(sentence).flatMap((part) => part.split(/\s+(?:with|wearing|dressed in|who|that|which)\s+/iu)),
    );
  for (const clause of clauses) {
    const tag = cleanTag(clause);
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    tags.push(tag);
  }
  return tags.join(", ");
}
