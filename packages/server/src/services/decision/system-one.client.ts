import {
  buildDecisionInstructions,
  type DecisionQuestionShape,
  type DecisionDebugReport,
  type DecisionDebugRequest,
} from "@marinara-engine/shared";
import { isDebugAgentsEnabled, isProviderLocalUrlsEnabled } from "../../config/runtime-config.js";
import { logRateLimited } from "../../lib/log-rate-limit.js";
import { debugJson, logDebugOverride } from "../../lib/logger.js";
import { safeFetch } from "../../utils/security.js";
import type { DecisionConnection } from "./decision-connection.js";
import { requireProviderPermission } from "../connections/provider-permission.js";

export interface NoulQuestion {
  id: string;
  instructions: string;
  /**
   * Present for a Choice question: the option names it chooses between. Sent as a
   * System One `choice` question, answered in `choices` rather than `answers`.
   */
  options?: string[];
  /** For a Choice question: each option's criteria, by the same index ("" for none). */
  criteria?: string[];
}

/** The option a Choice question adds so a turn that fits none of the others can say so. */
export const DECISION_CHOICE_NONE = "none of these";
export type DecisionRequestError =
  "timeout" | "cancelled" | "network" | "invalid_response" | "partial_response" | `http_${number}` | "private_address";

export interface DecisionRequest {
  connection: DecisionConnection;
  state: unknown;
  questions: NoulQuestion[];
  timeoutMs?: number;
  signal?: AbortSignal;
  debugMode?: boolean;
  inspection?: DecisionDebugReport;
  /** How this backend wants the question worded. Defaults to plain text. */
  questionShape?: DecisionQuestionShape;
  /**
   * Fields a runtime reads beside the state, such as the pictures llama.cpp's decision
   * server takes in `images`. Only Marinara's own decision models get any.
   */
  extraBody?: Record<string, unknown>;
}

/** The body with every inline picture or clip cut to its size, for logs and the inspector. */
function withoutMediaData(value: unknown): unknown {
  if (typeof value === "string")
    return value.startsWith("data:") && value.length > 200
      ? `${value.slice(0, value.indexOf(",") + 1)}… (${Math.round((value.length * 3) / 4 / 1024)} KB)`
      : value;
  if (Array.isArray(value)) return value.map(withoutMediaData);
  if (value && typeof value === "object")
    return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, withoutMediaData(inner)]));
  return value;
}

/** The private-host guard's refusal gets its own code; its full text (it names the flag) goes to the log. */
export const isRefusedFetch = (err: unknown): err is Error =>
  err instanceof Error && err.message.startsWith("Refused to fetch");

/**
 * POST to a Decision connection's own URL under the provider URL policy.
 *
 * DNS validation precedes the fetch and cannot itself be aborted, so the whole
 * operation is raced against `signal`.
 */
