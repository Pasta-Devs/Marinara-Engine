// The size a service serves for free: AI Horde's allowance for a key without kudos
// AI Horde takes a request without kudos only up to a reply and a prompt size that change with its load, and refuses a
// larger one with 403 `KudosUpfront`, naming the sizes. The Chat Completions path asks again within them, and for a
// few minutes later requests start there instead of being refused first.
import { LLMHttpError } from "./base-provider.js";

/** What a refusal names, in the service's own tokens. */
export interface FreeSizeRefusal {
  /** The largest reply, when the request asked for more. */
  output?: number;
  /** The largest prompt, when the request's was longer. */
  input?: number;
  /** The service's own count of that prompt. */
  prompt?: number;
}

/** A shorter reply than this says nothing, so the refusal is shown instead. */
export const MIN_FREE_OUTPUT_TOKENS = 64;

/** Load changes from one request to the next, so the size named for the second one can be a little smaller again. */
export const MAX_FREE_SIZE_RETRIES = 2;

/** The sizes in a refusal, by its code and its wording together: the address can be anyone's own. */
export function readFreeSizeRefusal(errorText: string): FreeSizeRefusal | null {
  let error: { code?: unknown; message?: unknown } | undefined;
  try {
    error = (JSON.parse(errorText) as { error?: typeof error } | null)?.error;
  } catch {
    return null;
  }
  if (error?.code !== "KudosUpfront" || typeof error.message !== "string") return null;
  const { message } = error;
  if (!message.includes("without kudos held upfront")) return null;
  const tokens = (pattern: RegExp) => Number(pattern.exec(message)?.[1]) || undefined;
  const output = tokens(/\bserve up to (\d+) tokens\b/u);
  const input = tokens(/\bprompts of up to (\d+) tokens\b/u);
  const prompt = tokens(/\bprompt is about (\d+) tokens\b/u);
  if (!output && !(input && prompt)) return null;
  return { output, ...(input && prompt ? { input, prompt } : {}) };
}

/** A request refused for its size, which can be asked again within the size the service named. */
export class FreeSizeError extends LLMHttpError {
  constructor(
    message: string,
    readonly refusal: FreeSizeRefusal,
  ) {
    super(message, { status: 403 });
  }
}

/** For a prompt that cannot be shortened without cutting into the character: what happened, and the ways out. */
export function freePromptMessage({ input, prompt }: FreeSizeRefusal): string {
  const count = (tokens = 0) => tokens.toLocaleString("en-US");
  return `This prompt is too long for a free request right now. It is about ${count(prompt)} tokens, and AI Horde takes up to ${count(input)} from a key without kudos. Lower Max context window on the model's page, choose another model, or use an AI Horde account with kudos.`;
}

interface FreeSize {
  /** The largest reply. */
  output?: number;
  /** The largest prompt, tools included, by the Engine's own estimate. */
  input?: number;
}

const TTL_MS = 5 * 60 * 1000;
/** Only in memory, and never logged: the keys of this map hold the API key. */
const sizes = new Map<string, FreeSize & { until: number }>();

const sizeKey = (baseUrl: string, apiKey: string, model: string) => JSON.stringify([baseUrl, apiKey, model]);

/** The free size this key met for this model in the last minutes. */
export function freeSize(baseUrl: string, apiKey: string, model: string): FreeSize {
  const now = Date.now();
  // Every request comes by here, so no key outlives its five minutes by much.
  for (const [key, entry] of sizes) if (entry.until <= now) sizes.delete(key);
  return sizes.get(sizeKey(baseUrl, apiKey, model)) ?? {};
}

export function rememberFreeSize(baseUrl: string, apiKey: string, model: string, size: FreeSize): void {
  const before = freeSize(baseUrl, apiKey, model);
  sizes.set(sizeKey(baseUrl, apiKey, model), {
    output: size.output ?? before.output,
    input: size.input ?? before.input,
    until: Date.now() + TTL_MS,
  });
}
