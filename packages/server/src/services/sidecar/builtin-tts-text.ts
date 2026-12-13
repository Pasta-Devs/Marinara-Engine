// The Kokoro worker's text work, with no Node module: cutting a text into pieces under the model's token limit, and
// turning eSpeak NG's phonemes into the ones Kokoro was trained on. The phoneme fixes are ported from kokoro-js 1.2.1
// (Apache-2.0, hexgrad and Xenova); see builtin-tts.worker.ts.

/** Sentences are joined up to this length, so short ones share one pass and long texts stay under the token limit. */
export const CHUNK_CHARS = 280;
/** A Japanese or Chinese character is several phonemes, so their pieces are shorter. */
export const CJK_CHUNK_CHARS = 90;

const PUNCTUATION = ';:,.!?¡¿—…"«»“”(){}[]';
const PUNCTUATION_RUN = new RegExp(`(\\s*[${PUNCTUATION.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}]+\\s*)+`, "g");

/** Splits a text into sentence-sized pieces, each well under the model's token limit. */
export function chunkText(text: string, limit = CHUNK_CHARS): string[] {
  const sentences = text
    .split(/(?<=[.!?…])\s+|(?<=[。！？])|\n+/)
    .map((part) => part.trim())
    .filter(Boolean);
  const chunks: string[] = [];
  let current = "";
  for (const sentence of sentences) {
    // A very long sentence is cut at commas, then at spaces.
    const pieces =
      sentence.length <= limit
        ? [sentence]
        : // Text without spaces (Japanese, Chinese) is cut at its commas, or at the limit.
          (sentence.match(new RegExp(`.{1,${limit}}(?:[\\s、，]|$)|.{1,${limit}}`, "gu")) ?? []);
    for (const piece of pieces.map((p) => p.trim()).filter(Boolean)) {
      if (current && current.length + piece.length + 1 > limit) {
        chunks.push(current);
        current = piece;
      } else {
        current = current ? `${current} ${piece}` : piece;
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

/** eSpeak NG turns words into phonemes: one line per clause, phonemes joined by "_". */
export type Phonemize = (text: string, language: string) => string;

export function toPhonemes(phonemize: Phonemize, text: string, language: string): string {
  const american = language === "en-us";
  const parts: Array<{ match: boolean; text: string }> = [];
  let last = 0;
  for (const found of text.matchAll(PUNCTUATION_RUN)) {
    if (last < found.index) parts.push({ match: false, text: text.slice(last, found.index) });
    if (found[0].length > 0) parts.push({ match: true, text: found[0] });
    last = found.index + found[0].length;
  }
  if (last < text.length) parts.push({ match: false, text: text.slice(last) });
  const spoken = parts.map((part) => (part.match ? part.text : phonemize(part.text, language))).join("");
  // The other languages keep eSpeak's phonemes as they are: their trilled r and x are in the model's alphabet.
  if (!language.startsWith("en")) return spoken.replace(/ʲ/g, "j").trim();
  let phonemes = spoken
    .replace(/kəkˈoːɹoʊ/g, "kˈoʊkəɹoʊ")
    .replace(/kəkˈɔːɹəʊ/g, "kˈəʊkəɹəʊ")
    .replace(/ʲ/g, "j")
    .replace(/r/g, "ɹ")
    .replace(/x/g, "k")
    .replace(/ɬ/g, "l")
    .replace(/(?<=[a-zɹː])(?=hˈʌndɹɪd)/g, " ")
    .replace(/ z(?=[;:,.!?¡¿—…"«»“” ]|$)/g, "z");
  if (american) phonemes = phonemes.replace(/(?<=nˈaɪn)ti(?!ː)/g, "di");
  return phonemes.trim();
}