export async function postDecisionRequest(
  endpoint: string,
  apiKey: string,
  body: unknown,
  signal: AbortSignal,
  extraHeaders?: Record<string, string>,
  dialect?: DecisionConnection["dialect"],
): Promise<Response> {
  signal.throwIfAborted();
  requireProviderPermission(endpoint);
  let onAbort: (() => void) | undefined;
  const aborted = new Promise<never>((_, reject) => {
    onAbort = () => reject(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
  });
  try {
    return await Promise.race([
      safeFetch(endpoint, {
        method: "POST",
        // Custom headers first: validation already refuses host-managed names, and auth still wins.
        headers: {
          ...extraHeaders,
          "Content-Type": "application/json",
          ...(apiKey
            ? dialect === "gemini"
              ? { "x-goog-api-key": apiKey }
              : { Authorization: `Bearer ${apiKey}` }
            : {}),
        },
        body: JSON.stringify(body),
        signal,
        policy: {
          allowLocal: isProviderLocalUrlsEnabled(),
          allowLoopback: true,
          allowMdns: true,
          allowedProtocols: ["https:", "http:"],
          allowedOrigins: [new URL(endpoint).origin],
          flagName: "PROVIDER_LOCAL_URLS_ENABLED",
        },
        maxResponseBytes: 1024 * 1024,
        bufferResponse: true,
        decodeCompressedResponse: true,
      }),
      aborted,
    ]);
  } finally {
    if (onAbort) signal.removeEventListener("abort", onAbort);
  }
}

/** Safe, bounded System One transport. Error bodies may contain chat data, so never log them. */
export async function askNoulQuestions(req: DecisionRequest): Promise<{
  answers: Map<string, number>;
  /** The chosen option for each Choice question that was answered. */
  choices: Map<string, string>;
  error?: DecisionRequestError;
  latencyMs: number;
}> {
  const start = Date.now();
  const answers = new Map<string, number>();
  const choices = new Map<string, string>();
  const timeout = AbortSignal.timeout(req.timeoutMs ?? 1500);
  const signal = req.signal ? AbortSignal.any([req.signal, timeout]) : timeout;
  let error: DecisionRequestError | undefined;
  let guardText: string | undefined;
  let trace: DecisionDebugRequest | undefined;
  try {
    signal.throwIfAborted();
    // Gemini takes only `[A-Za-z0-9_-]{1,64}` as a question's id, also through OpenRouter, and some of ours carry a NUL
    // or a colon. Such a request numbers its questions, whichever service it goes to.
    const plainIds = req.questions.every((question) => /^[\w-]{1,64}$/.test(question.id));
    const wireId = (index: number) => (plainIds ? req.questions[index]!.id : `q${index}`);
    // Gemini's own API also wants the context as a string `input`.
    const gemini = req.connection.dialect === "gemini";
    const context = gemini
      ? { input: typeof req.state === "string" ? req.state : JSON.stringify(req.state) }
      : { state: req.state };
    const body = {
      model: req.connection.model,
      ...req.extraBody,
      ...context,
      questions: Object.fromEntries(
        req.questions.map((q, index) => {
          const instructions = buildDecisionInstructions(q.instructions, req.questionShape ?? "text");
          if (!q.options) return [wireId(index), { type: "noul", instructions }];
          // An option is described only by the criteria its author wrote (#7791), plus the
          // added "none" option. The others get an empty description, not null: System One
          // allows null, but some servers (Strands decider) accept only strings, and an
          // empty string left every Open-Jev answer unchanged in testing (#6981).
          const criteria: Record<string, string> = Object.fromEntries(
            q.options.map((option, index) => [option, q.criteria?.[index] ?? ""]),
          );
          criteria[DECISION_CHOICE_NONE] = "None of the other options apply.";
          return [wireId(index), { type: "choice", instructions, criteria }];
        }),
      ),
    };
    const loggedBody = withoutMediaData(body) as Record<string, unknown>;
    if (req.inspection) {
      trace = { protocol: "system_one", body: loggedBody };
      req.inspection.requests.push(trace);
      if (req.inspection.mode === "inspect") return { answers, choices, latencyMs: 0 };
    }
    logDebugOverride(
      req.debugMode === true || isDebugAgentsEnabled(),
      "[decision] System One request:\n%s",
      debugJson(loggedBody),
    );
    const response = await postDecisionRequest(
      req.connection.endpoint,
      req.connection.apiKey,
      body,
      signal,
      req.connection.headers,
      req.connection.dialect,
    );
    if (!response.ok) {
      error = `http_${response.status}`;
    } else {
      const payload = (await response.json()) as {
        answers?: Record<string, { type?: unknown; noul?: unknown; choice?: unknown }>;
      } | null;
      if (!payload || typeof payload.answers !== "object" || !payload.answers || Array.isArray(payload.answers)) {
        error = "invalid_response";
      } else {
        const sent = payload.answers;
        for (const [index, question] of req.questions.entries()) {
          const key = wireId(index);
          const answer = Object.hasOwn(sent, key) ? sent[key] : undefined;
          if (question.options) {
            // Only an option that was offered counts; anything else is a malformed answer.
            if (
              answer?.type === "choice" &&
              typeof answer.choice === "string" &&
              (question.options.includes(answer.choice) || answer.choice === DECISION_CHOICE_NONE)
            )
              choices.set(question.id, answer.choice);
            else error = "partial_response";
            continue;
          }
          if (
            answer?.type === "noul" &&
            typeof answer.noul === "number" &&
            Number.isFinite(answer.noul) &&
            answer.noul >= 0 &&
            answer.noul <= 1
          ) {
            answers.set(question.id, answer.noul);
          } else error = "partial_response";
        }
      }
    }
  } catch (caught) {
    error = req.signal?.aborted
      ? "cancelled"
      : timeout.aborted
        ? "timeout"
        : caught instanceof SyntaxError
          ? "invalid_response"
          : isRefusedFetch(caught)
            ? "private_address"
            : "network";
    guardText = isRefusedFetch(caught) ? caught.message : undefined;
  }
  const results = req.questions.map((question) => ({
    id: question.id,
    ...(answers.has(question.id) ? { probability: answers.get(question.id) } : {}),
    ...(choices.has(question.id) ? { choice: choices.get(question.id) } : {}),
  }));
  if (trace) Object.assign(trace, { results, latencyMs: Date.now() - start, ...(error ? { error } : {}) });
  logDebugOverride(
    req.debugMode === true || isDebugAgentsEnabled(),
    "[decision] System One results: %s%s",
    JSON.stringify(results),
    error ? ` (${error})` : "",
  );
  // A gate calls this on every turn, so a server that stays down would repeat the same
  // warning each time; at most one line per error code per window.
  if (error && error !== "cancelled")
    logRateLimited(
      "warn",
      `decision.system-one:${error}`,
      undefined,
      "[decision] Activation request failed: %s",
      guardText ?? error,
    );
  return { answers, choices, ...(error ? { error } : {}), latencyMs: Date.now() - start };
}
