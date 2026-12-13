// The Supertonic worker's text work, with no Node module: the clean-up before the model reads a text, cutting it into
// sentence-sized pieces, and picking the reading language from its script. The clean-up and chunking follow the
// supertonic Python SDK 1.3.1 (MIT, Supertone Inc.); see builtin-tts-supertonic.worker.ts.

const SYMBOLS: Array<[string, string]> = [
  ["–", "-"],
  ["‑", "-"],
  ["—", "-"],
  ["¯", " "],
  ["_", " "],
  ["“", '"'],
  ["”", '"'],
  ["‘", "'"],
  ["’", "'"],
  ["´", "'"],
  ["`", "'"],
  ["[", " "],
  ["]", " "],
  ["|", " "],
  ["/", " "],
  ["#", " "],
  ["→", " "],
  ["←", " "],
];
const EMOJI =
  /[\u{1f600}-\u{1f64f}\u{1f300}-\u{1f5ff}\u{1f680}-\u{1f6ff}\u{1f700}-\u{1faff}\u{2600}-\u{26ff}\u{2700}-\u{27bf}\u{1f1e6}-\u{1f1ff}]+/gu;
const ENDING = /[.!?;:,'"')\]}…。」』】〉》›»]$/;

export function preprocess(text: string, language: string): string {
  let out = text.normalize("NFKD").replace(EMOJI, "");
  for (const [from, to] of SYMBOLS) out = out.split(from).join(to);
  out = out
    .replace(/[♥☆♡©\\]/g, "")
    .replace(/@/g, " at ")
    .replace(/ ([,.!?;:'])/g, "$1")
    .replace(/(["'`])\1+/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  if (!ENDING.test(out)) out += ".";
  return `<${language}>${out}</${language}>`;
}

const ABBREVIATION = /(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|etc|vs|Inc|Ltd|Co|Corp|St|Ave|Blvd|\b[A-Z])\.$/;

export function chunkText(text: string, maxLength: number): string[] {
  const chunks: string[] = [];
  for (const paragraph of text.split(/\n\s*\n+/).map((part) => part.trim())) {
    if (!paragraph) continue;
    // Sentences end at . ! ? (not after a common abbreviation) and at the full-width marks.
    const sentences: string[] = [];
    let current = "";
    for (const piece of paragraph.split(/(?<=[.!?。！？])\s*/)) {
      current = current ? `${current} ${piece}` : piece;
      if (!ABBREVIATION.test(current)) {
        sentences.push(current.trim());
        current = "";
      }
    }
    if (current.trim()) sentences.push(current.trim());
    let chunk = "";
    for (const sentence of sentences.filter(Boolean)) {
      if (chunk.length + sentence.length + 1 <= maxLength) chunk = chunk ? `${chunk} ${sentence}` : sentence;
      else {
        if (chunk) chunks.push(chunk);
        chunk = sentence;
      }
    }
    if (chunk) chunks.push(chunk);
  }
  return chunks;
}

/** The reading language from the text's script; Latin text is read in `latin`. */
export function detectLanguage(text: string, latin: string): string {
  if (/[가-힯ᄀ-ᇿ㄰-㆏]/.test(text)) return "ko";
  if (/[぀-ヿㇰ-ㇿ一-鿿]/.test(text)) return "ja";
  if (/[Ѐ-ӿ]/.test(text)) return "ru";
  if (/[ऀ-ॿ]/.test(text)) return "hi";
  return latin;
}
