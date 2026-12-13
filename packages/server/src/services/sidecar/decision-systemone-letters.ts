/**
 * The letters readout behind `decision-systemone-shim.ts`: JevK5's prompt, the option
 * letters' log-probabilities turned into a distribution, and the knockout for more
 * options than there are letters. A port of `jevk5/prompt.py` and `jevk5/gguf.py` at
 * v0.3.0 (Apache-2.0). It imports no Node module; the shim serves it over loopback HTTP.
 */

const LETTERS = "ABCDEFGHIJKLMNOP";
const SYSTEM =
  "Apply the supplied criterion to the supplied evidence. Choose exactly one listed option. " +
  "Respond with only its uppercase letter, with no explanation or reasoning.";
/** Qwen3.5's template with thinking off, as JevK5 pins it. */
const chatTemplate = (system: string, user: string) =>
  `<|im_start|>system\n${system}<|im_end|>\n<|im_start|>user\n${user}<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n`;
/** A letter outside the returned top-k sits at least this far below the last one. */
const MISSING_MARGIN = 2.0;

export function isMessageState(state: unknown): boolean {
  return (
    !!state &&
    typeof state === "object" &&
    Array.isArray((state as { messages?: unknown }).messages) &&
    Object.keys(state).length === 1
  );
}

/**
 * `json.dumps(value, ensure_ascii=False)` as Python writes it: a space after every
 * comma and colon. JevK5 was trained on that text, and `JSON.stringify` leaves the
 * spaces out, which would be a different token sequence for every request.
 */
export function pythonJsonDumps(value: unknown): string {
  if (value === null || value === undefined) return "null";
  if (typeof value === "string") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return "null";
    // Python writes a float that is whole as `1.0`; Marinara's state holds integers
    // there, which Python also writes without a decimal point.
    return JSON.stringify(value);
  }
  if (typeof value === "boolean") return value ? "true" : "false";
  if (Array.isArray(value)) return `[${value.map(pythonJsonDumps).join(", ")}]`;
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).filter(([, item]) => item !== undefined);
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}: ${pythonJsonDumps(item)}`).join(", ")}}`;
  }
  return "null";
}

export type Question = { type?: unknown; instructions?: unknown; criteria?: unknown };

/** (option id, option text) for a typed question, as `decision_options` builds them. */
export function letterOptions(question: Question): Array<[string, string]> {
  const criteria = question.criteria;
  let pairs: Array<[string, string]>;
  if (question.type === "noul") {
    const described =
      criteria && typeof criteria === "object" && !Array.isArray(criteria) ? (criteria as Record<string, unknown>) : {};
    pairs = (["true", "false"] as const).map((key) => [
      key,
      typeof described[key] === "string" && described[key] ? (described[key] as string) : `The proposition is ${key}.`,
    ]);
  } else if (question.type === "choice") {
    const map: Record<string, unknown> = Array.isArray(criteria)
      ? Object.fromEntries(criteria.map((key) => [String(key), null]))
      : criteria && typeof criteria === "object"
        ? (criteria as Record<string, unknown>)
        : {};
    pairs = Object.entries(map).map(([key, description]) => [
      key,
      typeof description === "string" && description ? description : key,
    ]);
  } else if (question.type === "score" && Array.isArray(criteria)) {
    pairs = criteria.map((level, index) => [String(index), String(level)]);
  } else {
    throw new Error("Unsupported question");
  }
  if (pairs.length < 2) throw new Error("A question needs at least two options");
  return pairs.map(([key, text]) => [key, `${key}: ${text}`]);
}

export function letterPrompt(state: unknown, criterion: unknown, options: string[]): string {
  const user = pythonJsonDumps({
    evidence: state,
    criterion,
    options: options.map((description, index) => ({ letter: LETTERS[index], description })),
  });
  return chatTemplate(SYSTEM, user);
}

/** The calibrated distribution over up to 16 lettered options, from the top log-probabilities. */
export function readLetters(seen: Map<string, number>, count: number, temperature: number): number[] {
  const floor = (seen.size > 0 ? Math.min(...seen.values()) : 0) - MISSING_MARGIN;
  const logprobs = Array.from({ length: count }, (_, index) => seen.get(LETTERS[index]!) ?? floor);
  const top = Math.max(...logprobs);
  const weights = logprobs.map((value) => Math.exp((value - top) / temperature));
  const total = weights.reduce((sum, value) => sum + value, 0);
  return weights.map((value) => value / total);
}

