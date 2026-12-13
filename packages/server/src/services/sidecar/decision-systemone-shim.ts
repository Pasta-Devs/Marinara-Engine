/**
 * A small `/v1/systemone` front for decision servers that do not speak it the way the
 * rest of Marinara asks.
 *
 * Everything that asks a decision model (gates, the Illustrator checks, the Test
 * button, the warm-up) sends a System One request to the decision slot's address. Two
 * of the GGUF runtimes need something in between:
 *
 * - `letters` (JevK5): a plain GGUF on a stock llama-server. The question goes in as
 *   JevK5's own prompt, the server evaluates it without generating, and the answer is
 *   read from the option letters' log-probabilities under the authors' temperature.
 *   This is a port of `jevk5/prompt.py` and `jevk5/gguf.py` at v0.3.0 (Apache-2.0),
 *   token for token, so the numbers match the authors' own llama.cpp path.
 * - `text-state` (Valen): Valen's server accepts a state that is text or a chat-message
 *   list, and refuses any other object. Marinara's state is an object, so it is sent as
 *   its JSON text, which is also what llama.cpp's own server does with an object. A
 *   state that carries pictures already arrives as a chat-message list and passes as is.
 *
 * It listens on loopback only, on a port the system picks, and forwards only to the
 * one server it was made for.
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { logger } from "../../lib/logger.js";
import {
  answerShape,
  isMessageState,
  letterOptions,
  letterPrompt,
  readLetters,
  spreadLetters,
  type Question,
  type Reader,
} from "./decision-systemone-letters.js";

export {
  letterOptions,
  letterPrompt,
  pythonJsonDumps,
  readLetters,
  spreadLetters,
} from "./decision-systemone-letters.js";

export type DecisionShimMode =
  { kind: "letters"; temperature: number; knockoutTemperature: number } | { kind: "text-state" };

const TOP_K = 40;
/** Room for three scaled pictures beside a long scene. */
const MAX_BODY_BYTES = 16 * 1024 * 1024;

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) throw new Error("Request too large");
    chunks.push(chunk as Buffer);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf-8"));
}

function send(res: ServerResponse, status: number, body: unknown): void {
  if (res.headersSent) return;
  const text = JSON.stringify(body);
  res.writeHead(status, { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) });
  res.end(text);
}

export class DecisionSystemOneShim {
  private server: Server | null = null;
  private port: number | null = null;

  constructor(
    private readonly upstream: string,
    private readonly mode: DecisionShimMode,
  ) {}

  get baseUrl(): string | null {
    return this.port ? `http://127.0.0.1:${this.port}` : null;
  }

  async start(): Promise<string> {
    const server = createServer((req, res) => void this.handle(req, res));
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", () => resolve());
    });
    this.server = server;
    this.port = (server.address() as AddressInfo).port;
    return this.baseUrl!;
  }

  async stop(): Promise<void> {
    const server = this.server;
    this.server = null;
    this.port = null;
    if (!server) return;
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  private async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const abort = new AbortController();
    res.on("close", () => {
      if (!res.writableEnded) abort.abort();
    });
    try {
      const path = (req.url ?? "").split("?")[0];
      if (req.method === "GET" && path === "/health") {
        const upstream = await fetch(`${this.upstream}/health`, { signal: AbortSignal.timeout(3000) });
        send(res, upstream.ok ? 200 : 503, { status: upstream.ok ? "ok" : "unavailable" });
        return;
      }
      if (req.method !== "POST" || path !== "/v1/systemone") {
        send(res, 404, { error: "Not found" });
        return;
      }
      const body = (await readBody(req)) as { state?: unknown; questions?: unknown };
      if (!body || typeof body !== "object" || !body.questions || typeof body.questions !== "object") {
        send(res, 400, { error: "questions is required" });
        return;
      }
      if (this.mode.kind === "text-state") {
        const forwarded = {
          ...body,
          // A chat-message state (one carrying pictures) is already Valen's own shape.
          state:
            typeof body.state === "string" || isMessageState(body.state)
              ? body.state
              : JSON.stringify(body.state ?? null),
        };
        const upstream = await fetch(`${this.upstream}/v1/systemone`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(forwarded),
          signal: abort.signal,
        });
        const text = await upstream.text();
        res.writeHead(upstream.status, { "Content-Type": "application/json" });
        res.end(text);
        return;
      }
      await this.answerWithLetters(body.state, body.questions as Record<string, Question>, res, abort.signal);
    } catch (error) {
      if (abort.signal.aborted) return;
      const message = error instanceof Error ? error.message : "Decision request failed";
      logger.debug({ err: error }, "[decision-shim] Request failed");
      send(res, error instanceof SyntaxError ? 400 : 502, { error: message });
    }
  }

  private async answerWithLetters(
    state: unknown,
    questions: Record<string, Question>,
    res: ServerResponse,
    signal: AbortSignal,
  ): Promise<void> {
    const mode = this.mode as Extract<DecisionShimMode, { kind: "letters" }>;
    const answers: Record<string, unknown> = {};
    let inputTokens = 0;
    // One question at a time: the server is serial, and the state comes first in every
    // prompt, so its prompt cache carries the shared part from one question to the next.
    for (const [id, question] of Object.entries(questions)) {
      let options: Array<[string, string]>;
      try {
        options = letterOptions(question);
      } catch (error) {
        send(res, 400, { error: error instanceof Error ? error.message : "Bad question" });
        return;
      }
      const read: Reader = async (texts) => {
        const prompt = letterPrompt(state, question.instructions, texts);
        const tokenized = (await (
          await fetch(`${this.upstream}/tokenize`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            // Special tokens parsed: a prompt string sent to /completion is plain text,
            // which would split <|im_start|> into characters.
            body: JSON.stringify({ content: prompt, add_special: false, parse_special: true }),
            signal,
          })
        ).json()) as { tokens?: number[] };
        if (!Array.isArray(tokenized.tokens)) throw new Error("Tokenize failed");
        const response = await fetch(`${this.upstream}/completion`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: tokenized.tokens,
            n_predict: 1,
            n_probs: TOP_K,
            temperature: 0,
            cache_prompt: true,
          }),
          signal,
        });
        if (!response.ok) throw new Error(`The model server answered ${response.status}`);
        const result = (await response.json()) as {
          tokens_evaluated?: number;
          completion_probabilities?: Array<{ top_logprobs?: Array<{ token?: string; logprob?: number }> }>;
        };
        inputTokens += result.tokens_evaluated ?? 0;
        const seen = new Map<string, number>();
        for (const entry of result.completion_probabilities?.[0]?.top_logprobs ?? []) {
          if (typeof entry.token === "string" && typeof entry.logprob === "number" && !seen.has(entry.token))
            seen.set(entry.token, entry.logprob);
        }
        return readLetters(seen, texts.length, mode.temperature);
      };
      const probs = await spreadLetters(
        read,
        options.map(([, text]) => text),
        mode.knockoutTemperature,
      );
      answers[id] = answerShape(question, Object.fromEntries(options.map(([key], index) => [key, probs[index]!])));
    }
    send(res, 200, { answers, usage: { input_tokens: inputTokens, output_tokens: 0 } });
  }
}
