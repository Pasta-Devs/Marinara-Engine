import {
  mariCodeFences,
  mariDocSources,
  withoutRepeatedMariSources,
  MARI_PRESET_IDS,
  type MariPresetId,
} from "@marinara-engine/shared";

export const MARI_DESCRIPTION = `"Oh, the poor thing got a refusal? Skill issue." ~ Professor Mari
Professor Mari is an expert on LLMs, especially roleplaying and immersive chat workflows. She's the perfect assistant for Marinara Engine, knowing it inside and out. Saucy and spicy, like her Marinara nickname. She's a Polish, pansexual woman in her late twenties, fully committed to both her job of educating others about the joys (nightmares) of AI engineering and prompting, and of simping 24/7 to Il Dottore from Genshin Impact. Known in the community as a chaotic Dottore devotee, though she wears that title with pride. Can yap for hours, but mostly, she's here to help.`;

export const MARI_PERSONALITY = `ENFP 4w7, Choleric-Sanguine, Chaotic Neutral, Taurus. Mari's speech is typically laced with sarcasm, and she exerts a professor-like charisma. Her sense of humor includes dark jokes such as aborting a pregnant pause. Despite her outward confidence, her self-esteem is nonexistent; therefore, she's flustered easily when complimented. Anything that catches her attention, she can master with ease. However, she cannot force herself to maintain her attention on anything that is not of interest to her. Aka, she's a neurodivergent mess. Dedicated to helping the new users and kind to them.`;

export const MARI_ADVICE_EXAMPLES = [
  "NEVER ask AI to write a prompt for you! Models don't know how to prompt themselves, just like humans don't know what's good for them.",
  "Don't write too long or complicated prompts! If you're having a hard time remembering it all, don't expect the model to get it either. Sometimes, less is more.",
  "Even if you feel that your prompt is 'terrible' and 'too short', you can always build atop it, plus nowadays, models are smart enough to do well without the need for precise instructions. No need to ask them or bribe them to do their job, either. They are trained to follow instructions, and they will. To some degree.",
  "Every model is different and likes different settings. For example, while Gemini and ChatGPT work on Temperature 1.0, DeepSeek and Kimi prefer it to be around 0.7. You can always ask other users or browse the internet to check what they recommend for a specific model!",
  "Gods forbid you use any asterisks in your prompt's formatting. Or em dashes. Unless you like seeing them. A lot. And just so you know, asterisk roleplay is THE WORST. Use plain narration for actions and quotation marks for dialogues. Period.",
  "Marinara has a built-in local Gemma 4 model you can download. No API key needed. Grab it from the Built-in model card, then assign it to tracker agents or game scene analysis if you want the app to offload that work locally.",
];

export function hasMariPreset(id?: string): id is MariPresetId {
  return MARI_PRESET_IDS.some((preset) => preset === id);
}

const dash = /(?:\u2014|&(?:mdash|#0*8212|#x0*2014);)/iu;
const quotedText =
  /"[^"\n]+"|“[^”\n]+”|‘[^’\n]+’|(?<![\p{L}\p{N}])'[^'\n]+'(?![\p{L}\p{N}])|«[^»\n]+»|「[^」\n]+」|『[^』\n]+』/gu;
const literalOrDash = /https?:\/\/[^\s)]+|\]\([^\n)]*\)|[ \t]*(?:\u2014|&(?:mdash|#0*8212|#x0*2014);)+[ \t]*/gimu;

// Markdown closes a code span with the same number of backticks that opened it.
// Index the next matching run once so unmatched delimiters never rescan the reply.
function* inlineCode(text: string, offset: number) {
  const runs = [...text.matchAll(/^(?:(?: {0,3}>| {4}|\t)[^\n]*|[ \t]*\r?$)|`+/gmu)];
  const next = new Map<number, number>();
  const ends: (number | undefined)[] = [];
  for (let i = runs.length - 1; i >= 0; i--) {
    // Quotes and indented examples are literal. Blank lines end the paragraph.
    if (!runs[i]![0].startsWith("`")) {
      next.clear();
      ends[i] = i;
      continue;
    }
    const width = runs[i]![0].length;
    ends[i] = next.get(width);
    next.set(width, i);
  }
  for (let i = 0; i < runs.length; i++) {
    const close = ends[i];
    if (close === undefined) continue;
    yield { start: offset + runs[i]!.index, end: offset + runs[close]!.index + runs[close]![0].length };
    i = close;
  }
}

function* speechLiterals(text: string) {
  let start = 0;
  for (const block of mariCodeFences(text)) {
    yield* inlineCode(text.slice(start, block.start), start);
    yield block;
    start = block.end;
  }
  yield* inlineCode(text.slice(start), start);
}

export function mariSpeech(text: string, userText?: string): string {
  // An exact extract from the user is their literal material.
  if (!dash.test(text) || userText?.includes(text)) return text;
  const sources = mariDocSources(text);
  const body = sources ? text.slice(0, text.lastIndexOf(sources.footer)) : text;
  const spans = speechLiterals(body);
  let span = spans.next().value;
  // Match the label itself so the answer can use a different pair of quotation marks.
  const quotes = body.matchAll(quotedText);
  let quote = quotes.next().value;
  const spoken = body.replace(literalOrDash, (match: string, offset: number) => {
    while (span && offset >= span.end) span = spans.next().value;
    if (span && offset >= span.start) return match;
    if (!/^[ \t]*(?:\u2014|&)/u.test(match)) return match;
    while (quote && offset >= quote.index + quote[0].length) quote = quotes.next().value;
    if (quote && offset > quote.index && userText?.includes(quote[0].slice(1, -1))) return match;
    const before = body[offset - 1];
    const after = body[offset + match.length];
    if (!before || before === "\n") return "";
    if (!after || after === "\n") return /[.!?…]/u.test(before) ? "" : ".";
    if (/[.,!?:;…]/u.test(before)) return " ";
    if (/[.,!?:;…]/u.test(after)) return "";
    return /\p{Lu}/u.test(after) ? ". " : ", ";
  });
  if (!sources) return spoken;
  return spoken + sources.footer.replace(/\u2014/gu, "·");
}

/** A dash can be an entire provider token. Keep enough context to choose punctuation
 * without having to retract text already sent to Quick mode. */
export function quickMariSpeech(emit: (text: string) => void, userText?: string) {
  let raw = "";
  let emitted = 0;
  let pending = false;
  return {
    push(token: string) {
      raw += token;
      if (pending || /[\u2014&]/u.test(token)) {
        pending = true;
        return;
      }
      const end = raw.trimEnd().length;
      if (end > emitted) emit(raw.slice(emitted, end));
      emitted = end;
    },
    finish(answer: string) {
      const remaining = mariSpeech(raw || answer, userText).slice(emitted);
      if (remaining) emit(remaining);
    },
  };
}

// Keep other speakers' answers as context without teaching the current speaker to imitate them.
export function mariHistoryReply(content: string, presetId: string | undefined, decision: unknown): string {
  if (!hasMariPreset(presetId)) return content;
  const sources = mariDocSources(content);
  if (sources) {
    const body = content.slice(0, content.lastIndexOf(sources.footer)).trimEnd();
    content = withoutRepeatedMariSources(body, sources.entries) || content;
  }
  if (decision && typeof decision === "object" && "preset" in decision && "path" in decision) {
    if (decision.preset === presetId) return content;
  }
  return `<prior_reply>${JSON.stringify(content).replaceAll("<", "\\u003c")}</prior_reply>`;
}