export type Reader = (texts: string[]) => Promise<number[]>;

function groups(n: number, count: number): number[][] {
  const base = Math.floor(n / count);
  const extra = n % count;
  const runs: number[][] = [];
  let start = 0;
  for (let group = 0; group < count; group += 1) {
    const stop = start + base + (group < extra ? 1 : 0);
    runs.push(Array.from({ length: stop - start }, (_, index) => start + index));
    start = stop;
  }
  return runs;
}

async function combine(read: Reader, texts: string[]): Promise<number[]> {
  if (texts.length <= LETTERS.length) return read(texts);
  const weights = await knockout(read, texts);
  const total = weights.reduce((sum, value) => sum + value, 0);
  return weights.map((value) => value / total);
}

/** `_knockout` from jevk5/prompt.py: read each group, then a final of the best of each. */
async function knockout(read: Reader, texts: string[]): Promise<number[]> {
  const runs = groups(texts.length, Math.ceil(texts.length / LETTERS.length));
  const inner: number[][] = [];
  for (const run of runs) {
    const probs = await read(run.map((index) => texts[index]!));
    const sum = probs.reduce((total, value) => total + value, 0);
    inner.push(probs.map((value) => value / sum));
  }
  const keep = Math.max(1, Math.floor(LETTERS.length / runs.length));
  const ranked = inner.map((probs) =>
    probs.map((_, index) => index).sort((left, right) => probs[right]! - probs[left]!),
  );
  const chosen = new Set<string>();
  ranked.forEach((order, group) => order.slice(0, keep).forEach((index) => chosen.add(`${group}:${index}`)));
  const rest = ranked
    .flatMap((order, group) => order.slice(keep).map((index) => [group, index] as const))
    .sort((left, right) => inner[right[0]]![right[1]]! - inner[left[0]]![left[1]]!);
  for (const [group, index] of rest.slice(0, Math.max(0, LETTERS.length - chosen.size)))
    chosen.add(`${group}:${index}`);
  const tops = runs.map((_, group) =>
    [...chosen]
      .map((entry) => entry.split(":").map(Number) as [number, number])
      .filter(([owner]) => owner === group)
      .map(([, index]) => index)
      .sort((left, right) => left - right),
  );
  const final = await combine(
    read,
    runs.flatMap((run, group) => tops[group]!.map((index) => texts[run[index]!]!)),
  );
  const shares: Array<Map<number, number>> = [];
  let at = 0;
  for (const top of tops) {
    shares.push(new Map(top.map((index, offset) => [index, final[at + offset]!])));
    at += top.length;
  }
  const inFinal = inner.reduce((total, probs, group) => {
    const share = shares[group]!;
    const mass = [...share.values()].reduce((sum, value) => sum + value, 0);
    return total + mass * [...share.keys()].reduce((sum, index) => sum + probs[index]!, 0);
  }, 0);
  const weights: number[] = [];
  inner.forEach((probs, group) => {
    const share = shares[group]!;
    const mass = [...share.values()].reduce((sum, value) => sum + value, 0);
    probs.forEach((value, index) => weights.push(share.has(index) ? share.get(index)! * inFinal : mass * value));
  });
  return weights;
}

/** `spread` with the knockout method and its sharpening temperature. */
export async function spreadLetters(read: Reader, texts: string[], knockoutTemperature: number): Promise<number[]> {
  if (texts.length <= LETTERS.length) return read(texts);
  let probs = await combine(read, texts);
  if (knockoutTemperature !== 1) {
    probs = probs.map((value) => value ** (1 / knockoutTemperature));
    const total = probs.reduce((sum, value) => sum + value, 0);
    probs = probs.map((value) => value / total);
  }
  return probs;
}

export function answerShape(question: Question, probabilities: Record<string, number>): Record<string, unknown> {
  const values = Object.values(probabilities);
  const confidence = Math.max(...values);
  if (question.type === "noul") return { type: "noul", noul: probabilities.true ?? 0, confidence };
  if (question.type === "choice") {
    const choice = Object.entries(probabilities).sort((left, right) => right[1] - left[1])[0]![0];
    return { type: "choice", choice, probabilities, confidence };
  }
  const score = Object.entries(probabilities).reduce((sum, [key, value]) => sum + Number(key) * value, 0);
  return { type: "score", score, probabilities, confidence };
}
